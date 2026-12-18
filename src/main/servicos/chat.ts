import type { Banco } from '../db/banco'
import type { ChatMensagem } from '../../shared/ipc'
import type { Auth } from './auth'
import { ErroNegocio, lerConfig, novoId, type Relogio } from './base'

/** Chat entre as lojas: mensagens de texto curtas, sincronizadas pela nuvem. */
export function criarChat(db: Banco, auth: Auth, agora: Relogio) {
  const loja = (): string => lerConfig(db, 'terminal_loja_id') ?? ''

  function listar(token: string): ChatMensagem[] {
    auth.exigirPermissao(token, 'chat.usar')
    const minha = loja()
    const linhas = db.prepare('SELECT id, loja_id, loja_nome, autor_nome, texto, criado_em FROM chat_mensagens ORDER BY criado_em DESC, id DESC LIMIT 200').all() as
      { id: string; loja_id: string; loja_nome: string; autor_nome: string; texto: string; criado_em: string }[]
    return linhas.reverse().map((r) => ({ id: r.id, lojaId: r.loja_id, lojaNome: r.loja_nome, autorNome: r.autor_nome, texto: r.texto, criadoEm: r.criado_em, minha: r.loja_id === minha }))
  }

  function enviar(token: string, texto: string): void {
    const s = auth.exigirPermissao(token, 'chat.usar')
    const t = (texto ?? '').trim()
    if (!t) throw new ErroNegocio('Escreva a mensagem.')
    if (t.length > 500) throw new ErroNegocio('Mensagem muito longa (máximo 500 letras).')
    const lojaNome = (db.prepare('SELECT nome FROM lojas WHERE id = ?').get(loja()) as { nome: string } | undefined)?.nome ?? 'Loja'
    db.prepare('INSERT INTO chat_mensagens (id, loja_id, loja_nome, usuario_id, autor_nome, texto, criado_em) VALUES (?,?,?,?,?,?,?)')
      .run(novoId(), loja(), lojaNome, s.usuario.id, s.usuario.nome, t, agora().toISOString())
  }

  return { listar, enviar }
}
