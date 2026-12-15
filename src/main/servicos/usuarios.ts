import type { Banco } from '../db/banco'
import { hashPin, validarPin } from '../../core/pin'
import { auditar, novoId, type Relogio } from './base'

const CORES = ['#C8202F', '#1FA2D6', '#17845A', '#7C4DBA', '#E0A800', '#0F6E95', '#1E2A6E']

export interface NovoUsuario {
  nome: string
  perfilId: string
  /** null = administração (vê todas as lojas). */
  lojaId: string | null
  pin: string
}

export type ResultadoNovoUsuario = { ok: true; id: string; codigo: number } | { ok: false; erro: string }

export function criarUsuario(db: Banco, agora: Relogio, d: NovoUsuario, porUsuarioId?: string): ResultadoNovoUsuario {
  if (d.nome.trim().length < 2) return { ok: false, erro: 'Informe o nome do funcionário.' }
  if (!db.prepare('SELECT 1 AS x FROM perfis WHERE id = ?').get(d.perfilId)) return { ok: false, erro: 'Perfil de acesso inexistente.' }
  if (d.lojaId && !db.prepare('SELECT 1 AS x FROM lojas WHERE id = ? AND excluido_em IS NULL').get(d.lojaId)) {
    return { ok: false, erro: 'Loja inexistente.' }
  }
  const erroPin = validarPin(d.pin, d.perfilId)
  if (erroPin) return { ok: false, erro: erroPin }

  const prox = (db.prepare('SELECT COALESCE(MAX(codigo), 0) + 1 AS c FROM usuarios').get() as { c: number }).c
  const id = novoId()
  const t = agora().toISOString()
  db.prepare(
    `INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, cor, criado_em, atualizado_em, versao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
  ).run(id, prox, d.nome.trim(), d.perfilId, d.lojaId, hashPin(d.pin), CORES[prox % CORES.length], t, t)
  auditar(db, agora, { usuarioId: porUsuarioId ?? null, lojaId: d.lojaId, acao: 'USUARIO_CRIADO', detalhe: `${d.nome.trim()} (${d.perfilId})` })
  return { ok: true, id, codigo: prox }
}

export function desativarUsuario(db: Banco, agora: Relogio, usuarioId: string, porUsuarioId?: string): void {
  const t = agora().toISOString()
  db.prepare('UPDATE usuarios SET ativo = 0, atualizado_em = ?, versao = versao + 1 WHERE id = ?').run(t, usuarioId)
  // Derruba as sessões abertas na hora.
  db.prepare('UPDATE sessoes SET encerrada_em = ? WHERE usuario_id = ? AND encerrada_em IS NULL').run(t, usuarioId)
  auditar(db, agora, { usuarioId: porUsuarioId ?? null, acao: 'USUARIO_DESATIVADO', detalhe: usuarioId })
}
