import { ID_AVULSO } from '../../shared/ids'
import type { Banco } from '../db/banco'
import { transacao } from '../db/banco'
import type { CaixaSessao, MovimentoCaixaEntrada, ResultadoFechamento, ResumoCaixa, VendaEntrada, VendaLinha, VendaResultado } from '../../shared/ipc'
import { conferirPagamento, totalItem } from '../../core/vendas'
import type { Auth } from './auth'
import { criarAutorizacao } from './autorizacao'
import { baixarPorVenda } from './estoque'
import { saldoDoCliente } from './clientes'
import { diaLocal, precoPromocional } from './promocoes'
import { auditar, ErroNegocio, gravarConfig, lerConfig, novoId, type Relogio } from './base'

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
  const autor = criarAutorizacao(db, agora)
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
    const mov = { sangria: 0, suprimento: 0, despesa: 0 }
    for (const r of db.prepare(`SELECT tipo, SUM(valor_centavos) AS v FROM caixa_movimentos WHERE motivo NOT GLOB '*#????????-????-????-????-????????????' AND id NOT IN (SELECT substr(motivo, -36) FROM caixa_movimentos WHERE motivo GLOB '*#????????-????-????-????-????????????') AND caixa_sessao_id = ? GROUP BY tipo`).all(sessao.id) as { tipo: keyof typeof mov; v: number }[]) mov[r.tipo] = r.v
    return {
      sessao: paraSessao(sessao),
      vendas: vendas.n,
      totalVendidoCentavos: vendas.t,
      porForma,
      suprimentoCentavos: mov.suprimento,
      sangriaCentavos: mov.sangria,
      despesaCentavos: mov.despesa,
      esperadoDinheiroCentavos: sessao.valor_inicial_centavos + (porForma.dinheiro ?? 0) + mov.suprimento - mov.sangria - mov.despesa,
    }
  }

  function resumo(token: string): ResumoCaixa | null {
    auth.exigirPermissao(token, 'pdv.vender')
    const s = sessaoAberta()
    return s ? montarResumo(s) : null
  }

  /**
   * Confere a contagem ANTES de fechar. Diz só se bateu ou não (não mostra o valor esperado,
   * para a contagem continuar honesta). Cada tentativa fica registrada com o valor contado.
   */
  function conferir(token: string, contado: number): { bateu: boolean } {
    const u = auth.exigirPermissao(token, 'caixa.fechar')
    if (!Number.isInteger(contado) || contado < 0 || contado > 99_999_999) throw new ErroNegocio('Valor contado inválido.')
    const s = sessaoAberta()
    if (!s) throw new ErroNegocio('Não há caixa aberto neste computador.')
    const dif = contado - montarResumo(s).esperadoDinheiroCentavos
    auditar(db, agora, { usuarioId: u.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'CAIXA_CONTAGEM', detalhe: `Nº ${s.numero}, contado ${contado} centavos, ${dif === 0 ? 'bateu' : `diferença ${dif} centavos`}` })
    return { bateu: dif === 0 }
  }

  function fechar(token: string, contado: number, semContagem = false): ResultadoFechamento {
    const u = auth.exigirPermissao(token, 'caixa.fechar')
    // Sem contagem o valor é o do próprio sistema e pode até ficar negativo (sangria maior que o dinheiro): fecha mesmo assim.
    if (!Number.isInteger(contado) || (!semContagem && contado < 0) || Math.abs(contado) > 99_999_999) throw new ErroNegocio('Valor contado inválido.')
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

    // Desconto: a autorização acontece FORA da transação, para que PINs errados fiquem contados mesmo se a venda for recusada.
    const desc = v.desconto?.centavos ?? 0
    if (!Number.isInteger(desc) || desc < 0) throw new ErroNegocio('Desconto inválido.')
    let autorizadoPor: string | null = null
    const jaGravada = db.prepare('SELECT 1 AS x FROM vendas WHERE id = ?').get(v.id)
    if (desc > 0 && !jaGravada) autorizadoPor = autor.autorizar(u, 'pdv.desconto', v.pinGerente, `Desconto de ${desc} centavos`)

    return transacao(db, () => {
      const existente = db.prepare('SELECT id, numero, total_centavos, troco_centavos FROM vendas WHERE id = ?').get(v.id) as { id: string; numero: number; total_centavos: number; troco_centavos: number } | undefined
      if (existente) return { id: existente.id, numero: existente.numero, totalCentavos: existente.total_centavos, trocoCentavos: existente.troco_centavos, repetida: true }

      const sessao = sessaoAberta()
      if (!sessao) throw new ErroNegocio('Abra o caixa antes de vender.')
      const { terminalId, lojaId } = terminal()

      const linhas = v.itens.map((i) => {
        if (i.produtoId === ID_AVULSO) {
          const nome = String(i.avulso?.nome ?? '').trim().slice(0, 60), preco = i.avulso?.precoCentavos
          if (!nome) throw new ErroNegocio('Diga o nome do item avulso.')
          if (!Number.isInteger(preco) || (preco as number) <= 0 || (preco as number) > 999_999) throw new ErroNegocio(`Valor inválido no item avulso ${nome}.`)
          if (!Number.isInteger(i.qtdMilli) || i.qtdMilli <= 0 || i.qtdMilli % 1000 !== 0 || i.qtdMilli > 999_000) throw new ErroNegocio(`Quantidade inválida em ${nome}.`)
          const pa = { id: ID_AVULSO, nome: `Avulso: ${nome}`, unidade: 'UN' as const, preco_centavos: preco as number, custo_centavos: 0 }
          return { p: pa, qtdMilli: i.qtdMilli, total: totalItem(pa.preco_centavos, i.qtdMilli), avulso: true }
        }
        const p = db.prepare('SELECT id, nome, unidade, preco_centavos, custo_centavos FROM produtos WHERE id = ? AND ativo = 1 AND excluido_em IS NULL').get(i.produtoId) as { id: string; nome: string; unidade: 'UN' | 'KG'; preco_centavos: number; custo_centavos: number } | undefined
        if (!p) throw new ErroNegocio('Um dos produtos não está mais disponível.')
        if (!Number.isInteger(i.qtdMilli) || i.qtdMilli <= 0 || i.qtdMilli > 999_999) throw new ErroNegocio(`Quantidade inválida em ${p.nome}.`)
        if (p.unidade === 'UN' && i.qtdMilli % 1000 !== 0) throw new ErroNegocio(`${p.nome} é vendido por unidade inteira.`)
        const promo = precoPromocional(db, lojaId, p.id, diaLocal(agora()))
        if (promo !== null && promo < p.preco_centavos) p.preco_centavos = promo
        let total = totalItem(p.preco_centavos, i.qtdMilli)
        // Etiqueta da balança com preço: vale o valor impresso, se bater com o peso (tolerância de arredondamento).
        if (i.totalCentavos !== undefined && p.unidade === 'KG') {
          if (!Number.isInteger(i.totalCentavos) || i.totalCentavos <= 0 || Math.abs(i.totalCentavos - total) > Math.max(5, Math.round(total * 0.01))) throw new ErroNegocio(`Valor da etiqueta não confere em ${p.nome}.`)
          total = i.totalCentavos
        }
        return { p, qtdMilli: i.qtdMilli, total, avulso: false }
      })
      const subtotal = linhas.reduce((t, l) => t + l.total, 0)
      if (desc >= subtotal && desc > 0) throw new ErroNegocio('O desconto precisa ser menor que o total da venda.')
      const totalCobrar = subtotal - desc
      const pag = conferirPagamento(totalCobrar, v.pagamentos)
      if (!pag.ok) throw new ErroNegocio(pag.erro)
      // Fiado: precisa de cliente cadastrado, ativo, com limite, e a dívida nova cabe nesse limite.
      const fiado = v.pagamentos.filter((p) => p.forma === 'fiado').reduce((t, p) => t + p.valorCentavos, 0)
      let clienteFiado: { id: string; nome: string } | null = null
      if (fiado > 0) {
        if (lerConfig(db, 'fiado_ativo') !== '1') throw new ErroNegocio('O fiado está desligado nesta loja.')
        if (!u.permissoes.includes('pdv.cliente')) throw new ErroNegocio('Sem permissão para vender no fiado.')
        const c = typeof v.clienteId === 'string' ? (db.prepare('SELECT id, nome, limite_centavos, ativo FROM clientes WHERE id = ? AND loja_id = ? AND excluido_em IS NULL').get(v.clienteId, lojaId) as { id: string; nome: string; limite_centavos: number; ativo: number } | undefined) : undefined
        if (!c) throw new ErroNegocio('Escolha o cliente para vender no fiado.')
        if (!c.ativo) throw new ErroNegocio('Este cliente está inativo.')
        if (c.limite_centavos <= 0) throw new ErroNegocio('Este cliente não tem limite de fiado.')
        const saldo = saldoDoCliente(db, c.id)
        if (saldo + fiado > c.limite_centavos) throw new ErroNegocio(`Passa do limite do cliente. Limite R$ ${(c.limite_centavos / 100).toFixed(2).replace('.', ',')}, já deve R$ ${(saldo / 100).toFixed(2).replace('.', ',')}.`)
        clienteFiado = { id: c.id, nome: c.nome }
      }

      const numero = (db.prepare('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM vendas WHERE terminal_id = ?').get(terminalId) as { n: number }).n
      const t = agora().toISOString()
      db.prepare(
        `INSERT INTO vendas (id, numero, caixa_sessao_id, loja_id, terminal_id, operador_id, criada_em, subtotal_centavos, desconto_centavos, total_centavos, troco_centavos, desconto_autorizado_por, desconto_motivo, criado_em, atualizado_em)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(v.id, numero, sessao.id, lojaId, terminalId, u.usuario.id, t, subtotal, desc, totalCobrar, pag.troco, autorizadoPor, (v.desconto?.motivo ?? '').trim().slice(0, 120), t, t)
      const insItem = db.prepare('INSERT INTO venda_itens (id, venda_id, produto_id, nome, unidade, qtd_milli, preco_unit_centavos, custo_unit_centavos, total_centavos) VALUES (?,?,?,?,?,?,?,?,?)')
      for (const l of linhas) insItem.run(novoId(), v.id, l.p.id, l.p.nome, l.p.unidade, l.qtdMilli, l.p.preco_centavos, l.p.custo_centavos, l.total)

      // Dinheiro: guarda o valor líquido (sem o troco) e quanto foi entregue. Cartão/PIX: o valor cobrado.
      const insPag = db.prepare('INSERT INTO venda_pagamentos (id, venda_id, forma, valor_centavos, recebido_centavos) VALUES (?,?,?,?,?)')
      for (const p of v.pagamentos.filter((x) => x.forma !== 'dinheiro' && x.forma !== 'fiado')) insPag.run(novoId(), v.id, p.forma, p.valorCentavos, p.valorCentavos)
      if (pag.dinheiroRecebido > 0 && pag.dinheiroLiquido > 0) insPag.run(novoId(), v.id, 'dinheiro', pag.dinheiroLiquido, pag.dinheiroRecebido)
      if (clienteFiado && fiado > 0) db.prepare("INSERT INTO cliente_lancamentos (id, cliente_id, loja_id, tipo, valor_centavos, forma, venda_id, usuario_id, criado_em) VALUES (?,?,?,'fiado',?,'fiado',?,?,?)")
        .run(novoId(), clienteFiado.id, lojaId, fiado, v.id, u.usuario.id, t)
      baixarPorVenda(db, lojaId, v.id, u.usuario.id, linhas.filter((l) => !l.avulso).map((l) => ({ produtoId: l.p.id, qtdMilli: l.qtdMilli })), t)
      if (desc > 0) auditar(db, agora, { usuarioId: u.usuario.id, lojaId, acao: 'DESCONTO_CONCEDIDO', detalhe: `Venda ${numero}: ${desc} centavos`, autorizadoPor })
      return { id: v.id, numero, totalCentavos: totalCobrar, trocoCentavos: pag.troco, repetida: false }
    })
  }

  function vendasDoCaixa(token: string): VendaLinha[] {
    auth.exigirPermissao(token, 'pdv.vender')
    const s = sessaoAberta()
    if (!s) return []
    const formas = db.prepare('SELECT venda_id, forma FROM venda_pagamentos').all() as { venda_id: string; forma: string }[]
    return (
      db
        .prepare(
          `SELECT v.id, v.numero, v.criada_em, v.total_centavos, v.desconto_centavos, v.status, u.nome AS operador
             FROM vendas v JOIN usuarios u ON u.id = v.operador_id WHERE v.caixa_sessao_id = ? ORDER BY v.numero DESC`,
        )
        .all(s.id) as { id: string; numero: number; criada_em: string; total_centavos: number; desconto_centavos: number; status: 'concluida' | 'cancelada'; operador: string }[]
    ).map((r) => ({ id: r.id, numero: r.numero, criadaEm: r.criada_em, totalCentavos: r.total_centavos, descontoCentavos: r.desconto_centavos, status: r.status, formas: formas.filter((f) => f.venda_id === r.id).map((f) => f.forma), operadorNome: r.operador }))
  }

  /** Cancela uma venda do caixa ABERTO: devolve o estoque e tira a venda das contas. Precisa de motivo e de autorização. */
  function cancelarVenda(token: string, d: { vendaId: string; motivo: string; pinGerente?: string }): void {
    const u = auth.exigirPermissao(token, 'pdv.vender')
    const motivo = (d.motivo ?? '').trim().slice(0, 120)
    if (motivo.length < 3) throw new ErroNegocio('Informe o motivo do cancelamento.')
    const autorizadoPor = autor.autorizar(u, 'pdv.cancelar_venda', d.pinGerente, 'Cancelamento de venda')
    transacao(db, () => {
      const venda = db.prepare('SELECT id, numero, status, caixa_sessao_id, loja_id FROM vendas WHERE id = ?').get(d.vendaId) as { id: string; numero: number; status: string; caixa_sessao_id: string; loja_id: string } | undefined
      if (!venda) throw new ErroNegocio('Venda não encontrada.')
      if (venda.status === 'cancelada') throw new ErroNegocio('Esta venda já foi cancelada.')
      const aberta = sessaoAberta()
      if (!aberta || aberta.id !== venda.caixa_sessao_id) throw new ErroNegocio('Só dá para cancelar vendas do caixa que está aberto.')
      const t = agora().toISOString()
      db.prepare("UPDATE vendas SET status='cancelada', cancelada_em=?, cancelada_por=?, motivo_cancelamento=?, atualizado_em=?, versao=versao+1 WHERE id=?").run(t, autorizadoPor, motivo, t, venda.id)
      const itens = db.prepare('SELECT produto_id, qtd_milli FROM venda_itens WHERE venda_id = ?').all(venda.id) as { produto_id: string; qtd_milli: number }[]
      const ins = db.prepare("INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, referencia_id, criado_em) VALUES (?,?,?,'estorno',?,?,?,?,?)")
      for (const i of itens) ins.run(novoId(), venda.loja_id, i.produto_id, i.qtd_milli, `Venda ${venda.numero} cancelada`, u.usuario.id, venda.id, t)
      auditar(db, agora, { usuarioId: u.usuario.id, lojaId: venda.loja_id, acao: 'VENDA_CANCELADA', detalhe: `Venda ${venda.numero}: ${motivo}`, autorizadoPor })
    })
  }

  /** Sangria (tirar dinheiro), suprimento (pôr troco) e despesa paga pelo caixa. Basta o valor; o motivo é opcional. */
  function movimento(token: string, d: MovimentoCaixaEntrada): string {
    const u = auth.exigirPermissao(token, 'pdv.vender')
    if (!['sangria', 'suprimento', 'despesa'].includes(d.tipo)) throw new ErroNegocio('Tipo de movimento inválido.')
    if (!Number.isInteger(d.valorCentavos) || d.valorCentavos <= 0 || d.valorCentavos > 99_999_999) throw new ErroNegocio('Valor inválido.')
    // Motivo é opcional: em branco, fica o nome do movimento.
    const motivo = (d.motivo ?? '').trim().slice(0, 120) || { sangria: 'Sangria', suprimento: 'Suprimento', despesa: 'Despesa' }[d.tipo]
    // Sangria, suprimento e despesa não pedem PIN de gerente (a loja não tem gerente): fica registrado quem fez e sai o comprovante com assinatura.
    const autorizadoPor = u.usuario.id
    const idMov = novoId()
    transacao(db, () => {
      const s = sessaoAberta()
      if (!s) throw new ErroNegocio('Abra o caixa antes de lançar movimentos.')
      const lojaId = lerConfig(db, 'terminal_loja_id')!
      db.prepare('INSERT INTO caixa_movimentos (id, caixa_sessao_id, loja_id, tipo, valor_centavos, motivo, usuario_id, autorizado_por, criado_em) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(idMov, s.id, lojaId, d.tipo, d.valorCentavos, motivo, u.usuario.id, autorizadoPor === u.usuario.id ? null : autorizadoPor, agora().toISOString())
      auditar(db, agora, { usuarioId: u.usuario.id, lojaId, acao: `CAIXA_${d.tipo.toUpperCase()}`, detalhe: `${d.valorCentavos} centavos: ${motivo}`, autorizadoPor: autorizadoPor === u.usuario.id ? null : autorizadoPor })
    })
    return idMov
  }

  /** Movimentos (sangria, suprimento, despesa) do caixa aberto, do mais novo para o mais antigo, dizendo se já foram desfeitos. */
  function movimentosAbertos(token: string): { id: string; tipo: string; valorCentavos: number; motivo: string; usuario: string; criadoEm: string; desfeito: boolean; estorno: boolean }[] {
    auth.exigirPermissao(token, 'pdv.vender')
    const s = sessaoAberta()
    if (!s) return []
    const l = db.prepare('SELECT m.id, m.tipo, m.valor_centavos, m.motivo, m.criado_em, u.nome FROM caixa_movimentos m LEFT JOIN usuarios u ON u.id = m.usuario_id WHERE m.caixa_sessao_id = ? ORDER BY m.criado_em DESC').all(s.id) as { id: string; tipo: string; valor_centavos: number; motivo: string; criado_em: string; nome: string | null }[]
    const desfeitos = new Set(l.map((m) => /#([0-9a-f-]{36})$/.exec(m.motivo)?.[1]).filter(Boolean))
    return l.map((m) => ({ id: m.id, tipo: m.tipo, valorCentavos: m.valor_centavos, motivo: m.motivo.replace(/\s*#[0-9a-f-]{36}$/, ''), usuario: m.nome ?? '', criadoEm: m.criado_em, desfeito: desfeitos.has(m.id), estorno: /#[0-9a-f-]{36}$/.test(m.motivo) }))
  }

  /**
   * Desfaz uma sangria/despesa/suprimento lançada errado no caixa aberto. Não apaga: lança o movimento contrário
   * (ex.: sangria errada vira um suprimento "Desfeito: sangria …"), que fica no histórico e sobe para a nuvem.
   */
  function desfazerMovimento(token: string, movId: string): void {
    const u = auth.exigirPermissao(token, 'pdv.vender')
    transacao(db, () => {
      const s = sessaoAberta()
      if (!s) throw new ErroNegocio('Não há caixa aberto neste computador.')
      const m = db.prepare('SELECT id, tipo, valor_centavos, motivo, caixa_sessao_id FROM caixa_movimentos WHERE id = ?').get(String(movId)) as { id: string; tipo: string; valor_centavos: number; motivo: string; caixa_sessao_id: string } | undefined
      if (!m || m.caixa_sessao_id !== s.id) throw new ErroNegocio('Só dá para desfazer movimentos do caixa aberto.')
      if (/#[0-9a-f-]{36}$/.test(m.motivo)) throw new ErroNegocio('Esse lançamento já é uma correção.')
      if (db.prepare('SELECT 1 FROM caixa_movimentos WHERE caixa_sessao_id = ? AND motivo LIKE ?').get(s.id, `%#${m.id}`)) throw new ErroNegocio('Esse movimento já foi desfeito.')
      const nomeT = { sangria: 'sangria', suprimento: 'suprimento', despesa: 'despesa' }[m.tipo] ?? m.tipo
      const tipoContra = m.tipo === 'suprimento' ? 'sangria' : 'suprimento'
      const lojaId = lerConfig(db, 'terminal_loja_id')!
      const motivo = `Desfeito: ${nomeT} de R$ ${(m.valor_centavos / 100).toFixed(2).replace('.', ',')} #${m.id}`
      db.prepare('INSERT INTO caixa_movimentos (id, caixa_sessao_id, loja_id, tipo, valor_centavos, motivo, usuario_id, autorizado_por, criado_em) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(novoId(), s.id, lojaId, tipoContra, m.valor_centavos, motivo, u.usuario.id, null, agora().toISOString())
      auditar(db, agora, { usuarioId: u.usuario.id, lojaId, acao: 'CAIXA_MOVIMENTO_DESFEITO', detalhe: `${nomeT} ${m.valor_centavos} centavos (${m.motivo})` })
    })
  }

  /**
   * Desfaz um fechamento feito errado: o caixa volta a ficar aberto para contar e fechar de novo.
   * Não apaga nada (as vendas continuam). Qualquer caixa deste computador, desde que não haja outro caixa aberto,
   * com motivo, e com permissão ou PIN do gerente. Os valores do fechamento desfeito ficam na auditoria.
   */
  function reabrir(token: string, numero: number, motivoBruto: string, pinGerente?: string): void {
    const u = auth.exigirPermissao(token, 'caixa.ver')
    const motivo = String(motivoBruto ?? '').trim().slice(0, 120)
    if (motivo.length < 3) throw new ErroNegocio('Informe o motivo.')
    const autorizadoPor = autor.autorizar(u, 'caixa.reabrir', pinGerente, `Desfazer fechamento do caixa ${numero}`)
    transacao(db, () => {
      const { terminalId, lojaId } = terminal()
      if (sessaoAberta()) throw new ErroNegocio('Feche o caixa que está aberto antes de desfazer outro fechamento.')
      const c = db.prepare('SELECT id, numero, fechada_em, contado_centavos, esperado_centavos, diferenca_centavos FROM caixa_sessoes WHERE numero = ? AND loja_id = ? AND terminal_id = ?').get(Number(numero), lojaId, terminalId) as
        { id: string; numero: number; fechada_em: string | null; contado_centavos: number | null; esperado_centavos: number | null; diferenca_centavos: number | null } | undefined
      if (!c) throw new ErroNegocio('Só dá para desfazer o fechamento de um caixa deste computador.')
      if (!c.fechada_em) throw new ErroNegocio('Este caixa não está fechado.')
      const t = agora().toISOString()
      db.prepare('UPDATE caixa_sessoes SET fechada_em = NULL, fechada_por = NULL, contado_centavos = NULL, esperado_centavos = NULL, diferenca_centavos = NULL, atualizado_em = ?, versao = versao + 1 WHERE id = ?').run(t, c.id)
      auditar(db, agora, { usuarioId: u.usuario.id, lojaId, acao: 'CAIXA_REABERTO', detalhe: `Nº ${c.numero}: fechamento desfeito (contado ${c.contado_centavos}, esperado ${c.esperado_centavos}, diferença ${c.diferenca_centavos} centavos). Motivo: ${motivo}`, autorizadoPor: autorizadoPor === u.usuario.id ? null : autorizadoPor })
    })
  }

  /** Fiado ligado/desligado (vale para este computador). Começa desligado. */
  const fiadoAtivo = (): boolean => lerConfig(db, 'fiado_ativo') === '1'
  function definirFiado(token: string, sim: boolean): void {
    const s = auth.exigirPermissao(token, 'todas_lojas')
    gravarConfig(db, 'fiado_ativo', sim ? '1' : '0', agora)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'FIADO_' + (sim ? 'LIGADO' : 'DESLIGADO'), detalhe: '' })
  }

  /** Pedir a contagem do dinheiro no fechamento? Desligado: fecha com o valor do sistema e só imprime. */
  const contagemAtiva = (): boolean => lerConfig(db, 'fechamento_contagem') === '1'
  function definirContagem(token: string, sim: boolean): void {
    const s = auth.exigirPermissao(token, 'todas_lojas')
    gravarConfig(db, 'fechamento_contagem', sim ? '1' : '0', agora)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'CONTAGEM_FECHAMENTO_' + (sim ? 'LIGADA' : 'DESLIGADA'), detalhe: '' })
  }
  /** Fecha sem contar: o dinheiro da gaveta fica igual ao que o sistema calculou (sem sobra nem falta). */
  function fecharSemContagem(token: string): ResultadoFechamento {
    auth.exigirPermissao(token, 'caixa.fechar')
    if (contagemAtiva()) throw new ErroNegocio('Este caixa precisa da contagem do dinheiro para fechar.')
    const s = sessaoAberta()
    if (!s) throw new ErroNegocio('Não há caixa aberto neste computador.')
    return fechar(token, montarResumo(s).esperadoDinheiroCentavos, true)
  }

  function precisaAutorizacao(token: string, permissao: string): boolean {
    const s = auth.sessaoAtual(token)
    if (!s) throw new ErroNegocio('Sessão expirada. Entre novamente.')
    return autor.necessaria(s, permissao)
  }

  return { atual, abrir, resumo, conferir, fechar, reabrir, fiadoAtivo, definirFiado, contagemAtiva, definirContagem, fecharSemContagem, movimentosAbertos, desfazerMovimento, registrarVenda, vendasDoCaixa, cancelarVenda, movimento, precisaAutorizacao }
}
