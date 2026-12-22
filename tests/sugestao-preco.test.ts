import { describe, expect, it } from 'vitest'
import { arredondar90, sugerirPreco } from '../src/core/dinheiro'

describe('sugestão de preço quando o custo sobe', () => {
  it('arredonda para cima em ,90', () => {
    expect(arredondar90(2637)).toBe(2690)
    expect(arredondar90(2690)).toBe(2690)
    expect(arredondar90(2695)).toBe(2790)
    expect(arredondar90(2600)).toBe(2690)
    expect(arredondar90(2600.4)).toBe(2690)
  })
  it('mantém a margem % e o lucro em reais', () => {
    // vende 24,90, custava 14,50, passou a 16,00 (+10,3%)
    const s = sugerirPreco(2490, 1450, 1600)!
    expect(s.aumentoCustoPct).toBe(10.3)
    expect(s.margemPct).toBe(41.8)
    expect(s.manterMargem).toBe(2790) // 24,90 × 16/14,50 = 27,48 → 27,90
    expect(s.manterLucro).toBe(2690) // 24,90 + 1,50 = 26,40 → 26,90
  })
  it('não sugere quando o custo caiu, não tinha custo ou já dava prejuízo', () => {
    expect(sugerirPreco(2490, 1450, 1400)).toBeNull()
    expect(sugerirPreco(2490, 0, 1600)).toBeNull()
    expect(sugerirPreco(1000, 1450, 1600)).toBeNull()
  })
})
