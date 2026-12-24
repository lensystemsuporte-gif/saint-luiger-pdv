import { formatarReais } from './dinheiro'
import { formatarQuantidade } from './vendas'
import type { RelatorioPeriodo } from '../shared/ipc'

/** Colunas do cupom: 40 na bobina de 80 mm, 32 na de 58 mm. Tudo é montado em texto puro: fácil de testar e de imprimir em qualquer impressora. */
export const COLUNAS = 40
export const COLUNAS_58 = 32
let col = COLUNAS
/** Escolhe a largura da bobina antes de montar o texto (vale para a próxima montagem). */
export function usarBobina(mm: number): void { col = mm === 58 ? COLUNAS_58 : COLUNAS }

export const NOME_FORMA: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'PIX', cartao_debito: 'Cartão débito', cartao_credito: 'Cartão crédito' }

export const linha = (esq: string, dir: string, largura = col): string => {
  const e = esq.length + dir.length + 1 > largura ? esq.slice(0, Math.max(1, largura - dir.length - 1)) : esq
  return e + ' '.repeat(Math.max(1, largura - e.length - dir.length)) + dir
}
export const centro = (t: string, largura = col): string => ' '.repeat(Math.max(0, Math.floor((largura - t.length) / 2))) + t
export const traco = (c = '-'): string => c.repeat(col)
const rs = (c: number): string => formatarReais(c).replace(' ', ' ')

export interface DadosEmpresa { fantasia: string; razao: string; cnpj: string }

const dataBr = (ymd: string): string => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`
const hora = (iso: string): string => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const TITULO = { dia: 'FECHAMENTO DO DIA', semana: 'FECHAMENTO DA SEMANA', mes: 'FECHAMENTO DO MÊS' } as const

function cabecalho(e: DadosEmpresa, titulo: string): string[] {
  return [centro(e.fantasia.toUpperCase().slice(0, col)), centro(`CNPJ ${e.cnpj}`), traco('='), centro(titulo), traco('=')]
}

/** Fechamento: primeiro o resumo (total, pagamentos, gaveta, caixas); a lista de produtos só se pedir (gasta muito papel). */
export function linhasRelatorio(r: RelatorioPeriodo, e: DadosEmpresa, opcoes: { produtos?: boolean } = {}): string[] {
  const L: string[] = [...cabecalho(e, TITULO[r.tipo])]
  L.push(r.tipo === 'dia' ? `Dia ${dataBr(r.de)}` : `Período ${dataBr(r.de)} a ${dataBr(r.ate)}`, r.lojaNome, traco())
  L.push(linha('Vendas', String(r.vendas)), linha('Ticket médio', rs(r.ticketMedioCentavos)))
  L.push(linha('Subtotal', rs(r.brutoCentavos)), linha('Descontos', `- ${rs(r.descontosCentavos)}`), linha('TOTAL VENDIDO', rs(r.totalCentavos)))
  if (r.canceladas) L.push(linha(`Canceladas (${r.canceladas})`, rs(r.canceladasCentavos)))
  L.push(traco(), 'FORMAS DE PAGAMENTO')
  for (const [f, v] of Object.entries(r.porForma)) L.push(linha(NOME_FORMA[f] ?? f, rs(v)))
  if (!Object.keys(r.porForma).length) L.push('Sem vendas no período')
  {
    const dinheiroVendas = r.porForma['dinheiro'] ?? 0
    const gaveta = r.inicialCentavos + dinheiroVendas + r.suprimentoCentavos - r.sangriaCentavos - r.despesaCentavos
    L.push(traco(), 'MOVIMENTO DE CAIXA', linha('Abertura (troco inicial)', `+ ${rs(r.inicialCentavos)}`), linha('Vendas em dinheiro', `+ ${rs(dinheiroVendas)}`))
    if (r.suprimentoCentavos) L.push(linha('Suprimentos', `+ ${rs(r.suprimentoCentavos)}`))
    if (r.sangriaCentavos) L.push(linha('Sangrias', `- ${rs(r.sangriaCentavos)}`))
    if (r.despesaCentavos) L.push(linha('Despesas', `- ${rs(r.despesaCentavos)}`))
    L.push(linha('TOTAL NA GAVETA', rs(gaveta)))
  }
  if (r.caixas.length) {
    L.push(traco(), 'CAIXAS')
    for (const c of r.caixas) {
      L.push(linha(`Caixa ${c.numero}`, c.operador), `  Abriu   ${hora(c.abertaEm)}`, c.fechadaEm ? `  Fechou  ${hora(c.fechadaEm)}` : '  (ainda aberto)')
      if (c.esperadoCentavos !== null && c.diferencaCentavos === 0) L.push(linha('  Dinheiro na gaveta', rs(c.esperadoCentavos)))
      else if (c.esperadoCentavos !== null && c.contadoCentavos !== null) L.push(linha('  Dinheiro esperado', rs(c.esperadoCentavos)), linha('  Dinheiro contado', rs(c.contadoCentavos)))
      if (c.diferencaCentavos !== null && c.diferencaCentavos !== 0) L.push(linha('  Diferença', c.diferencaCentavos === 0 ? 'bateu' : `${c.diferencaCentavos > 0 ? 'sobra' : 'falta'} ${rs(Math.abs(c.diferencaCentavos))}`))
    }
    L.push(linha('Diferença total', r.diferencaTotalCentavos === 0 ? 'nenhuma' : `${r.diferencaTotalCentavos > 0 ? '+' : '-'} ${rs(Math.abs(r.diferencaTotalCentavos))}`))
  }
  if (r.porOperador.length) {
    L.push(traco(), 'POR FUNCIONÁRIO')
    for (const o of r.porOperador) L.push(linha(o.nome, rs(o.totalCentavos)), `  ${o.vendas} venda(s)`)
  }
  if (r.tipo !== 'dia' && r.porDia.length) {
    L.push(traco(), 'POR DIA')
    for (const d of r.porDia) L.push(linha(`${dataBr(d.dia).slice(0, 5)}  ${d.vendas} venda(s)`, rs(d.totalCentavos)))
  }
  if (r.categorias.length) {
    L.push(traco(), 'TOTAL POR CATEGORIA')
    for (const c of r.categorias) L.push(linha(`${c.nome} (${Math.round(c.qtdMilli / 1000)})`, rs(c.totalCentavos)))
  }
  if (opcoes.produtos) {
    if (r.produtos.length) {
      L.push(traco(), 'PRODUTOS VENDIDOS', linha('Produto', 'Qtd     Total'))
      for (const p of r.produtos) {
        const q = formatarQuantidade(p.qtdMilli, p.unidade)
        L.push(linha(p.nome.slice(0, 21), `${q.padStart(7)} ${rs(p.totalCentavos).padStart(9)}`))
      }
      L.push(linha('Itens diferentes', String(r.produtos.length)))
    }
  }
  L.push(traco('='), centro(`Impresso ${hora(r.geradoEm)}`), '', '')
  return L
}

export interface DadosMovimento { tipo: 'sangria' | 'suprimento' | 'despesa'; caixaNumero: number; operador: string; autorizadoPor: string | null; em: string; valorCentavos: number; motivo: string }
const TITULO_MOV = { sangria: 'SANGRIA', suprimento: 'SUPRIMENTO', despesa: 'DESPESA DO CAIXA' } as const

/** Comprovante de sangria / suprimento / despesa, com espaço para assinatura. */
export function linhasMovimento(d: DadosMovimento, e: DadosEmpresa): string[] {
  const L: string[] = [...cabecalho(e, TITULO_MOV[d.tipo])]
  L.push(linha('Caixa nº', String(d.caixaNumero)), linha('Data', hora(d.em)), linha('Operador', d.operador.slice(0, 24)))
  if (d.autorizadoPor) L.push(linha('Autorizado por', d.autorizadoPor.slice(0, 20)))
  L.push(traco(), linha('VALOR', rs(d.valorCentavos)), 'Motivo:')
  for (let i = 0; i < d.motivo.length; i += col) L.push(d.motivo.slice(i, i + col))
  L.push('', '', centro('_'.repeat(Math.min(30, col - 4))), centro('Assinatura'), traco('='), '', '', '')
  return L
}

export interface DadosCaixa {
  numero: number
  terminal: number
  operadorCodigo: number
  operador: string
  abertaEm: string
  inicialCentavos: number
  fechada?: { em: string; vendas: number; totalCentavos: number; porForma: Record<string, number>; suprimentoCentavos: number; sangriaCentavos: number; despesaCentavos: number; esperadoCentavos: number; contadoCentavos: number; diferencaCentavos: number }
}

/** Comprovante no mesmo formato do que a equipe já conhece: terminal, operador, valor inicial e número da abertura. */
export function linhasCaixa(d: DadosCaixa, e: DadosEmpresa): string[] {
  const L: string[] = [...cabecalho(e, d.fechada ? 'FECHAMENTO DE CAIXA' : 'ABERTURA DE CAIXA')]
  L.push(linha('Caixa nº', String(d.numero)), linha('Terminal', String(d.terminal)), linha('Operador', `${d.operadorCodigo} ${d.operador}`.slice(0, 24)), linha('Abertura', hora(d.abertaEm)), linha('Valor inicial', rs(d.inicialCentavos)))
  if (d.fechada) {
    const f = d.fechada
    L.push(traco(), linha('Fechamento', hora(f.em)), linha('Vendas', String(f.vendas)), linha('Total vendido', rs(f.totalCentavos)))
    for (const [k, v] of Object.entries(f.porForma)) L.push(linha(`  ${NOME_FORMA[k] ?? k}`, rs(v)))
    if (f.suprimentoCentavos) L.push(linha('Suprimentos', `+ ${rs(f.suprimentoCentavos)}`))
    if (f.sangriaCentavos) L.push(linha('Sangrias', `- ${rs(f.sangriaCentavos)}`))
    if (f.despesaCentavos) L.push(linha('Despesas', `- ${rs(f.despesaCentavos)}`))
    if (f.diferencaCentavos === 0) L.push(traco(), linha('DINHEIRO NA GAVETA', rs(f.esperadoCentavos)))
    else L.push(traco(), linha('Dinheiro esperado', rs(f.esperadoCentavos)), linha('Dinheiro contado', rs(f.contadoCentavos)), linha('DIFERENÇA', f.diferencaCentavos === 0 ? 'bateu' : `${f.diferencaCentavos > 0 ? 'sobra' : 'falta'} ${rs(Math.abs(f.diferencaCentavos))}`))
  }
  L.push(traco('='), '', '', '')
  return L
}

const escapar = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Página HTML da bobina (80 ou 58 mm): sem margens, letra monoespaçada, sem cores (impressora térmica é preto e branco). */
export function htmlCupom(linhas: string[], mm = 80): string {
  const b58 = mm === 58
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
@page { margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
body { width: ${b58 ? '48mm' : '66mm'}; padding: ${b58 ? '2mm 3mm 6mm 4mm' : '2mm 4mm 6mm 8mm'}; }
pre { margin: 0; font: ${b58 ? '10px' : '11px'}/1.25 Consolas, "Courier New", monospace; color: #000; white-space: pre; }
</style></head><body><pre>${escapar(linhas.join('\n'))}</pre></body></html>`
}
