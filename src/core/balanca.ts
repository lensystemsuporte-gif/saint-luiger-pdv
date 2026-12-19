/**
 * Etiqueta da balança (EAN-13 que começa com 2):
 *   2 + código do produto (4 ou 5 dígitos) + valor (preço em centavos ou peso em gramas) + dígito verificador.
 * Ex. (4 dígitos, preço): 2 0012 0 01250 D  → produto 12, R$ 12,50.
 */
export interface CfgBalanca { digitos: 4 | 5; modo: 'preco' | 'peso' }

export function digitoEan13(doze: string): number {
  let s = 0
  for (let i = 0; i < 12; i++) s += Number(doze[i]) * (i % 2 ? 3 : 1)
  return (10 - (s % 10)) % 10
}

export function lerEtiquetaBalanca(codigo: string, cfg: CfgBalanca): { plu: number; valor: number } | null {
  if (!/^2\d{12}$/.test(codigo)) return null
  if (digitoEan13(codigo.slice(0, 12)) !== Number(codigo[12])) return null
  const d = cfg.digitos === 5 ? 5 : 4
  const plu = Number(codigo.slice(1, 1 + d))
  const valor = Number(codigo.slice(1 + d, 12))
  if (!plu || !valor) return null
  return { plu, valor }
}
