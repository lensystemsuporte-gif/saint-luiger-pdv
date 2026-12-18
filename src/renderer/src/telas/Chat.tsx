import { useEffect, useRef, useState } from 'react'
import type { ChatMensagem, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const hora = (iso: string): string => {
  const d = new Date(iso)
  const hoje = new Date()
  const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return d.toDateString() === hoje.toDateString() ? hh : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${hh}`
}

/** Chat entre lojas: conversa de todas as lojas num só lugar. Atualiza sozinho. */
export function Chat({ sessao }: { sessao: SessaoInfo }) {
  const [msgs, setMsgs] = useState<ChatMensagem[]>([])
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  const carregar = () => void window.api.invoke('chat:listar', sessao.token).then(setMsgs).catch((e) => setErro(mensagemDe(e)))
  useEffect(() => { carregar(); const t = setInterval(carregar, 5000); return () => clearInterval(t) }, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [msgs.length])

  const enviar = async () => {
    const t = texto.trim()
    if (!t) return
    try { await window.api.invoke('chat:enviar', sessao.token, t); setTexto(''); setErro(''); carregar() } catch (e) { setErro(mensagemDe(e)) }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-[900px] flex-col gap-3 px-8 pb-6 pt-6">
      <div><h1 className="text-2xl font-bold tracking-tight">Chat entre lojas</h1><p className="mt-1 text-suave">Todas as lojas conversam aqui. As mensagens chegam em poucos segundos quando há internet.</p></div>
      <section className="cartao flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-4" aria-label="Mensagens">
        {msgs.length === 0 && <p className="py-10 text-center text-suave">Nenhuma mensagem ainda. Escreva a primeira.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.minha ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${m.minha ? 'bg-marinho text-white' : 'bg-fundo ring-1 ring-linha'}`}>
              <p className={`text-xs font-semibold ${m.minha ? 'text-white/70' : 'text-suave'}`}>{m.lojaNome} · {m.autorNome} · {hora(m.criadoEm)}</p>
              <p className="whitespace-pre-wrap break-words">{m.texto}</p>
            </div>
          </div>
        ))}
        <div ref={fim} />
      </section>
      {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
      <div className="flex gap-2">
        <input className="entrada h-12 flex-1" aria-label="Mensagem" value={texto} maxLength={500} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void enviar()} placeholder="Escreva e aperte Enter" />
        <button type="button" onClick={() => void enviar()} className="h-12 rounded-lg bg-marinho px-6 font-semibold text-white hover:bg-marinho-esc">Enviar</button>
      </div>
    </div>
  )
}
