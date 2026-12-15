import type { Banco } from '../db/banco'
import { transacao } from '../db/banco'
import type { CaixaSessao, ResultadoFechamento, ResumoCaixa, VendaEntrada, VendaResultado } from '../../shared/ipc'
import { conferirPagamento, totalItem } from '../../core/vendas'
import type { Auth } from './auth'
import { baixarPorVenda } from './estoque'
import { auditar, ErroNegocio, lerConfig, novoId, type Relogio } from './base'

const PRIMEIRO_NUMERO_CAIXA = 10000001
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

interface SessaoLinha {
  id: string
  numero: number
  aberta_em: string
  valor_inicial_centavos: number
  operador_nome: string
}

export function criarCaixa(db: Banco, auth: Auth, agora: Relogio) {
  const terminal = (): { terminalId: string; lojaId: string } => {
    const terminalId = lerConfig(db, 'terminal_id')
    const lojaId = lerConfig(db, 'terminal_loja_id')
    if (!terminalId || !lojaId) throw new ErroNegocio('Este computador ainda não foi configurado.')
    return { terminalId, lojaId }
  }

  function sessaoAberta(): SessaoLinha | undefined {
    const { terminalId } = terminal()
    return db
      .prepare(
        `SELECT c.id, c.numero, c.aberta_em, c.valor_inicial_centavos, u.nome AS operador_nome
           FROM caixa_sessoes c JOIN usuarios u ON u.id = c.operador_id
          WHERE c.terminal_id = ? AND c.fechada_em IS NULL`,
      )
      .get(terminalId) as unknown as SessaoLinha | undefined
  }
  const paraSessao = (l: SessaoLinha): CaixaSessao => ({ id: l.id, numero: l.numero, abertaEm: l.aberta_em, valorInicialCentavos: l.valor_inicial_centavos, operadorNome: l.operador_nome })

  function atual(token: string): CaixaSessao | null {
    auth.exigirPermissao(token, 'pdv.vender')
    const s = sessaoAberta()
    return s ? paraSessao(s) : null
  }

  function abrir(token: string, valorInicial: number): CaixaSessao {
    const s = auth.exigirPermissao(token, 'caixa.abrir')
    if (!Number.isInteger(valorInicial) || valorInicial < 0 || valorInicial > 99_999_999) throw new ErroNegocio('Valor inicial inválido.')
    return transacao(db, () => {
      if (sessaoAberta()) throw new ErroNegocio('Já existe um caixa aberto neste computador.')
      const { terminalId, lojaId } = terminal()
      const numero = (db.prepare('SELECT COALESCE(MAX(numero), ?) + 1 AS n FROM caixa_sessoes').get(PRIMEIRO_NUMERO_CAIXA - 1) as { n: number }).n
      const t = agora().toISOString()
      const id = novoId()
      db.prepare(
        `INSERT INTO caixa_sessoes (id, numero, loja_id, terminal_id, operador_id, aberta_em, valor_inicial_centavos, criado_em, atualizado_em)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      ).run(id, numero, lojaId, terminalId, s.usuario.id, t, valorInicial, t, t)
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'CAIXA_ABERTO', detalhe: `Nº ${numero}, inicial ${valorInicial} centavos` })
      return { id, numero, abertaEm: t, valorInicialCentavos: valorInicial, operadorNome: s.usuario.nome }
    })
  }

  function montarResumo(sessao: SessaoLinha): ResumoCaixa {
    const vendas = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total_centavos),0) AS t FROM vendas WHERE caixa_sessao_id = ? AND status = 'concluida'").get(sessao.id) as { n: number; t: number }
    const porForma: Record<string, number> = {}
    for (const r of db
      .prepare(
        `SELECT p.forma, SUM(p.valor_centavos) AS v FROM venda_pagamentos p JOIN vendas v ON v.id = p.venda_id
          WHERE v.caixa_sessao_id = ? AND v.status = 'concluida' GROUP BY p.forma`,
      )
      .all(sessao.id) as { forma: string; v: number }[]) porForma[r.forma] = r.v
    return {
      sessao: paraSessao(sessao),
      vendas: vendas.n,
      totalVendidoCentavos: vendas.t,
      porForma,
      esperadoDinheiroCentavos: sessao.valor_inicial_centavos + (porForma.dinheiro ?? 0),
    }
  }

  function resumo(token: string): ResumoCaixa | null {
    auth.exigirPermissao(token, 'pdv.vender')
    const s = sessaoAberta()
    return s ? montarResumo(s) : null
  }

  function fechar(token: string, contado: number): ResultadoFechamento {
    const u = auth.exigirPermissao(token, 'caixa.fechar')
    if (!Number.isInteger(contado) || contado < 0 || contado > 99_999_999) throw new ErroNegocio('Valor contado inválido.')
    return transacao(db, () => {
      const s = sessaoAberta()
      if (!s) throw new ErroNegocio('Não há caixa aberto neste computador.')
      const r = montarResumo(s)
      const diferenca = contado - r.esperadoDinheiroCentavos
      const t = agora().toISOString()
      db.prepare(
        `UPDATE caixa_sessoes SET fechada_em=?, fechada_por=?, contado_centavos=?, esperado_centavos=?, diferenca_centavos=?, atualizado_em=?, versao=versao+1 WHERE id=?`,
      ).run(t, u.usuario.id, contado, r.esperadoDinheiroCentavos, diferenca, t, s.id)
      auditar(db, agora, { usuarioId: u.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'CAIXA_FECHADO', detalhe: `Nº ${s.numero}, diferença ${diferenca} centavos` })
      return { numero: s.numero, resumo: r, contadoCentavos: contado, diferencaCentavos: diferenca }
    })
  }

  /**
   * Registra a venda. Regras:
   *  - o preço vem SEMPRE do banco, nunca da tela;
   *  - o mesmo `id` enviado duas vezes devolve a venda já gravada (sem duplicar, mesmo se a tela reenviar após queda);
   *  - venda e itens e pagamentos entram juntos ou nada entra.
   */
  function registrarVenda(token: string, v: VendaEntrada): VendaResultado {
    const u = auth.exigirPermissao(token, 'pdv.vender')
    if (!v || typeof v.id !== 'string' || !UUID.test(v.id)) throw new ErroNegocio('Venda inválida.')
    if (!Array.isArray(v.itens) || v.itens.length === 0 || v.itens.length > 200) throw new ErroNegocio('A venda não tem itens.')
    if (!Array.isArray(v.pagamentos)) throw new ErroNegocio('Informe o pagamento.')

    return transacao(db, () => {
      const existente = db.prepare('SELECT id, numero, total_centavos, troco_centavos FROM vendas WHERE id = ?').get(v.id) as { id: string; numero: number; total_centavos: number; troco_centavos: number } | undefined
      if (existente) return { id: existente.id, numero: existente.numero, totalCentavos: existente.total_centavos, trocoCentavos: existente.troco_centavos, repetida: true }

      const sessao = sessaoAberta()
      if (!sessao) throw new ErroNegocio('Abra o caixa antes de vender.')
      const { terminalId, lojaId } = terminal()

      const linhas = v.itens.map((i) => {
        const p = db.prepare('SELECT id, nome, unidade, preco_centavos, custo_centavos FROM produtos WHERE id = ? AND ativo = 1 AND excluido_em IS NULL').get(i.produtoId) as { id: string; nome: string; unidade: 'UN' | 'KG'; preco_centavos: number; custo_centavos: number } | undefined
        if (!p) throw new ErroNegocio('Um dos produtos não está mais disponível.')
        if (!Number.isInteger(i.qtdMilli) || i.qtdMilli <= 0 || i.qtdMilli > 999_999) throw new ErroNegocio(`Quantidade inválida em ${p.nome}.`)
        if (p.unidade === 'UN' && i.qtdMilli % 1000 !== 0) throw new ErroNegocio(`${p.nome} é vendido por unidade inteira.`)
        return { p, qtdMilli: i.qtdMilli, total: totalItem(p.preco_centavos, i.qtdMilli) }
      })
      const subtotal = linhas.reduce((t, l) => t + l.total, 0)
      const pag = conferirPagamento(subtotal, v.pagamentos)
      if (!pag.ok) throw new ErroNegocio(pag.erro)

      const numero = (db.prepare('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM vendas WHERE terminal_id = ?').get(terminalId) as { n: number }).n
      const t = agora().toISOString()
      db.prepare(
        `INSERT INTO vendas (id, numero, caixa_sessao_id, loja_id, terminal_id, operador_id, criada_em, subtotal_centavos, total_centavos, troco_centavos, criado_em, atualizado_em)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(v.id, numero, sessao.id, lojaId, terminalId, u.usuario.id, t, subtotal, subtotal, pag.troco, t, t)
      const insItem = db.prepare('INSERT INTO venda_itens (id, venda_id, produto_id, nome, unidade, qtd_milli, preco_unit_centavos, custo_unit_centavos, total_centavos) VALUES (?,?,?,?,?,?,?,?,?)')
      for (const l of linhas) insItem.run(novoId(), v.id, l.p.id, l.p.nome, l.p.unidade, l.qtdMilli, l.p.preco_centavos, l.p.custo_centavos, l.total)

      // Dinheiro: guarda o valor líquido (sem o troco) e quanto foi entregue. Cartão/PIX: o valor cobrado.
      const insPag = db.prepare('INSERT INTO venda_pagamentos (id, venda_id, forma, valor_centavos, recebido_centavos) VALUES (?,?,?,?,?)')
      for (const p of v.pagamentos.filter((x) => x.forma !== 'dinheiro')) insPag.run(novoId(), v.id, p.forma, p.valorCentavos, p.valorCentavos)
      if (pag.dinheiroRecebido > 0 && pag.dinheiroLiquido > 0) insPag.run(novoId(), v.id, 'dinheiro', pag.dinheiroLiquido, pag.dinheiroRecebido)
      baixarPorVenda(db, lojaId, v.id, u.usuario.id, linhas.map((l) => ({ produtoId: l.p.id, qtdMilli: l.qtdMilli })), t)
      return { id: v.id, numero, totalCentavos: subtotal, trocoCentavos: pag.troco, repetida: false }
    })
  }

  return { atual, abrir, resumo, fechar, registrarVenda }
}
