import { describe, expect, it } from 'vitest'
import { cnpjValido, cpfValido, formatarCnpj } from '../src/core/documentos'

describe('documentos', () => {
  it('valida o CNPJ da empresa (do cupom)', () => {
    expect(cnpjValido('57.833.869/0001-34')).toBe(true)
    expect(cnpjValido('57833869000134')).toBe(true)
  })
  it('recusa CNPJ errado, repetido ou curto', () => {
    expect(cnpjValido('57.833.869/0001-35')).toBe(false)
    expect(cnpjValido('11111111111111')).toBe(false)
    expect(cnpjValido('123')).toBe(false)
  })
  it('valida CPF', () => {
    expect(cpfValido('529.982.247-25')).toBe(true)
    expect(cpfValido('529.982.247-26')).toBe(false)
    expect(cpfValido('111.111.111-11')).toBe(false)
  })
  it('formata CNPJ', () => {
    expect(formatarCnpj('57833869000134')).toBe('57.833.869/0001-34')
  })
})
