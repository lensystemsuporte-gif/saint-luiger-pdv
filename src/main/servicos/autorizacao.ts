import type { Banco } from '../db/banco'
import { verificarPin } from '../../core/pin'
import type { SessaoInfo } from '../../shared/ipc'
import { auditar, ErroNegocio, gravarConfig, lerConfig, type Relogio } from './base'
import { permissoesDoUsuario } from './permissoes'

const FALHAS_ATE_BLOQUEAR = 5
const BLOQUEIO_SEGUNDOS = 60

/**
 * Autorização de gerente no balcão (desconto, cancelamento, sangria...).
 *  - Quem já tem a permissão não precisa de PIN.
 *  - Os demais precisam do PIN de alguém da loja (ou da administração) que tenha a permissão.
 *  - 5 PINs errados seguidos bloqueiam novas tentativas por 1 minuto; o PIN nunca é gravado nem aparece na auditoria.
 */
export function criarAutorizacao(db: Banco, agora: Relogio) {
  function necessaria(sessao: SessaoInfo, permissao: string): boolean {
    return !sessao.permissoes.includes(permissao)
  }

  /** Devolve o id de quem autorizou. Deve ser chamada FORA de transação, para que as falhas fiquem gravadas. */
  function autorizar(sessao: SessaoInfo, permissao: string, pin: string | undefined, acao: string): string {
    const lojaId = lerConfig(db, 'terminal_loja_id')
    if (!necessaria(sessao, permissao)) return sessao.usuario.id
    if (typeof pin !== 'string' || pin === '') throw new ErroNegocio('Esta ação precisa da autorização de um gerente.')

    const ate = lerConfig(db, 'aut_bloqueada_ate')
    if (ate && new Date(ate).getTime() > agora().getTime()) {
      const falta = Math.ceil((new Date(ate).getTime() - agora().getTime()) / 1000)
      throw new ErroNegocio(`Autorização bloqueada por excesso de tentativas. Tente em ${falta} s.`)
    }

    const candidatos = db
      .prepare(`SELECT id, pin_hash FROM usuarios WHERE ativo = 1 AND excluido_em IS NULL AND (loja_id IS NULL OR loja_id = ?)`)
      .all(lojaId) as { id: string; pin_hash: string }[]
    const autorizador = candidatos.find((u) => permissoesDoUsuario(db, u.id).includes(permissao) && verificarPin(pin, u.pin_hash))

    if (autorizador) {
      gravarConfig(db, 'aut_falhas', '0', agora)
      auditar(db, agora, { usuarioId: sessao.usuario.id, lojaId, acao: 'AUTORIZACAO_OK', detalhe: `${acao} (${permissao})`, autorizadoPor: autorizador.id })
      return autorizador.id
    }

    const falhas = Number(lerConfig(db, 'aut_falhas') ?? '0') + 1
    if (falhas >= FALHAS_ATE_BLOQUEAR) {
      gravarConfig(db, 'aut_falhas', '0', agora)
      gravarConfig(db, 'aut_bloqueada_ate', new Date(agora().getTime() + BLOQUEIO_SEGUNDOS * 1000).toISOString(), agora)
    } else gravarConfig(db, 'aut_falhas', String(falhas), agora)
    auditar(db, agora, { usuarioId: sessao.usuario.id, lojaId, acao: 'AUTORIZACAO_RECUSADA', detalhe: `${acao} (${permissao})` })
    throw new ErroNegocio('PIN do gerente incorreto.')
  }

  return { necessaria, autorizar }
}
