import { useCallback, useEffect, useState } from 'react'
import type { EstadoNuvem, ProblemaEnvio, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const entrada = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 text-base outline-none focus:border-marinho'

function Passo({ n, titulo, feito, children }: { n: number; titulo: string; feito?: boolean; children: React.ReactNode }) {
  return (
    <section className="cartao p-5">
      <h2 className="mb-2 flex items-center gap-2 text-[15px] font-bold">
        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs text-white ${feito ? 'bg-ok' : 'bg-marinho'}`}>{feito ? '✓' : n}</span>{titulo}
      </h2>
      <div className="space-y-3 text-sm text-suave">{children}</div>
    </section>
  )
}

export function Nuvem({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const [e, setE] = useState<EstadoNuvem | null>(null)
  const [email, setEmail] = useState('caixa-loja01@saintluiger.app')
  const [senha, setSenha] = useState('')
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [problemas, setProblemas] = useState<ProblemaEnvio[]>([])
  const [copiado, setCopiado] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    try { const x = await window.api.invoke('nuvem:estado', token); setE(x); if (x.email) setEmail(x.email); setProblemas(x.comProblema > 0 ? await window.api.invoke('nuvem:problemas', token) : []) } catch (er) { setErro(mensagemDe(er)) }
  }, [token])
  useEffect(() => { void carregar() }, [carregar])

  const copiar = async () => {
    setErro(''); setCopiado(false)
    try {
      const sql = await window.api.invoke('nuvem:sql', token, email)
      await navigator.clipboard.writeText(sql)
      setCopiado(true)
    } catch (er) { setErro(mensagemDe(er)) }
  }
  const conectar = async () => {
    setErro(''); setAviso(''); setOcupado(true)
    try {
      const r = await window.api.invoke('nuvem:conectar', token, email, senha)
      if (r.ok) { setSenha(''); setAviso('Conectado à nuvem.') } else setErro(r.mensagem)
      await carregar()
    } catch (er) { setErro(mensagemDe(er)) } finally { setOcupado(false) }
  }
  const enviarAgora = async () => {
    setErro(''); setAviso(''); setOcupado(true)
    try {
      const r = await window.api.invoke('nuvem:enviar-agora', token)
      if (r.erro) setErro(r.erro); else setAviso(r.enviados ? `${r.enviados} registro(s) enviado(s).` : 'Tudo já está na nuvem.')
      await carregar()
    } catch (er) { setErro(mensagemDe(er)) } finally { setOcupado(false) }
  }
  const tentarDeNovo = async () => { await window.api.invoke('nuvem:tentar-de-novo', token); await enviarAgora() }
  useEffect(() => { const t = setInterval(() => void carregar(), 15_000); return () => clearInterval(t) }, [carregar])
  const desconectar = async () => { await window.api.invoke('nuvem:desconectar', token); setAviso('Desconectado.'); await carregar() }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[900px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Nuvem</h1>
        {e && <span className={`selo ${e.conectado ? 'selo-ok' : 'selo-aviso'}`}>{e.conectado ? 'Conectado' : 'Não conectado'}</span>}
      </div>
      <p className="text-sm text-suave">A nuvem junta as lojas e deixa o dono ver tudo de longe. O caixa continua vendendo mesmo sem internet.</p>
      {aviso && <p role="status" className="rounded-lg bg-ok-cl px-4 py-2 text-sm font-medium text-ok">{aviso}</p>}
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      {e && !e.cofreDisponivel && <p role="alert" className="rounded-lg bg-aviso-cl px-4 py-2 text-sm font-medium text-aviso">Este Windows não permite guardar a senha com segurança, então não dá para conectar neste computador.</p>}

      {e?.conectado ? (
        <section className="cartao space-y-2 p-5 text-sm">
          <p>Este computador está ligado à conta <b>{e.email}</b>{e.conectadaEm && <> desde {new Date(e.conectadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</>}.</p>
          <p className="text-suave">Aguardando envio: <b>{e.pendentes}</b> registro(s). O envio é automático, a cada 20 segundos, quando há internet.</p>
          <p className="text-suave">Último envio: <b>{e.ultimoEnvioEm ? new Date(e.ultimoEnvioEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'ainda não enviou'}</b></p>
          {e.comProblema > 0 && <p role="alert" className="rounded-lg bg-aviso-cl px-3 py-2 font-medium text-aviso">{e.comProblema} registro(s) a nuvem recusou. Fale com o suporte; depois de corrigir, use "Tentar de novo".</p>}
          {problemas.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-auto rounded-lg border border-linha p-2 text-xs">
              {problemas.slice(0, 8).map((p) => <li key={p.entidade + p.entidadeId}><b>{p.entidade}</b>: {p.erro || 'recusado'}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} onClick={() => void enviarAgora()} className="h-10 rounded-lg bg-marinho px-4 font-semibold text-white disabled:opacity-50">{ocupado ? 'Enviando…' : 'Enviar agora'}</button>
            {e.comProblema > 0 && <button type="button" disabled={ocupado} onClick={() => void tentarDeNovo()} className="h-10 rounded-lg border border-linha px-4 font-semibold">Tentar de novo</button>}
            <button type="button" onClick={() => void desconectar()} className="h-10 rounded-lg border border-linha px-4 font-semibold">Desconectar</button>
          </div>
        </section>
      ) : (
        <>
          <Passo n={1} titulo="Criar a conta deste computador no Supabase">
            <p>No painel do Supabase: <b>Authentication → Users → Add user → Create new user</b>. Marque <b>Auto Confirm User</b>.</p>
            <label className="block"><span className="mb-1 block font-semibold text-tinta">E-mail da conta</span>
              <input className={entrada} value={email} onChange={(x) => { setEmail(x.target.value); setCopiado(false) }} aria-label="E-mail da conta" /></label>
            <p>Crie uma senha forte e guarde-a num gerenciador de senhas. Ela fica só neste computador, cifrada pelo Windows.</p>
          </Passo>
          <Passo n={2} titulo="Ligar a conta a esta loja" feito={copiado}>
            <p>Clique em copiar, abra <b>SQL Editor → New query</b> no Supabase, cole e clique em <b>Run</b>. O texto leva a empresa, a loja, este computador e a equipe (só o código criptografado dos PINs).</p>
            <button type="button" onClick={() => void copiar()} className="h-10 rounded-lg bg-marinho px-4 font-semibold text-white">Copiar texto de registro</button>
            {copiado && <p role="status" className="font-medium text-ok">Copiado. Agora cole no SQL Editor do Supabase.</p>}
          </Passo>
          <Passo n={3} titulo="Conectar">
            <label className="block"><span className="mb-1 block font-semibold text-tinta">Senha da conta</span>
              <input className={entrada} type="password" value={senha} onChange={(x) => setSenha(x.target.value)} aria-label="Senha da conta" autoComplete="off" /></label>
            <button type="button" disabled={ocupado || !e?.cofreDisponivel} onClick={() => void conectar()} className="h-10 rounded-lg bg-vermelho px-4 font-semibold text-white disabled:opacity-50">{ocupado ? 'Conectando…' : 'Conectar'}</button>
          </Passo>
        </>
      )}
    </div>
  )
}
