import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { abrirBanco, abrirEMigrar, transacao } from '../src/main/db/banco'
import { MIGRACOES, migrar, versaoAtual } from '../src/main/db/migracoes'

describe('banco e migrações', () => {
  it('cria todas as tabelas e é seguro rodar de novo', () => {
    const db = abrirBanco(':memory:')
    expect(versaoAtual(db)).toBe(0)
    expect(migrar(db)).toBe(MIGRACOES.length)
    expect(migrar(db)).toBe(0)
    const tabelas = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name)
    for (const t of ['empresa', 'lojas', 'terminais', 'perfis', 'perfil_permissoes', 'usuarios', 'usuario_permissoes', 'sessoes', 'auditoria', 'sync_outbox', 'sync_estado', 'config']) {
      expect(tabelas).toContain(t)
    }
  })
  it('mantém as chaves estrangeiras ligadas', () => {
    const db = abrirEMigrar(':memory:')
    expect(() =>
      db.prepare(`INSERT INTO usuarios (id, codigo, nome, perfil_id, pin_hash, criado_em, atualizado_em) VALUES ('x', 1, 'a', 'nao-existe', 'h', 't', 't')`).run(),
    ).toThrow()
  })
  it('transação desfaz tudo se algo falhar no meio', () => {
    const db = abrirEMigrar(':memory:')
    expect(() =>
      transacao(db, () => {
        db.prepare("INSERT INTO config (chave, valor, atualizado_em) VALUES ('a', '1', 't')").run()
        throw new Error('queda no meio')
      }),
    ).toThrow('queda no meio')
    expect(db.prepare('SELECT COUNT(*) AS n FROM config').get()).toEqual({ n: 0 })
  })
  it('usa WAL e synchronous FULL em arquivo (proteção contra queda de energia)', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'sl-'))
    try {
      const db = abrirEMigrar(join(pasta, 'dados', 'teste.db'))
      expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' })
      expect(db.prepare('PRAGMA synchronous').get()).toEqual({ synchronous: 2 })
      db.close()
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })
  it('faz cópia de segurança antes de migrar um banco que já tem dados', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'sl-'))
    try {
      const caminho = join(pasta, 'teste.db')
      const v1 = abrirBanco(caminho)
      migrar(v1)
      v1.prepare("INSERT INTO config (chave, valor, atualizado_em) VALUES ('k', 'v', 't')").run()
      v1.close()
      const sonda = abrirBanco(caminho)
      const antiga = versaoAtual(sonda)
      sonda.close() // no Windows, arquivo aberto não pode ser apagado
      // Simula uma versão futura do programa com uma migração nova.
      MIGRACOES.push({ versao: 999, nome: 'teste', sql: 'CREATE TABLE nova (id TEXT);' })
      try {
        const db = abrirEMigrar(caminho)
        expect(versaoAtual(db)).toBe(999)
        const copias = readdirSync(join(pasta, 'backups'))
        expect(copias).toHaveLength(1)
        expect(copias[0]).toMatch(new RegExp(`antes-da-migracao-v${antiga}-`))
        const copia = abrirBanco(join(pasta, 'backups', copias[0]))
        expect(versaoAtual(copia)).toBe(antiga)
        expect(copia.prepare("SELECT valor FROM config WHERE chave='k'").get()).toEqual({ valor: 'v' })
        copia.close()
        db.close()
      } finally {
        MIGRACOES.pop()
      }
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })
  it('uma migração que falha não deixa nada pela metade', () => {
    const db = abrirBanco(':memory:')
    migrar(db)
    const antes = versaoAtual(db)
    MIGRACOES.push({ versao: 999, nome: 'quebrada', sql: 'CREATE TABLE ok_1 (id TEXT); CREATE TABLE ok_1 (id TEXT);' })
    try {
      expect(() => migrar(db)).toThrow(/Falha na migração 999/)
      expect(versaoAtual(db)).toBe(antes)
      expect(db.prepare("SELECT name FROM sqlite_master WHERE name='ok_1'").get()).toBeUndefined()
    } finally {
      MIGRACOES.pop()
    }
  })
})
