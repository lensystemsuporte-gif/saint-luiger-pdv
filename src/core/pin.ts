import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { PERFIS_PIN_FORTE } from '../shared/permissoes'

/** Custo do scrypt. Alto o bastante para frear força bruta, rápido o bastante para o balcão (~50 ms). */
const N = 16384
const R = 8
const P = 1
const TAM = 32

export const PIN_MIN_PADRAO = 4
export const PIN_MIN_FORTE = 6
export const PIN_MAX = 8

/** Formato guardado: scrypt$N$r$p$salt$hash (base64). Nunca se guarda o PIN em si. */
export function hashPin(pin: string): string {
  const salt = randomBytes(16)
  const h = scryptSync(pin, salt, TAM, { N, r: R, p: P })
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${h.toString('base64')}`
}

export function verificarPin(pin: string, armazenado: string): boolean {
  const partes = armazenado.split('$')
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false
  const [, n, r, p, salt, esperado] = partes
  try {
    const esperadoBuf = Buffer.from(esperado, 'base64')
    const h = scryptSync(pin, Buffer.from(salt, 'base64'), esperadoBuf.length, { N: +n, r: +r, p: +p })
    return h.length === esperadoBuf.length && timingSafeEqual(h, esperadoBuf)
  } catch {
    return false
  }
}

const SEQUENCIAS = '01234567890'
const SEQUENCIAS_INV = '09876543210'

/** Devolve a mensagem de erro, ou null se o PIN é aceitável para o perfil. */
export function validarPin(pin: string, perfilId: string): string | null {
  if (!/^\d+$/.test(pin)) return 'O PIN deve ter apenas números.'
  const min = PERFIS_PIN_FORTE.includes(perfilId) ? PIN_MIN_FORTE : PIN_MIN_PADRAO
  if (pin.length < min) return `O PIN deve ter pelo menos ${min} números.`
  if (pin.length > PIN_MAX) return `O PIN deve ter no máximo ${PIN_MAX} números.`
  if (/^(\d)\1+$/.test(pin)) return 'Evite PIN com todos os números iguais.'
  if (SEQUENCIAS.includes(pin) || SEQUENCIAS_INV.includes(pin)) return 'Evite PIN em sequência (como 123456).'
  return null
}
