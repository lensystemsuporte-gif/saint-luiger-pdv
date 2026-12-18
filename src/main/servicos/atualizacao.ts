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
export function criarAtualizacao(atualizador: AtualizadorLike | null, setIntervalFn: typeof setInterval = setInterval, registrar: (linha: string) => void = () => undefined, atrasoInicialMs = 0): Atualizacao {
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
  atualizador.on('error', (e: unknown) => {
    const mensagem = String((e as { message?: string })?.message ?? e).split('\n')[0].slice(0, 160)
    registrar(`erro: ${mensagem}`)
    if (estado.situacao !== 'pronta') estado = { situacao: 'erro', mensagem }
  })
  for (const ev of ['checking-for-update', 'update-available', 'update-not-available', 'update-downloaded']) {
    atualizador.on(ev, (info: { version?: string }) => registrar(`${ev}${info?.version ? ' ' + info.version : ''}`))
  }

  const verificar = (): void => {
    if (estado.situacao === 'baixando' || estado.situacao === 'pronta') return
    atualizador.checkForUpdates().catch((e: unknown) => {
      const mensagem = String((e as { message?: string })?.message ?? e).split('\n')[0].slice(0, 160)
      registrar(`erro: ${mensagem}`)
      if (estado.situacao !== 'pronta') estado = { situacao: 'erro', mensagem }
    })
  }
  // Na abertura, espera um pouco: o caixa precisa ficar livre para entrar; o download do instalador pesa no computador.
  if (atrasoInicialMs > 0) setTimeout(verificar, atrasoInicialMs).unref?.()
  else verificar()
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
