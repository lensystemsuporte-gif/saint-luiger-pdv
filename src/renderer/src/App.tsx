import { useCallback, useEffect, useState } from 'react'
import type { EstadoApp, SessaoInfo } from '../../shared/ipc'
import { Configuracao } from './telas/Configuracao'
import { Inicio } from './telas/Inicio'
import { Login } from './telas/Login'

/** A sessão fica só na memória da tela: fechou o programa, entra de novo. */
export function App() {
  const [estado, setEstado] = useState<EstadoApp | null>(null)
  const [sessao, setSessao] = useState<SessaoInfo | null>(null)
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(() => window.api.invoke('app:estado').then(setEstado), [])
  useEffect(() => { void carregar() }, [carregar])

  // Confere a sessão de minuto em minuto: expirou ou o funcionário foi desativado → volta ao login.
  useEffect(() => {
    if (!sessao) return
    const t = setInterval(async () => {
      const s = await window.api.invoke('sessao:atual', sessao.token)
      if (!s) { setSessao(null); setAviso('Sua sessão terminou. Entre novamente.') }
    }, 60_000)
    return () => clearInterval(t)
  }, [sessao])

  const sair = async () => {
    if (sessao) await window.api.invoke('sessao:sair', sessao.token)
    setSessao(null)
    setAviso('')
  }

  if (!estado) return <div className="flex h-full items-center justify-center text-suave">Carregando…</div>
  if (!estado.configurado) return <Configuracao aoConcluir={() => void carregar()} />
  if (!sessao) return <Login estado={estado} aviso={aviso} aoEntrar={(s) => { setAviso(''); setSessao(s) }} />
  return <Inicio sessao={sessao} estado={estado} aoSair={() => void sair()} />
}
