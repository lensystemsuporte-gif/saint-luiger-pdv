import { describe, expect, it } from 'vitest'
import { montarEscPos, paraCp850 } from '../src/core/escpos'

describe('impressão direta ESC/POS', () => {
  it('acentos do português na página PC850', () => {
    expect(paraCp850('ção')).toEqual([0x87, 0xc6, 0x6f])
    expect(paraCp850('ÁÉÍÓÚ âêô õ º')).toEqual([0xb5, 0x90, 0xd6, 0xe0, 0xe9, 0x20, 0x83, 0x88, 0x93, 0x20, 0xe4, 0x20, 0xa7])
    expect(paraCp850('R$ 1,00 − x')).toEqual([...Buffer.from('R$ 1,00 - x')])
    expect(paraCp850('😀')).toEqual([0x3f])
  })
  it('começa inicializando, escolhe PC850, uma linha por linha e corta no final', () => {
    const b = [...montarEscPos(['A', 'Ç'])]
    expect(b.slice(0, 5)).toEqual([0x1b, 0x40, 0x1b, 0x74, 0x02])
    expect(b.slice(5, 9)).toEqual([0x41, 0x0a, 0x80, 0x0a])
    expect(b.slice(-4)).toEqual([0x1d, 0x56, 0x42, 0x03])
  })
})
