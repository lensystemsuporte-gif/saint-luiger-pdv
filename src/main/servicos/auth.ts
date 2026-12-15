import { createHash, randomBytes } from 'node:crypto'
import type { Banco } from '../db/banco'
import { verificarPin } from '../../core/pin'
import type { LojaResumo, ResultadoLogin, SessaoInfo, UsuarioLogin } from '../../shared/ipc'
import { auditar, lerConfig, type Relogio, ErroNegocio } from './base'
import { permissoesDoUsuario } from './permissoes'

export const TENTATIVAS_ATE_BLOQUEAR = 5
export const BLOQUEIO_BASE_SEGUNDOS = 60
export const BLOQUEIO_MAX_SEGUNDOS = 15 * 60
/** Duração máxima da sessão e tempo parado até ela expirar. */
export const SESSAO_DURACAO_MS = 12 * 60 * 60 * 1000
export const SESSAO_OCIOSA_MS = 4 * 60 * 60 * 1000

const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex')

interface LinhaUsuario {
  id: string
  codigo: number
  nome: string
  perfil_id: string
  perfil_nome: string
  loja_id: string | null
  loja_nome: string | null
  cor: string
  pin_hash: string
  ativo: number
  falhas: number
  bloqueado_ate: string | null
}

const SQL_USUARIO = `
  SELECT u.id, u.codigo, u.nome, u.perfil_id, p.nome AS perfil_nome, u.loja_id, l.nome AS loja_nome,
         u.cor, u.pin_hash, u.ativo, u.falhas, u.bloqueado_ate
    FROM usuarios u
    JOIN perfis p ON p.id = u.perfil_id
    LEFT JOIN lojas l ON l.id = u.loja_id
   WHERE u.excluido_em IS NULL`

/** Quantos segundos faltam para acabar o bloqueio (0 se não está bloqueado). */
export const segundosDeBloqueio = (ate: string | null, agora: Date): number =>
  ate ? Math.max(0, Math.ceil((new Date(ate).getTime() - agora.getTime()) / 1000)) : 0

/** 1º bloqueio: 1 min. Cada nova série de 5 erros dobra o tempo, até 15 min. */
export const duracaoDoBloqueio = (falhas: number): number =>
  Math.min(BLOQUEIO_MAX_SEGUNDOS, BLOQUEIO_BASE_SEGUNDOS * 2 ** (Math.floor(falhas / TENTATIVAS_ATE_BLOQUEAR) - 1))

export function criarAuth(db: Banco, agora: Relogio = () => new Date()) {
  const lojaDoTerminal = (): string | null => lerConfig(db, 'terminal_loja_id')
  const terminal = (): string | null => lerConfig(db, 'terminal_id')

  /** Quem aparece na tela de entrada: equipe da loja deste computador + administração (sem loja). */
  function listarUsuariosLogin(): { usuarios: UsuarioLogin[]; lojas: LojaResumo[] } {
    const loja = lojaDoTerminal()
    const linhas = db
      .prepare(`${SQL_USUARIO} AND u.ativo = 1 AND (u.loja_id IS NULL OR u.loja_id = ? OR ? IS NULL) ORDER BY u.codigo`)
      .all(loja, loja) as unknown as LinhaUsuario[]
    const lojas = db
      .prepare('SELECT id, codigo, nome FROM lojas WHERE excluido_em IS NULL AND ativa = 1 ORDER BY codigo')
      .all() as unknown as LojaResumo[]
    return {
      usuarios: linhas.map((u) => ({
        id: u.id, codigo: u.codigo, nome: u.nome, perfilId: u.perfil_id, perfilNome: u.perfil_nome, lojaId: u.loja_id, cor: u.cor,
      })),
      lojas: lojas.filter((l) => !loja || l.id === loja),
    }
  }

  function montarSessao(token: string, u: LinhaUsuario, expiraEm: string): SessaoInfo {
    return {
      token,
      expiraEm,
      permissoes: permissoesDoUsuario(db, u.id),
      usuario: {
        id: u.id, codigo: u.codigo, nome: u.nome, perfilId: u.perfil_id, perfilNome: u.perfil_nome,
        lojaId: u.loja_id, lojaNome: u.loja_nome, cor: u.cor,
      },
    }
  }

  function entrar(usuarioId: string, pin: string): ResultadoLogin {
    const agoraD = agora()
    const u = db.prepare(`${SQL_USUARIO} AND u.id = ?`).get(usuarioId) as unknown as LinhaUsuario | undefined
    if (!u || !u.ativo) {
      auditar(db, agora, { acao: 'LOGIN_RECUSADO', detalhe: 'Usuário inexistente ou inativo' })
      return { ok: false, motivo: 'inativo' }
    }
    const restante = segundosDeBloqueio(u.bloqueado_ate, agoraD)
    if (restante > 0) {
      auditar(db, agora, { usuarioId: u.id, lojaId: u.loja_id, acao: 'LOGIN_BLOQUEADO', detalhe: `Tentativa durante bloqueio (${restante}s)` })
      return { ok: false, motivo: 'bloqueado', bloqueadoSegundos: restante }
    }

    if (!verificarPin(String(pin ?? ''), u.pin_hash)) {
      const falhas = u.falhas + 1
      const bloquear = falhas % TENTATIVAS_ATE_BLOQUEAR === 0
      const segundos = bloquear ? duracaoDoBloqueio(falhas) : 0
      const ate = bloquear ? new Date(agoraD.getTime() + segundos * 1000).toISOString() : null
      db.prepare('UPDATE usuarios SET falhas = ?, bloqueado_ate = ? WHERE id = ?').run(falhas, ate, u.id)
      auditar(db, agora, {
        usuarioId: u.id, lojaId: u.loja_id, acao: 'LOGIN_FALHA',
        detalhe: bloquear ? `PIN incorreto (${falhas}ª falha). Bloqueado por ${segundos}s` : `PIN incorreto (${falhas}ª falha)`,
      })
      return bloquear
        ? { ok: false, motivo: 'bloqueado', bloqueadoSegundos: segundos }
        : { ok: false, motivo: 'pin_incorreto', tentativasRestantes: TENTATIVAS_ATE_BLOQUEAR - (falhas % TENTATIVAS_ATE_BLOQUEAR) }
    }

    const token = randomBytes(32).toString('hex')
    const expiraEm = new Date(agoraD.getTime() + SESSAO_DURACAO_MS).toISOString()
    db.prepare('UPDATE usuarios SET falhas = 0, bloqueado_ate = NULL, ultimo_acesso = ? WHERE id = ?').run(agoraD.toISOString(), u.id)
    db.prepare(
      'INSERT INTO sessoes (id, usuario_id, terminal_id, criada_em, expira_em, ultimo_uso) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(sha256(token), u.id, terminal(), agoraD.toISOString(), expiraEm, agoraD.toISOString())
    auditar(db, agora, { usuarioId: u.id, lojaId: u.loja_id, acao: 'LOGIN_OK', detalhe: u.perfil_nome })
    return { ok: true, sessao: montarSessao(token, u, expiraEm) }
  }

  /** Confere o token. Devolve null se for inválido, expirado, encerrado ou o usuário foi desativado. */
  function sessaoAtual(token: string): SessaoInfo | null {
    if (typeof token !== 'string' || token.length < 32) return null
    const agoraD = agora()
    const s = db
      .prepare('SELECT id, usuario_id, expira_em, ultimo_uso, encerrada_em FROM sessoes WHERE id = ?')
      .get(sha256(token)) as { id: string; usuario_id: string; expira_em: string; ultimo_uso: string; encerrada_em: string | null } | undefined
    if (!s || s.encerrada_em) return null
    const vencida = new Date(s.expira_em) <= agoraD
    const ociosa = agoraD.getTime() - new Date(s.ultimo_uso).getTime() > SESSAO_OCIOSA_MS
    if (vencida || ociosa) {
      db.prepare('UPDATE sessoes SET encerrada_em = ? WHERE id = ?').run(agoraD.toISOString(), s.id)
      return null
    }
    const u = db.prepare(`${SQL_USUARIO} AND u.id = ?`).get(s.usuario_id) as unknown as LinhaUsuario | undefined
    if (!u || !u.ativo) return null
    db.prepare('UPDATE sessoes SET ultimo_uso = ? WHERE id = ?').run(agoraD.toISOString(), s.id)
    return montarSessao(token, u, s.expira_em)
  }

  function sair(token: string): void {
    const sessao = sessaoAtual(token)
    db.prepare('UPDATE sessoes SET encerrada_em = ? WHERE id = ? AND encerrada_em IS NULL').run(agora().toISOString(), sha256(String(token)))
    if (sessao) auditar(db, agora, { usuarioId: sessao.usuario.id, lojaId: sessao.usuario.lojaId, acao: 'LOGOUT' })
  }

  /** Para as telas que exigem permissão: lança erro se a sessão for inválida ou não tiver a permissão. */
  function exigirPermissao(token: string, permissao: string): SessaoInfo {
    const s = sessaoAtual(token)
    if (!s) throw new ErroNegocio('Sessão expirada. Entre novamente.')
    if (!s.permissoes.includes(permissao)) throw new ErroNegocio('Sem permissão para esta operação.')
    return s
  }

  return { listarUsuariosLogin, entrar, sessaoAtual, sair, exigirPermissao }
}

export type Auth = ReturnType<typeof criarAuth>
