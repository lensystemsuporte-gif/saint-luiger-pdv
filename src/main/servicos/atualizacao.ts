import type { EstadoAtualizacao } from '../../shared/ipc'

/** O que usamos do electron-updater (assim dá para testar sem rede e sem Electron). */
export interface AtualizadorLike {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  allowPrerelease: boolean
  on(evento: string, fn: (...args: any[]) => void): unknown
  checkForUpdates(): Promise<unknown>
  quitAndInstall(silencioso?: boolean, reabrir?: boolean): void
}

export interface Atualizacao {
  estado(): EstadoAtualizacao
  /** Fecha o programa, instala a versão baixada e abre de novo. Só faz algo se já estiver baixada. */
  instalar(): boolean
  /** Procura de novo (a cada 4 h e quando o usuário pedir). */
  verificar(): void
}

const QUATRO_HORAS = 4 * 60 * 60 * 1000

/**
 * Atualização automática pelos Releases do GitHub.
 * Regras de segurança do caixa:
 *  - baixa em segundo plano, mas NUNCA reinicia sozinho no meio de uma venda;
 *  - a versão baixada é instalada quando o programa for fechado ou quando alguém tocar em "Reiniciar e atualizar";
 *  - se a internet cair ou o GitHub falhar, o programa segue funcionando na versão atual.
 */
export function criarAtualizacao(atualizador: AtualizadorLike | null, setIntervalFn: typeof setInterval = setInterval): Atualizacao {
  let estado: EstadoAtualizacao = { situacao: 'inativa' }
  if (!atualizador) return { estado: () => estado, instalar: () => false, verificar: () => undefined }

  atualizador.autoDownload = true
  atualizador.autoInstallOnAppQuit = true
  atualizador.allowPrerelease = false

  atualizador.on('checking-for-update', () => (estado = { situacao: 'procurando' }))
  atualizador.on('update-not-available', () => (estado = { situacao: 'atualizada' }))
  atualizador.on('update-available', (info: { version?: string }) => (estado = { situacao: 'baixando', versaoNova: info?.version, percentual: 0 }))
  atualizador.on('download-progress', (p: { percent?: number }) => {
    if (estado.situacao === 'baixando') estado = { ...estado, percentual: Math.round(p?.percent ?? 0) }
  })
  atualizador.on('update-downloaded', (info: { version?: string }) => (estado = { situacao: 'pronta', versaoNova: info?.version }))
  // Falha de rede não é problema do caixa: guarda a mensagem curta e segue.
  atualizador.on('error', () => {
    if (estado.situacao !== 'pronta') estado = { situacao: 'erro' }
  })

  const verificar = (): void => {
    if (estado.situacao === 'baixando' || estado.situacao === 'pronta') return
    atualizador.checkForUpdates().catch(() => {
      if (estado.situacao !== 'pronta') estado = { situacao: 'erro' }
    })
  }
  verificar()
  setIntervalFn(verificar, QUATRO_HORAS).unref?.()

  return {
    estado: () => estado,
    verificar,
    instalar: () => {
      if (estado.situacao !== 'pronta') return false
      atualizador.quitAndInstall(false, true)
      return true
    },
  }
}
