import { randomUUID } from 'node:crypto'
import type { Banco } from '../db/banco'

/** Erro que a pessoa pode ler na tela (ex.: "Abra o caixa antes de vender"). Qualquer outro erro vira mensagem genérica. */
export class ErroNegocio extends Error {}

export type Relogio = () => Date

export const novoId = (): string => randomUUID()

export function lerConfig(db: Banco, chave: string): string | null {
  const r = db.prepare('SELECT valor FROM config WHERE chave = ?').get(chave) as { valor: string } | undefined
  return r?.valor ?? null
}

export function gravarConfig(db: Banco, chave: string, valor: string, agora: Relogio): void {
  db.prepare(
    `INSERT INTO config (chave, valor, atualizado_em) VALUES (?, ?, ?)
     ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, atualizado_em = excluded.atualizado_em`,
  ).run(chave, valor, agora().toISOString())
}

export interface EventoAuditoria {
  usuarioId?: string | null
  lojaId?: string | null
  terminalId?: string | null
  acao: string
  detalhe?: string
  autorizadoPor?: string | null
}

export function auditar(db: Banco, agora: Relogio, e: EventoAuditoria): void {
  db.prepare(
    `INSERT INTO auditoria (id, data, usuario_id, loja_id, terminal_id, acao, detalhe, autorizado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    novoId(),
    agora().toISOString(),
    e.usuarioId ?? null,
    e.lojaId ?? null,
    e.terminalId ?? lerConfig(db, 'terminal_id'),
    e.acao,
    e.detalhe ?? '',
    e.autorizadoPor ?? null,
  )
}
