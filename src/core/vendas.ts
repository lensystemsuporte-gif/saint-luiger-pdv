/** Regras de venda puras: a tela e o banco usam as mesmas contas, então nunca discordam. */

export type FormaPagamento = 'dinheiro' | 'pix' | 'cartao_debito' | 'cartao_credito' | 'fiado'
export const FORMAS: { id: FormaPagamento; nome: string }[] = [
  { id: 'dinheiro', nome: 'Dinheiro' },
  { id: 'pix', nome: 'PIX' },
  { id: 'cartao_debito', nome: 'Cartão de débito' },
  { id: 'cartao_credito', nome: 'Cartão de crédito' },
  { id: 'fiado', nome: 'Fiado (cliente)' },
]

/** Quantidade em milésimos: 1 unidade = 1000; 350 g = 350. Assim não há erro de ponto flutuante com peso. */
export const totalItem = (precoCentavos: number, qtdMilli: number): number => Math.round((precoCentavos * qtdMilli) / 1000)

export function somaItens(itens: { precoCentavos: number; qtdMilli: number }[]): number {
  return itens.reduce((t, i) => t + totalItem(i.precoCentavos, i.qtdMilli), 0)
}

/**
 * "3" → 3 unidades · quilo: "0,350" = 350 g, "350" = 350 g, "2" = 2 kg, "1,5" = 1,5 kg.
 * Sem vírgula, número a partir de 20 é lido como gramas.
 */
export function lerQuantidade(texto: string, unidade: 'UN' | 'KG'): number | null {
  const t = texto.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null
  if (unidade === 'UN') return /^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= 999 ? Number(t) * 1000 : null
  const n = Number(t)
  const milli = t.includes('.') ? Math.round(n * 1000) : n >= 20 ? n : n * 1000
  return milli >= 1 && milli <= 99_999 ? milli : null
}

export const formatarQuantidade = (qtdMilli: number, unidade: 'UN' | 'KG'): string =>
  unidade === 'UN' ? String(qtdMilli / 1000) : `${(qtdMilli / 1000).toFixed(3).replace('.', ',')} kg`

export interface PagamentoEntrada {
  forma: FormaPagamento
  valorCentavos: number
}

export type ResultadoPagamento =
  | { ok: true; troco: number; dinheiroLiquido: number; dinheiroRecebido: number }
  | { ok: false; erro: string }

/**
 * Confere o pagamento. Troco só sai do dinheiro: cartão e PIX não podem passar do que falta pagar.
 * `valorCentavos` é o que o cliente entregou em cada forma.
 */
export function conferirPagamento(totalCentavos: number, pagamentos: PagamentoEntrada[]): ResultadoPagamento {
  if (pagamentos.length === 0) return { ok: false, erro: 'Informe a forma de pagamento.' }
  if (pagamentos.some((p) => !Number.isInteger(p.valorCentavos) || p.valorCentavos <= 0)) return { ok: false, erro: 'Valor de pagamento inválido.' }
  const dinheiro = pagamentos.filter((p) => p.forma === 'dinheiro').reduce((t, p) => t + p.valorCentavos, 0)
  const outros = pagamentos.filter((p) => p.forma !== 'dinheiro').reduce((t, p) => t + p.valorCentavos, 0)
  if (outros > totalCentavos) return { ok: false, erro: 'Cartão e PIX não podem passar do valor da venda.' }
  const total = dinheiro + outros
  if (total < totalCentavos) return { ok: false, erro: 'Falta receber.' }
  const troco = total - totalCentavos
  if (dinheiro > 0 && troco >= dinheiro) return { ok: false, erro: 'O dinheiro informado não é necessário: o cartão/PIX já cobre a venda.' }
  return { ok: true, troco, dinheiroLiquido: dinheiro - troco, dinheiroRecebido: dinheiro }
}

/** "10%" → 10% do total · "2,50" → R$ 2,50. Vazio → 0. Inválido ou maior/igual ao total → null. */
export function lerDesconto(texto: string, totalCentavos: number): number | null {
  const t = texto.trim()
  if (t === '') return 0
  let c: number | null
  if (t.endsWith('%')) {
    const n = Number(t.slice(0, -1).replace(',', '.'))
    c = Number.isFinite(n) && n > 0 ? Math.round((totalCentavos * n) / 100) : null
  } else {
    const m = /^R?\$?\s*(\d+(?:[.,]\d{1,2})?)$/.exec(t.replace(/\s/g, ''))
    c = m ? Math.round(Number(m[1].replace(',', '.')) * 100) : null
  }
  return c !== null && c > 0 && c < totalCentavos ? c : null
}
