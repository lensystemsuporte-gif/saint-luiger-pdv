import { describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { criarAtualizacao, type AtualizadorLike } from '../src/main/servicos/atualizacao'

function falso() {
  const e = new EventEmitter()
  const a = Object.assign(e, {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    allowPrerelease: true,
    checkForUpdates: vi.fn(() => Promise.resolve()),
    quitAndInstall: vi.fn(),
  }) as unknown as AtualizadorLike & EventEmitter & { checkForUpdates: ReturnType<typeof vi.fn>; quitAndInstall: ReturnType<typeof vi.fn> }
  return a
}
const semTimer = ((() => ({ unref() {} })) as unknown) as typeof setInterval

describe('atualização automática', () => {
  it('sem atualizador (desenvolvimento) fica inativa e não instala nada', () => {
    const at = criarAtualizacao(null)
    expect(at.estado().situacao).toBe('inativa')
    expect(at.instalar()).toBe(false)
  })

  it('configura baixar sozinho, instalar ao fechar e ignorar versões de teste', () => {
    const a = falso()
    criarAtualizacao(a, semTimer)
    expect(a.autoDownload).toBe(true)
    expect(a.autoInstallOnAppQuit).toBe(true)
    expect(a.allowPrerelease).toBe(false)
    expect(a.checkForUpdates).toHaveBeenCalledTimes(1)
  })

  it('segue o ciclo procurar → baixar → pronta', () => {
    const a = falso()
    const at = criarAtualizacao(a, semTimer)
    a.emit('checking-for-update')
    expect(at.estado().situacao).toBe('procurando')
    a.emit('update-available', { version: '0.3.0' })
    a.emit('download-progress', { percent: 41.6 })
    expect(at.estado()).toEqual({ situacao: 'baixando', versaoNova: '0.3.0', percentual: 42 })
    a.emit('update-downloaded', { version: '0.3.0' })
    expect(at.estado()).toEqual({ situacao: 'pronta', versaoNova: '0.3.0' })
  })

  it('só reinicia para instalar quando a versão já foi baixada', () => {
    const a = falso()
    const at = criarAtualizacao(a, semTimer)
    expect(at.instalar()).toBe(false)
    a.emit('update-available', { version: '0.3.0' })
    expect(at.instalar()).toBe(false)
    expect(a.quitAndInstall).not.toHaveBeenCalled()
    a.emit('update-downloaded', { version: '0.3.0' })
    expect(at.instalar()).toBe(true)
    expect(a.quitAndInstall).toHaveBeenCalledTimes(1)
  })

  it('falha de internet não derruba nada e não apaga uma versão já baixada', () => {
    const a = falso()
    const at = criarAtualizacao(a, semTimer)
    a.emit('error', new Error('sem rede'))
    expect(at.estado().situacao).toBe('erro')
    a.emit('update-downloaded', { version: '0.3.0' })
    a.emit('error', new Error('sem rede'))
    expect(at.estado().situacao).toBe('pronta')
  })

  it('não procura de novo enquanto baixa ou já tem versão pronta', () => {
    const a = falso()
    const at = criarAtualizacao(a, semTimer)
    a.emit('update-available', { version: '0.3.0' })
    at.verificar()
    expect(a.checkForUpdates).toHaveBeenCalledTimes(1)
  })
})
