import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abrirEMigrar } from '../src/main/db/banco'
import { criarHandlers } from '../src/main/ipc'
import { listarBackups } from '../src/main/servicos/backup'
import { configuracaoInicial } from '../src/main/servicos/setup'
import { criarRelogio, DADOS_VALIDOS } from './ajuda'

const pastas: string[] = []
afterEach(() => { while (pastas.length) rmSync(pastas.pop()!, { recursive: true, force: true }) })

describe('backup ao fechar o caixa', () => {
  it('fechar o caixa gera um backup de fechamento e registra falha sem derrubar o fechamento', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'sl-fch-')); pastas.push(pasta)
    const relogio = criarRelogio()
    const db = abrirEMigrar(join(pasta, 'dados', 'saint-luiger.db'), relogio.agora)
    configuracaoInicial(db, relogio.agora, DADOS_VALIDOS)
    const logs: string[] = []
    const h = criarHandlers(db, 'teste', relogio.agora, undefined, { pastaDados: pasta, log: (l) => logs.push(l) })
    const admin = (db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }).id
    const l = await h['login:entrar'](admin, '482915')
    if (!l.ok) throw new Error('login')
    const t = l.sessao.token
    await h['caixa:abrir'](t, 5000)
    const r = await h['caixa:fechar'](t, 5000)
    expect(r).toBeTruthy()
    expect(logs).toEqual([])
    expect(listarBackups(pasta).map((b) => b.tipo)).toContain('fechamento')
    db.close()
  })
})
