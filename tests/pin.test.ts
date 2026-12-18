import { describe, expect, it } from 'vitest'
import { hashPin, validarPin, verificarPin } from '../src/core/pin'

describe('hash do PIN', () => {
  it('nunca guarda o PIN em texto e usa sal diferente a cada vez', () => {
    const a = hashPin('482915')
    const b = hashPin('482915')
    expect(a).not.toContain('482915')
    expect(a).not.toBe(b)
    expect(a.startsWith('scrypt$')).toBe(true)
  })
  it('confere o PIN certo e recusa o errado', () => {
    const h = hashPin('482915')
    expect(verificarPin('482915', h)).toBe(true)
    expect(verificarPin('482916', h)).toBe(false)
    expect(verificarPin('', h)).toBe(false)
  })
  it('recusa hash malformado sem quebrar', () => {
    expect(verificarPin('1234', 'lixo')).toBe(false)
    expect(verificarPin('1234', 'scrypt$a$b$c$d$e')).toBe(false)
  })
})

describe('regras do PIN', () => {
  it('operador: 4 a 8 números', () => {
    expect(validarPin('4827', 'operador')).toBeNull()
    expect(validarPin('482', 'operador')).toMatch(/pelo menos 4/)
    expect(validarPin('482915374', 'operador')).toMatch(/no máximo 8/)
  })
  it('administrador e gerente: mínimo de 6 números', () => {
    expect(validarPin('4827', 'admin')).toMatch(/pelo menos 6/)
    expect(validarPin('4827', 'gerente')).toMatch(/pelo menos 6/)
    expect(validarPin('482915', 'gerente')).toBeNull()
  })
  it('recusa letras, números repetidos e sequências', () => {
    expect(validarPin('48a7', 'operador')).toMatch(/apenas números/)
    expect(validarPin('1111', 'operador')).toMatch(/iguais/)
    expect(validarPin('123456', 'admin')).toMatch(/sequência/)
    expect(validarPin('654321', 'admin')).toMatch(/sequência/)
  })
})
