import type { Banco } from '../db/banco'
import type { AuditoriaLinha, LancamentoDados, PainelDados, VendaDetalhe, VendaHistorico, LancamentoLinha, RelatorioVendas, ResultadoSalvar, ResumoFinanceiro, TipoPeriodo } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, ErroNegocio, lerConfig, novoId, type Relogio } from './base'
import { intervalo, ymd } from './fechamentos'

function faixa(tipo: TipoPeriodo, ref: string) {
  const { de, ate } = intervalo(tipo, ref)
  return { de: ymd(de), ate: ymd(ate), ini: de.toISOString(), fim: new Date(ate.getFullYear(), ate.getMonth(), ate.getDate() + 1).toISOString() }
}
const arred = (qtdMilli: number, unitCentavos: number): number => Math.round((qtdMilli * unitCentavos) / 1000)

/** Financeiro (vendas, custo, despesas, resultado) e relatórios de vendas por período. Sempre da loja deste terminal. */
export function criarGestao(db: Banco, auth: Auth, agora: Relogio) {
  const loja = (): string => lerConfig(db, 'terminal_loja_id') ?? ''

  function resumo(token: string, tipo: TipoPeriodo, ref: string): ResumoFinanceiro {
    auth.exigirPermissao(token, 'financeiro.ver')
    const f = faixa(tipo, ref)
    const lojaId = loja()
    const v = db.prepare("SELECT COALESCE(SUM(total_centavos),0) AS t FROM vendas WHERE loja_id = ? AND status = 'concluida' AND criada_em >= ? AND criada_em < ?").get(lojaId, f.ini, f.fim) as { t: number }
    const itens = db.prepare(`SELECT i.qtd_milli, i.custo_unit_centavos FROM venda_itens i JOIN vendas x ON x.id = i.venda_id
      WHERE x.loja_id = ? AND x.status = 'concluida' AND x.criada_em >= ? AND x.criada_em < ?`).all(lojaId, f.ini, f.fim) as { qtd_milli: number; custo_unit_centavos: number }[]
    const custo = itens.reduce((a, i) => a + arred(i.qtd_milli, i.custo_unit_centavos), 0)
    const dc = db.prepare("SELECT COALESCE(SUM(valor_centavos),0) AS t FROM caixa_movimentos WHERE motivo NOT GLOB '*#????????-????-????-????-????????????' AND id NOT IN (SELECT substr(motivo, -36) FROM caixa_movimentos WHERE motivo GLOB '*#????????-????-????-????-????????????') AND loja_id = ? AND tipo = 'despesa' AND criado_em >= ? AND criado_em < ?").get(lojaId, f.ini, f.fim) as { t: number }
    const lancs = listarLancamentos(lojaId, f.de, f.ate)
    const receitas = lancs.filter((l) => l.tipo === 'receita').reduce((a, l) => a + l.valorCentavos, 0)
    const despesas = lancs.filter((l) => l.tipo === 'despesa').reduce((a, l) => a + l.valorCentavos, 0)
    const porCat = new Map<string, number>()
    if (dc.t > 0) porCat.set('Despesas pagas no caixa', dc.t)
    for (const l of lancs) if (l.tipo === 'despesa') porCat.set(l.categoria, (porCat.get(l.categoria) ?? 0) + l.valorCentavos)
    return {
      tipo, de: f.de, ate: f.ate,
      vendasCentavos: v.t, custoCentavos: custo, lucroBrutoCentavos: v.t - custo,
      despesasCaixaCentavos: dc.t, receitasExtrasCentavos: receitas, despesasLancadasCentavos: despesas,
      resultadoCentavos: v.t - custo + receitas - despesas - dc.t,
      despesasPorCategoria: [...porCat].map(([categoria, valorCentavos]) => ({ categoria, valorCentavos })).sort((a, b) => b.valorCentavos - a.valorCentavos),
      lancamentos: lancs,
    }
  }

  function listarLancamentos(lojaId: string, de: string, ate: string): LancamentoLinha[] {
    return (db.prepare(`SELECT l.id, l.tipo, l.categoria, l.descricao, l.valor_centavos AS valor, l.data, u.nome AS usuario
      FROM lancamentos l JOIN usuarios u ON u.id = l.usuario_id
      WHERE l.loja_id = ? AND l.excluido_em IS NULL AND l.data >= ? AND l.data <= ? ORDER BY l.data DESC, l.criado_em DESC`).all(lojaId, de, ate) as
      { id: string; tipo: 'receita' | 'despesa'; categoria: string; descricao: string; valor: number; data: string; usuario: string }[])
      .map((l) => ({ id: l.id, tipo: l.tipo, categoria: l.categoria, descricao: l.descricao, valorCentavos: l.valor, data: l.data, usuarioNome: l.usuario }))
  }

  function salvar(token: string, d: LancamentoDados): ResultadoSalvar {
    const s = auth.exigirPermissao(token, 'financeiro.lancar')
    const erros: Record<string, string> = {}
    if (d.tipo !== 'receita' && d.tipo !== 'despesa') erros.tipo = 'Escolha receita ou despesa.'
    const categoria = typeof d.categoria === 'string' ? d.categoria.trim() : ''
    if (categoria.length < 2 || categoria.length > 40) erros.categoria = 'Informe a categoria (ex.: Aluguel, Energia, Salários).'
    if (typeof d.descricao !== 'string' || d.descricao.length > 120) erros.descricao = 'Descrição muito longa (máximo 120 letras).'
    if (!Number.isInteger(d.valorCentavos) || d.valorCentavos <= 0 || d.valorCentavos > 99_999_999) erros.valor = 'Informe um valor maior que zero.'
    try { intervalo('dia', d.data) } catch { erros.data = 'Data inválida.' }
    if (Object.keys(erros).length) return { ok: false, erros }
    const t = agora().toISOString()
    const lojaId = loja()
    if (d.id) {
      const r = db.prepare('UPDATE lancamentos SET tipo=?, categoria=?, descricao=?, valor_centavos=?, data=?, atualizado_em=?, versao=versao+1 WHERE id=? AND loja_id=? AND excluido_em IS NULL')
        .run(d.tipo, categoria, d.descricao.trim(), d.valorCentavos, d.data, t, d.id, lojaId)
      if (r.changes === 0) return { ok: false, erros: { geral: 'Lançamento não encontrado.' } }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'LANCAMENTO_EDITADO', detalhe: `${d.tipo} ${categoria} ${d.valorCentavos}` })
      return { ok: true, id: d.id }
    }
    const id = novoId()
    db.prepare('INSERT INTO lancamentos (id, loja_id, tipo, categoria, descricao, valor_centavos, data, usuario_id, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(id, lojaId, d.tipo, categoria, d.descricao.trim(), d.valorCentavos, d.data, s.usuario.id, t, t)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'LANCAMENTO_CRIADO', detalhe: `${d.tipo} ${categoria} ${d.valorCentavos}` })
    return { ok: true, id }
  }

  function excluir(token: string, id: string): void {
    const s = auth.exigirPermissao(token, 'financeiro.lancar')
    const t = agora().toISOString()
    const r = db.prepare('UPDATE lancamentos SET excluido_em=?, atualizado_em=?, versao=versao+1 WHERE id=? AND loja_id=? AND excluido_em IS NULL').run(t, t, id, loja())
    if (r.changes === 0) throw new ErroNegocio('Lançamento não encontrado.')
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'LANCAMENTO_EXCLUIDO', detalhe: id })
  }

  /** Produtos mais vendidos, lucro estimado (preço − custo cadastrado na hora da venda), por categoria e por hora. */
  function vendas(token: string, tipo: TipoPeriodo, ref: string): RelatorioVendas {
    auth.exigirPermissao(token, 'relatorios.ver')
    const f = faixa(tipo, ref)
    const lojaId = loja()
    const vs = db.prepare("SELECT criada_em, total_centavos FROM vendas WHERE loja_id = ? AND status = 'concluida' AND criada_em >= ? AND criada_em < ?").all(lojaId, f.ini, f.fim) as { criada_em: string; total_centavos: number }[]
    const itens = db.prepare(`SELECT i.produto_id, i.nome, i.unidade, i.qtd_milli, i.total_centavos, i.custo_unit_centavos, c.nome AS categoria
      FROM venda_itens i JOIN vendas x ON x.id = i.venda_id LEFT JOIN produtos p ON p.id = i.produto_id LEFT JOIN categorias c ON c.id = p.categoria_id
      WHERE x.loja_id = ? AND x.status = 'concluida' AND x.criada_em >= ? AND x.criada_em < ?`).all(lojaId, f.ini, f.fim) as
      { produto_id: string; nome: string; unidade: 'UN' | 'KG'; qtd_milli: number; total_centavos: number; custo_unit_centavos: number; categoria: string | null }[]
    const prod = new Map<string, RelatorioVendas['produtos'][number]>()
    const cat = new Map<string, number>()
    let lucro = 0
    for (const i of itens) {
      const l = i.total_centavos - arred(i.qtd_milli, i.custo_unit_centavos)
      lucro += l
      const p = prod.get(i.produto_id) ?? { produtoId: i.produto_id, nome: i.nome, unidade: i.unidade, qtdMilli: 0, totalCentavos: 0, lucroCentavos: 0 }
      p.qtdMilli += i.qtd_milli; p.totalCentavos += i.total_centavos; p.lucroCentavos += l
      prod.set(i.produto_id, p)
      const c = i.categoria ?? 'Sem categoria'
      cat.set(c, (cat.get(c) ?? 0) + i.total_centavos)
    }
    const horas = new Map<number, { vendas: number; totalCentavos: number }>()
    for (const v of vs) {
      const h = new Date(v.criada_em).getHours()
      const x = horas.get(h) ?? { vendas: 0, totalCentavos: 0 }
      x.vendas++; x.totalCentavos += v.total_centavos
      horas.set(h, x)
    }
    return {
      tipo, de: f.de, ate: f.ate, vendas: vs.length, totalCentavos: vs.reduce((a, v) => a + v.total_centavos, 0), lucroCentavos: lucro,
      produtos: [...prod.values()].sort((a, b) => b.totalCentavos - a.totalCentavos),
      porCategoria: [...cat].map(([nome, totalCentavos]) => ({ nome, totalCentavos })).sort((a, b) => b.totalCentavos - a.totalCentavos),
      porHora: [...horas].map(([hora, x]) => ({ hora, ...x })).sort((a, b) => a.hora - b.hora),
    }
  }


  /** Painel da tela inicial: números do período escolhido comparados com o período anterior imediato. */
  function painel(token: string, dias: number): PainelDados {
    auth.exigirPermissao(token, 'relatorios.ver')
    const n = dias === 30 ? 30 : 7
    const lojaId = loja()
    const hoje = agora()
    const dia = (off: number): Date => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + off)
    const ini = dia(-(n - 1)), fim = dia(1), iniAnt = dia(-(2 * n - 1))
    const soma = (de: Date, ate: Date) => db.prepare(`SELECT COALESCE(SUM(total_centavos),0) AS t, COUNT(*) AS q FROM vendas WHERE loja_id = ? AND status = 'concluida' AND criada_em >= ? AND criada_em < ?`)
      .get(lojaId, de.toISOString(), ate.toISOString()) as { t: number; q: number }
    const atual = soma(ini, fim), ant = soma(iniAnt, ini)
    const itens = (de: Date, ate: Date): number => (db.prepare(`SELECT COALESCE(SUM(i.qtd_milli),0) AS q FROM venda_itens i JOIN vendas x ON x.id = i.venda_id WHERE x.loja_id = ? AND x.status = 'concluida' AND i.unidade = 'UN' AND x.criada_em >= ? AND x.criada_em < ?`)
      .get(lojaId, de.toISOString(), ate.toISOString()) as { q: number }).q / 1000
    const vs = db.prepare("SELECT criada_em, total_centavos FROM vendas WHERE loja_id = ? AND status = 'concluida' AND criada_em >= ? AND criada_em < ?").all(lojaId, ini.toISOString(), fim.toISOString()) as { criada_em: string; total_centavos: number }[]
    const porDia = new Map<string, number>()
    for (let i = 0; i < n; i++) porDia.set(ymd(dia(-(n - 1) + i)), 0)
    for (const v of vs) { const k = ymd(new Date(v.criada_em)); porDia.set(k, (porDia.get(k) ?? 0) + v.total_centavos) }
    const pag = db.prepare(`SELECT p.forma, COALESCE(SUM(p.valor_centavos),0) AS t FROM venda_pagamentos p JOIN vendas x ON x.id = p.venda_id WHERE x.loja_id = ? AND x.status = 'concluida' AND x.criada_em >= ? AND x.criada_em < ? GROUP BY p.forma ORDER BY t DESC`)
      .all(lojaId, ini.toISOString(), fim.toISOString()) as { forma: string; t: number }[]
    const top = db.prepare(`SELECT i.nome, SUM(i.qtd_milli) AS q, SUM(i.total_centavos) AS t FROM venda_itens i JOIN vendas x ON x.id = i.venda_id WHERE x.loja_id = ? AND x.status = 'concluida' AND x.criada_em >= ? AND x.criada_em < ? GROUP BY i.produto_id, i.nome ORDER BY t DESC LIMIT 6`)
      .all(lojaId, ini.toISOString(), fim.toISOString()) as { nome: string; q: number; t: number }[]
    const desp = (db.prepare("SELECT COALESCE(SUM(valor_centavos),0) AS t FROM caixa_movimentos WHERE motivo NOT GLOB '*#????????-????-????-????-????????????' AND id NOT IN (SELECT substr(motivo, -36) FROM caixa_movimentos WHERE motivo GLOB '*#????????-????-????-????-????????????') AND loja_id = ? AND tipo = 'despesa' AND criado_em >= ? AND criado_em < ?").get(lojaId, ini.toISOString(), fim.toISOString()) as { t: number }).t
    const lanc = listarLancamentos(lojaId, ymd(ini), ymd(dia(0)))
    const despL = lanc.filter((l) => l.tipo === 'despesa').reduce((a, l) => a + l.valorCentavos, 0)
    const recL = lanc.filter((l) => l.tipo === 'receita').reduce((a, l) => a + l.valorCentavos, 0)
    const abertos = (db.prepare('SELECT COUNT(*) AS q FROM caixa_sessoes WHERE loja_id = ? AND fechada_em IS NULL').get(lojaId) as { q: number }).q
    return {
      dias: n, faturamentoCentavos: atual.t, faturamentoAnteriorCentavos: ant.t, vendas: atual.q, vendasAnterior: ant.q,
      produtos: itens(ini, fim), produtosAnterior: itens(iniAnt, ini),
      despesasCentavos: desp + despL, resultadoCentavos: atual.t + recL - desp - despL, caixasAbertos: abertos,
      porDia: [...porDia].map(([data, totalCentavos]) => ({ data, totalCentavos })),
      pagamentos: pag.map((x) => ({ forma: x.forma, totalCentavos: x.t })),
      maisVendidos: top.map((x) => ({ nome: x.nome, qtdMilli: x.q, totalCentavos: x.t })),
    }
  }


  /** Histórico de vendas da loja num período (somente leitura). Cancelar continua só no PDV, com o caixa aberto. */
  function historico(token: string, tipo: TipoPeriodo, ref: string): VendaHistorico[] {
    auth.exigirPermissao(token, 'vendas.ver')
    const f = faixa(tipo, ref)
    const rows = db.prepare(`SELECT v.id, v.numero, v.criada_em, v.total_centavos, v.desconto_centavos, v.status, u.nome AS operador,
        (SELECT COUNT(*) FROM venda_itens i WHERE i.venda_id = v.id) AS itens
      FROM vendas v JOIN usuarios u ON u.id = v.operador_id WHERE v.loja_id = ? AND v.criada_em >= ? AND v.criada_em < ? ORDER BY v.numero DESC LIMIT 1000`)
      .all(loja(), f.ini, f.fim) as { id: string; numero: number; criada_em: string; total_centavos: number; desconto_centavos: number; status: 'concluida' | 'cancelada'; operador: string; itens: number }[]
    const pag = db.prepare('SELECT p.venda_id, p.forma FROM venda_pagamentos p JOIN vendas v ON v.id = p.venda_id WHERE v.loja_id = ? AND v.criada_em >= ? AND v.criada_em < ?').all(loja(), f.ini, f.fim) as { venda_id: string; forma: string }[]
    return rows.map((r) => ({ id: r.id, numero: r.numero, criadaEm: r.criada_em, totalCentavos: r.total_centavos, descontoCentavos: r.desconto_centavos, status: r.status, operadorNome: r.operador, qtdItens: r.itens, formas: [...new Set(pag.filter((x) => x.venda_id === r.id).map((x) => x.forma))] }))
  }

  function detalhe(token: string, vendaId: string): VendaDetalhe {
    auth.exigirPermissao(token, 'vendas.ver')
    const v = db.prepare(`SELECT v.id, v.numero, v.criada_em, v.total_centavos, v.desconto_centavos, v.status, v.motivo_cancelamento, v.cancelada_em, u.nome AS operador
      FROM vendas v JOIN usuarios u ON u.id = v.operador_id WHERE v.id = ? AND v.loja_id = ?`).get(vendaId, loja()) as
      { id: string; numero: number; criada_em: string; total_centavos: number; desconto_centavos: number; status: 'concluida' | 'cancelada'; motivo_cancelamento: string | null; cancelada_em: string | null; operador: string } | undefined
    if (!v) throw new ErroNegocio('Venda não encontrada.')
    const itens = db.prepare('SELECT nome, unidade, qtd_milli, preco_unit_centavos, total_centavos FROM venda_itens WHERE venda_id = ? ORDER BY rowid').all(v.id) as { nome: string; unidade: 'UN' | 'KG'; qtd_milli: number; preco_unit_centavos: number; total_centavos: number }[]
    const pags = db.prepare('SELECT forma, valor_centavos, recebido_centavos FROM venda_pagamentos WHERE venda_id = ?').all(v.id) as { forma: string; valor_centavos: number; recebido_centavos: number }[]
    return {
      id: v.id, numero: v.numero, criadaEm: v.criada_em, totalCentavos: v.total_centavos, descontoCentavos: v.desconto_centavos, status: v.status,
      operadorNome: v.operador, motivoCancelamento: v.motivo_cancelamento, canceladaEm: v.cancelada_em,
      itens: itens.map((i) => ({ nome: i.nome, unidade: i.unidade, qtdMilli: i.qtd_milli, precoCentavos: i.preco_unit_centavos, totalCentavos: i.total_centavos })),
      pagamentos: pags.map((p) => ({ forma: p.forma, valorCentavos: p.valor_centavos, recebidoCentavos: p.recebido_centavos })),
    }
  }


  /** Registro de tudo que foi feito no sistema (quem, quando, o quê). Só leitura. */
  function auditoria(token: string, dias: number): AuditoriaLinha[] {
    auth.exigirPermissao(token, 'auditoria.ver')
    const n = [1, 7, 30].includes(dias) ? dias : 7
    const de = new Date(agora().getTime() - n * 86_400_000).toISOString()
    return (db.prepare(`SELECT a.id, a.data, a.acao, a.detalhe, u.nome AS usuario, g.nome AS gerente
      FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id LEFT JOIN usuarios g ON g.id = a.autorizado_por
      WHERE a.data >= ? ORDER BY a.data DESC LIMIT 1500`).all(de) as { id: string; data: string; acao: string; detalhe: string; usuario: string | null; gerente: string | null }[])
      .map((r) => ({ id: r.id, data: r.data, acao: r.acao, detalhe: r.detalhe, usuarioNome: r.usuario, autorizadoPorNome: r.gerente }))
  }

  return { resumo, salvar, excluir, vendas, painel, historico, detalhe, auditoria }
}
