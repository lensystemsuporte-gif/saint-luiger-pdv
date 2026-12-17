import type { Banco } from '../db/banco'
import { PERFIS_PADRAO, TODAS_PERMISSOES } from '../../shared/permissoes'
import type { Relogio } from './base'

/** Cria os quatro perfis de acesso (só se ainda não existirem). */
export function criarPerfisPadrao(db: Banco, agora: Relogio): void {
  const t = agora().toISOString()
  for (const p of PERFIS_PADRAO) {
    db.prepare(
      `INSERT OR IGNORE INTO perfis (id, nome, sistema, criado_em, atualizado_em, versao) VALUES (?, ?, ?, ?, ?, 1)`,
    ).run(p.id, p.nome, p.sistema ? 1 : 0, t, t)
    for (const perm of p.permissoes) {
      db.prepare('INSERT OR IGNORE INTO perfil_permissoes (perfil_id, permissao) VALUES (?, ?)').run(p.id, perm)
    }
  }
}

/**
 * O Administrador sempre tem TODAS as permissões, inclusive as criadas em versões futuras.
 * Chamado toda vez que o programa abre.
 */
export function garantirPermissoesDoAdmin(db: Banco): void {
  // Na primeira abertura o perfil ainda não existe (ele nasce na configuração inicial).
  if (!db.prepare("SELECT 1 AS x FROM perfis WHERE id = 'admin'").get()) return
  for (const perm of TODAS_PERMISSOES) {
    db.prepare("INSERT OR IGNORE INTO perfil_permissoes (perfil_id, permissao) VALUES ('admin', ?)").run(perm)
  }
}

/** Permissões do perfil, mais as liberadas e menos as retiradas individualmente. */
export function permissoesDoUsuario(db: Banco, usuarioId: string): string[] {
  const u = db.prepare('SELECT perfil_id FROM usuarios WHERE id = ?').get(usuarioId) as { perfil_id: string } | undefined
  if (!u) return []
  const efetivas = new Set(
    (db.prepare('SELECT permissao FROM perfil_permissoes WHERE perfil_id = ?').all(u.perfil_id) as { permissao: string }[]).map(
      (r) => r.permissao,
    ),
  )
  const extras = db
    .prepare('SELECT permissao, concedida FROM usuario_permissoes WHERE usuario_id = ?')
    .all(usuarioId) as { permissao: string; concedida: number }[]
  for (const e of extras) {
    if (e.concedida) efetivas.add(e.permissao)
    else efetivas.delete(e.permissao)
  }
  return [...efetivas].sort()
}
