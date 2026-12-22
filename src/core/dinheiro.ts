/** Dinheiro sempre em centavos (inteiro): nunca 0,1 + 0,2 = 0,30000000000000004. */

/** "1,99" → 199 · "10" → 1000 · "R$ 9,50" → 950 · "1.234,56" → 123456. Inválido → null. */
export function lerReais(texto: string): number | null {
  let t = texto.replace(/R\$/gi, '').replace(/\s/g, '')
  if (t === '') return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '') // 1.234 = mil duzentos e trinta e quatro
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const [reais, cent = ''] = t.split('.')
  return Number(reais) * 100 + Number(cent.padEnd(2, '0'))
}

export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Margem sobre o preço de venda, em % com 1 casa. Sem preço de venda → null. */
export function margemPercentual(precoCentavos: number, custoCentavos: number): number | null {
  if (precoCentavos <= 0) return null
  return Math.round(((precoCentavos - custoCentavos) / precoCentavos) * 1000) / 10
}

/** Arredonda para cima terminando em ,90 (R$ 26,37 → R$ 26,90; R$ 26,95 → R$ 27,90). */
export function arredondar90(centavos: number): number {
  const c = Math.ceil(centavos)
  const alvo = Math.floor(c / 100) * 100 + 90
  return alvo >= c ? alvo : alvo + 100
}

export interface SugestaoPreco {
  /** Quanto o custo subiu, em % (ex.: 10,3). */
  aumentoCustoPct: number
  /** Margem de hoje, em %, que o preço sugerido mantém. */
  margemPct: number
  /** Preço que mantém a mesma margem %, arredondado em ,90. */
  manterMargem: number
  /** Preço mínimo para continuar ganhando os mesmos R$ por unidade, arredondado em ,90. */
  manterLucro: number
}

/**
 * Quando o custo sobe: quanto cobrar para não perder lucro.
 * Só sugere quando há custo antigo e novo, o custo subiu e o preço atual cobria o custo antigo.
 */
export function sugerirPreco(precoAtual: number, custoAntigo: number, custoNovo: number): SugestaoPreco | null {
  if (!(custoAntigo > 0) || !(custoNovo > custoAntigo) || !(precoAtual > custoAntigo)) return null
  return {
    aumentoCustoPct: Math.round(((custoNovo - custoAntigo) / custoAntigo) * 1000) / 10,
    margemPct: Math.round(((precoAtual - custoAntigo) / precoAtual) * 1000) / 10,
    manterMargem: arredondar90((precoAtual * custoNovo) / custoAntigo),
    manterLucro: arredondar90(precoAtual + (custoNovo - custoAntigo)),
  }
}
