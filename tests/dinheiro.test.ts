import { describe, expect, it } from 'vitest'
import { formatarReais, lerReais, margemPercentual } from '../src/core/dinheiro'

describe('dinheiro', () => {
  it('lê valores como a equipe digita', () => {
    expect(lerReais('1,99')).toBe(199)
    expect(lerReais('10')).toBe(1000)
    expect(lerReais('R$ 9,50')).toBe(950)
    expect(lerReais('1.234,56')).toBe(123456)
    expect(lerReais('3,5')).toBe(350)
    expect(lerReais('0,05')).toBe(5)
    expect(lerReais('59.90')).toBe(5990)
  })
  it('recusa lixo', () => {
    for (const x of ['', 'abc', '1,999', '-3', '1,2,3', '10 reais']) expect(lerReais(x)).toBeNull()
  })
  it('formata em reais', () => {
    expect(formatarReais(199).replace(/\s/g, ' ')).toBe('R$ 1,99')
    expect(formatarReais(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56')
  })
  it('calcula a margem sobre o preço de venda', () => {
    expect(margemPercentual(1000, 600)).toBe(40)
    expect(margemPercentual(199, 100)).toBe(49.7)
    expect(margemPercentual(0, 10)).toBeNull()
  })
})
