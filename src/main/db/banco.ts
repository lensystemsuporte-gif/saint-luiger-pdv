import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { MIGRACOES, migrar, versaoAtual } from './migracoes'

export type Banco = DatabaseSync

/**
 * Abre o banco com as proteções pensadas para queda de energia:
 * WAL + synchronous=FULL (cada venda confirmada já está no disco) e chaves estrangeiras ligadas.
 */
export function abrirBanco(caminho: string): Banco {
  if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true })
  const db = new DatabaseSync(caminho)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  return db
}

/** Executa tudo ou nada. Não aninhar. */
export function transacao<T>(db: Banco, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const r = fn()
    db.exec('COMMIT')
    return r
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/** Cópia consistente do banco inteiro (inclui o que ainda está no WAL). */
export function copiarBanco(db: Banco, destino: string): void {
  mkdirSync(dirname(destino), { recursive: true })
  if (existsSync(destino)) unlinkSync(destino)
  db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`)
}

/**
 * Abre e atualiza o banco. Se houver migração pendente num banco que já tem dados,
 * faz antes uma cópia de segurança em <pasta>/backups para poder voltar atrás.
 */
export function abrirEMigrar(caminho: string, agora: () => Date = () => new Date()): Banco {
  const db = abrirBanco(caminho)
  const pendente = versaoAtual(db) < MIGRACOES[MIGRACOES.length - 1].versao
  if (pendente && versaoAtual(db) > 0 && caminho !== ':memory:') {
    const carimbo = agora().toISOString().replace(/[:.]/g, '-')
    copiarBanco(db, join(dirname(caminho), 'backups', `antes-da-migracao-v${versaoAtual(db)}-${carimbo}.db`))
  }
  migrar(db, agora)
  return db
}
