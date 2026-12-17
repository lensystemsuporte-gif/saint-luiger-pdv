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
