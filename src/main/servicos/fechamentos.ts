import type { Banco } from '../db/banco'
import type { PainelImpressoras, RelatorioPeriodo, TipoPeriodo } from '../../shared/ipc'
import { htmlCupom, linhasCaixa, linhasMovimento, linhasRelatorio, usarBobina, type DadosCaixa, type DadosEmpresa } from '../../core/comprovante'
import type { Auth } from './auth'
import { auditar, ErroNegocio, gravarConfig, lerConfig, type Relogio } from './base'

const pad = (n: number): string => String(n).padStart(2, '0')
export const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dataLocal = (s: string): Date => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) throw new ErroNegocio('Data inválida.')
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) throw new ErroNegocio('Data inválida.')
  return d
}

/** Dia: o próprio. Semana: segunda a domingo. Mês: do dia 1 ao último. Sempre no horário LOCAL do computador. */
export function intervalo(tipo: TipoPeriodo, referencia: string): { de: Date; ate: Date } {
  const ref = dataLocal(referencia)
  if (tipo === 'dia') return { de: ref, ate: ref }
  if (tipo === 'semana') {
    const deslocamento = (ref.getDay() + 6) % 7
    const de = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - deslocamento)
    return { de, ate: new Date(de.getFullYear(), de.getMonth(), de.getDate() + 6) }
  }
  if (tipo === 'mes') return { de: new Date(ref.getFullYear(), ref.getMonth(), 1), ate: new Date(ref.getFullYear(), ref.getMonth() + 1, 0) }
  throw new ErroNegocio('Período inválido.')
}

export function relatorioPeriodo(db: Banco, lojaId: string, tipo: TipoPeriodo, referencia: string, agora: Relogio): RelatorioPeriodo {
  const { de, ate } = intervalo(tipo, referencia)
  const ini = de.toISOString()
  const fim = new Date(ate.getFullYear(), ate.getMonth(), ate.getDate() + 1).toISOString()
  const loja = (db.prepare('SELECT nome FROM lojas WHERE id = ?').get(lojaId) as { nome: string } | undefined)?.nome ?? ''

  const vs = db
    .prepare(
      `SELECT v.id, v.criada_em, v.status, v.subtotal_centavos, v.desconto_centavos, v.total_centavos, v.operador_id, u.nome AS operador
       FROM vendas v JOIN usuarios u ON u.id = v.operador_id
       WHERE v.loja_id = ? AND v.criada_em >= ? AND v.criada_em < ?`,
    )
    .all(lojaId, ini, fim) as { id: string; criada_em: string; status: string; subtotal_centavos: number; desconto_centavos: number; total_centavos: number; operador_id: string; operador: string }[]
  const concluidas = vs.filter((v) => v.status === 'concluida')
  const canceladas = vs.filter((v) => v.status === 'cancelada')

  const porForma: Record<string, number> = {}
  for (const r of db
    .prepare(
      `SELECT p.forma, SUM(p.valor_centavos) AS v FROM venda_pagamentos p JOIN vendas v ON v.id = p.venda_id
       WHERE v.loja_id = ? AND v.criada_em >= ? AND v.criada_em < ? AND v.status = 'concluida' GROUP BY p.forma`,
    )
    .all(lojaId, ini, fim) as { forma: string; v: number }[]) porForma[r.forma] = r.v

  const op = new Map<string, { usuarioId: string; nome: string; vendas: number; totalCentavos: number }>()
  const dias = new Map<string, { dia: string; vendas: number; totalCentavos: number }>()
  for (const v of concluidas) {
    const o = op.get(v.operador_id) ?? { usuarioId: v.operador_id, nome: v.operador, vendas: 0, totalCentavos: 0 }
    o.vendas += 1; o.totalCentavos += v.total_centavos; op.set(v.operador_id, o)
    const dia = ymd(new Date(v.criada_em))
    const d = dias.get(dia) ?? { dia, vendas: 0, totalCentavos: 0 }
    d.vendas += 1; d.totalCentavos += v.total_centavos; dias.set(dia, d)
  }

  const mov = { sangria: 0, suprimento: 0, despesa: 0 }
  for (const r of db
    .prepare(`SELECT tipo, SUM(valor_centavos) AS v FROM caixa_movimentos WHERE motivo NOT GLOB '*#????????-????-????-????-????????????' AND id NOT IN (SELECT substr(motivo, -36) FROM caixa_movimentos WHERE motivo GLOB '*#????????-????-????-????-????????????') AND loja_id = ? AND criado_em >= ? AND criado_em < ? GROUP BY tipo`)
    .all(lojaId, ini, fim) as { tipo: keyof typeof mov; v: number }[]) mov[r.tipo] = r.v

  const caixas = (db
    .prepare(
      `SELECT c.numero, u.nome AS operador, c.aberta_em, c.fechada_em, c.valor_inicial_centavos, c.esperado_centavos, c.contado_centavos, c.diferenca_centavos
       FROM caixa_sessoes c JOIN usuarios u ON u.id = c.operador_id WHERE c.loja_id = ? AND c.aberta_em >= ? AND c.aberta_em < ? ORDER BY c.numero`,
    )
    .all(lojaId, ini, fim) as { numero: number; operador: string; aberta_em: string; fechada_em: string | null; valor_inicial_centavos: number; esperado_centavos: number | null; contado_centavos: number | null; diferenca_centavos: number | null }[]).map((c) => ({
    numero: c.numero, operador: c.operador, abertaEm: c.aberta_em, fechadaEm: c.fechada_em, inicialCentavos: c.valor_inicial_centavos,
    esperadoCentavos: c.esperado_centavos, contadoCentavos: c.contado_centavos, diferencaCentavos: c.diferenca_centavos,
  }))

  const produtos = (db.prepare(
    `SELECT i.nome, i.unidade, SUM(i.qtd_milli) AS q, SUM(i.total_centavos) AS t
       FROM venda_itens i JOIN vendas v ON v.id = i.venda_id
      WHERE v.loja_id = ? AND v.criada_em >= ? AND v.criada_em < ? AND v.status = 'concluida'
      GROUP BY i.produto_id, i.nome, i.unidade ORDER BY t DESC, i.nome`).all(lojaId, ini, fim) as { nome: string; unidade: 'UN' | 'KG'; q: number; t: number }[])
    .map((r) => ({ nome: r.nome, unidade: r.unidade, qtdMilli: r.q, totalCentavos: r.t }))
  const categorias = (db.prepare(
    `SELECT COALESCE(c.nome, 'Sem categoria') AS nome, SUM(i.qtd_milli) AS q, SUM(i.total_centavos) AS t
       FROM venda_itens i JOIN vendas v ON v.id = i.venda_id LEFT JOIN produtos p ON p.id = i.produto_id LEFT JOIN categorias c ON c.id = p.categoria_id
      WHERE v.loja_id = ? AND v.criada_em >= ? AND v.criada_em < ? AND v.status = 'concluida'
      GROUP BY COALESCE(c.nome, 'Sem categoria') ORDER BY t DESC`).all(lojaId, ini, fim) as { nome: string; q: number; t: number }[])
    .map((r) => ({ nome: r.nome, qtdMilli: r.q, totalCentavos: r.t }))

  const total = concluidas.reduce((t, v) => t + v.total_centavos, 0)
  return {
    produtos, categorias, inicialCentavos: caixas.reduce((t, c) => t + c.inicialCentavos, 0),
    tipo, de: ymd(de), ate: ymd(ate), lojaNome: loja, geradoEm: agora().toISOString(),
    vendas: concluidas.length,
    canceladas: canceladas.length,
    canceladasCentavos: canceladas.reduce((t, v) => t + v.total_centavos, 0),
    brutoCentavos: concluidas.reduce((t, v) => t + v.subtotal_centavos, 0),
    descontosCentavos: concluidas.reduce((t, v) => t + v.desconto_centavos, 0),
    totalCentavos: total,
    ticketMedioCentavos: concluidas.length ? Math.round(total / concluidas.length) : 0,
    porForma,
    porOperador: [...op.values()].sort((a, b) => b.totalCentavos - a.totalCentavos || a.nome.localeCompare(b.nome)),
    porDia: [...dias.values()].sort((a, b) => a.dia.localeCompare(b.dia)),
    sangriaCentavos: mov.sangria, suprimentoCentavos: mov.suprimento, despesaCentavos: mov.despesa,
    caixas,
    diferencaTotalCentavos: caixas.reduce((t, c) => t + (c.diferencaCentavos ?? 0), 0),
  }
}

export interface Impressora {
  listar(): Promise<string[]>
  /**
   * Imprime. Modo direto: manda o texto (ESC/POS) para a térmica, só o papel necessário.
   * Modo Windows: imprime o HTML pelo driver; sem nome de impressora, abre a janela de impressão.
   */
  imprimir(html: string, nome: string | null, larguraMm?: number, extra?: { linhas: string[]; direta: boolean; titulo: string }): Promise<void>
}

export function criarFechamentos(db: Banco, auth: Auth, agora: Relogio, impressora: Impressora) {
  const loja = (): string => {
    const l = lerConfig(db, 'terminal_loja_id')
    if (!l) throw new ErroNegocio('Este computador ainda não foi configurado.')
    return l
  }
  const empresa = (): DadosEmpresa => (db.prepare('SELECT fantasia, razao, cnpj FROM empresa LIMIT 1').get() as DadosEmpresa | undefined) ?? { fantasia: 'Saint Luiger', razao: '', cnpj: '' }

  function relatorio(token: string, tipo: TipoPeriodo, referencia: string): RelatorioPeriodo {
    auth.exigirPermissao(token, 'caixa.ver')
    return relatorioPeriodo(db, loja(), tipo, String(referencia), agora)
  }

  async function impressoras(token: string): Promise<PainelImpressoras> {
    auth.exigirPermissao(token, 'caixa.ver')
    return { nomes: await impressora.listar(), atual: lerConfig(db, 'impressora_nome') || null, bobina: bobina(), produtos: lerConfig(db, 'impressao_produtos') === '1', modo: modo() }
  }

  const bobina = (): 58 | 80 => (lerConfig(db, 'impressora_bobina') === '58' ? 58 : 80)
  function definirBobina(token: string, mm: number): void {
    const s = auth.exigirPermissao(token, 'caixa.ver')
    if (mm !== 58 && mm !== 80) throw new ErroNegocio('Bobina inválida.')
    gravarConfig(db, 'impressora_bobina', String(mm), agora)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'BOBINA_DEFINIDA', detalhe: `${mm} mm` })
  }
  function definirProdutos(token: string, sim: boolean): void {
    auth.exigirPermissao(token, 'caixa.ver')
    gravarConfig(db, 'impressao_produtos', sim ? '1' : '0', agora)
  }
  const TERMICA = /epson|tm-?t|elgin|bematech|daruma|tanca|knup|sweda|control ?id|pos|t[ée]rmica|receipt|80mm|58mm/i
  const modo = (): 'direta' | 'windows' => {
    const m = lerConfig(db, 'impressao_modo')
    if (m === 'direta' || m === 'windows') return m
    return TERMICA.test(lerConfig(db, 'impressora_nome') || '') ? 'direta' : 'windows'
  }
  function definirModo(token: string, m: string): void {
    const s = auth.exigirPermissao(token, 'caixa.ver')
    if (m !== 'direta' && m !== 'windows') throw new ErroNegocio('Modo inválido.')
    gravarConfig(db, 'impressao_modo', m, agora)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'IMPRESSAO_MODO', detalhe: m })
  }
  /** Monta o texto na largura da bobina escolhida e manda para a impressora, no modo escolhido. */
  const mandar = async (montar: () => string[], titulo: string) => {
    const mm = bobina()
    usarBobina(mm)
    let linhas: string[]
    try { linhas = montar() } finally { usarBobina(80) }
    const nome = lerConfig(db, 'impressora_nome') || null
    const direta = modo() === 'direta'
    if (direta && !nome) throw new ErroNegocio('Escolha a impressora em Caixas (lista "Impressora").')
    await tentar(() => impressora.imprimir(htmlCupom(linhas, mm), nome, mm, { linhas, direta, titulo }))
  }

  function definir(token: string, nome: string | null): void {
    const s = auth.exigirPermissao(token, 'caixa.ver')
    gravarConfig(db, 'impressora_nome', nome ?? '', agora)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'IMPRESSORA_DEFINIDA', detalhe: nome ?? 'nenhuma (pergunta ao imprimir)' })
  }

  async function imprimirFechamento(token: string, tipo: TipoPeriodo, referencia: string): Promise<void> {
    const s = auth.exigirPermissao(token, 'caixa.ver')
    const r = relatorioPeriodo(db, loja(), tipo, String(referencia), agora)
    await mandar(() => linhasRelatorio(r, empresa(), { produtos: lerConfig(db, 'impressao_produtos') === '1' }), 'Saint Luiger - Fechamento')
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'IMPRESSAO_FECHAMENTO', detalhe: `${tipo} ${r.de}${r.de === r.ate ? '' : ` a ${r.ate}`}` })
  }

  /** Comprovante de abertura (e de fechamento, se o caixa já foi fechado). Só de caixas desta loja. */
  async function imprimirCaixa(token: string, numero: number): Promise<void> {
    const s = auth.exigirPermissao(token, 'pdv.vender')
    const c = db
      .prepare(
        `SELECT c.id, c.numero, c.terminal_id, c.aberta_em, c.valor_inicial_centavos, c.fechada_em, c.contado_centavos, c.esperado_centavos, c.diferenca_centavos, u.codigo AS cod, u.nome AS operador, t.numero AS terminal
         FROM caixa_sessoes c JOIN usuarios u ON u.id = c.operador_id JOIN terminais t ON t.id = c.terminal_id WHERE c.numero = ? AND c.loja_id = ?`,
      )
      .get(Number(numero), loja()) as { id: string; numero: number; aberta_em: string; valor_inicial_centavos: number; fechada_em: string | null; contado_centavos: number | null; esperado_centavos: number | null; diferenca_centavos: number | null; cod: number; operador: string; terminal: number } | undefined
    if (!c) throw new ErroNegocio('Caixa não encontrado.')
    const dados: DadosCaixa = { numero: c.numero, terminal: c.terminal, operadorCodigo: c.cod, operador: c.operador, abertaEm: c.aberta_em, inicialCentavos: c.valor_inicial_centavos }
    if (c.fechada_em) {
      const v = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total_centavos),0) AS t FROM vendas WHERE caixa_sessao_id = ? AND status = 'concluida'").get(c.id) as { n: number; t: number }
      const porForma: Record<string, number> = {}
      for (const r of db.prepare("SELECT p.forma, SUM(p.valor_centavos) AS v FROM venda_pagamentos p JOIN vendas x ON x.id = p.venda_id WHERE x.caixa_sessao_id = ? AND x.status = 'concluida' GROUP BY p.forma").all(c.id) as { forma: string; v: number }[]) porForma[r.forma] = r.v
      const mov = { sangria: 0, suprimento: 0, despesa: 0 }
      for (const r of db.prepare(`SELECT tipo, SUM(valor_centavos) AS v FROM caixa_movimentos WHERE motivo NOT GLOB '*#????????-????-????-????-????????????' AND id NOT IN (SELECT substr(motivo, -36) FROM caixa_movimentos WHERE motivo GLOB '*#????????-????-????-????-????????????') AND caixa_sessao_id = ? GROUP BY tipo`).all(c.id) as { tipo: keyof typeof mov; v: number }[]) mov[r.tipo] = r.v
      dados.fechada = { em: c.fechada_em, vendas: v.n, totalCentavos: v.t, porForma, suprimentoCentavos: mov.suprimento, sangriaCentavos: mov.sangria, despesaCentavos: mov.despesa, esperadoCentavos: c.esperado_centavos ?? 0, contadoCentavos: c.contado_centavos ?? 0, diferencaCentavos: c.diferenca_centavos ?? 0 }
    }
    await mandar(() => linhasCaixa(dados, empresa()), `Saint Luiger - Caixa ${c.numero}`)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'IMPRESSAO_CAIXA', detalhe: `Caixa ${c.numero}` })
  }

  /** Comprovante de sangria/suprimento/despesa. Só movimentos desta loja. */
  async function imprimirMovimento(token: string, id: string): Promise<void> {
    const s = auth.exigirPermissao(token, 'pdv.vender')
    const m = db
      .prepare(
        `SELECT m.tipo, m.valor_centavos, m.motivo, m.criado_em, c.numero, u.nome AS operador, a.nome AS autorizou
         FROM caixa_movimentos m JOIN caixa_sessoes c ON c.id = m.caixa_sessao_id JOIN usuarios u ON u.id = m.usuario_id LEFT JOIN usuarios a ON a.id = m.autorizado_por
         WHERE m.id = ? AND m.loja_id = ?`,
      )
      .get(String(id), loja()) as { tipo: 'sangria' | 'suprimento' | 'despesa'; valor_centavos: number; motivo: string; criado_em: string; numero: number; operador: string; autorizou: string | null } | undefined
    if (!m) throw new ErroNegocio('Movimento não encontrado.')
    const d = { tipo: m.tipo, caixaNumero: m.numero, operador: m.operador, autorizadoPor: m.autorizou, em: m.criado_em, valorCentavos: m.valor_centavos, motivo: m.motivo.replace(/\s*#[0-9a-f-]{36}$/, '') }
    await mandar(() => linhasMovimento(d, empresa()), `Saint Luiger - ${m.tipo}`)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'IMPRESSAO_MOVIMENTO', detalhe: `${m.tipo} caixa ${m.numero}` })
  }

  return { relatorio, impressoras, definir, definirBobina, definirProdutos, definirModo, imprimirMovimento, imprimirFechamento, imprimirCaixa }
}

/** Impressora desligada, sem papel ou fora da rede não pode virar erro misterioso na tela. */
async function tentar(fn: () => Promise<void>): Promise<void> {
  try {
    await fn()
  } catch (e) {
    if (e instanceof ErroNegocio) throw e
    throw new ErroNegocio('Não consegui imprimir. Confira se a impressora está ligada, com papel e selecionada em Fechamentos.')
  }
}
