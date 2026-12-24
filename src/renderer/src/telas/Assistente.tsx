import { Fragment, useEffect, useRef, useState } from 'react'
import type { AcaoIA, MensagemIA, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'

type Acao = AcaoIA & { estado?: 'fazendo' | 'feito' | 'descartado'; erro?: string }
type Msg = MensagemIA & { acoes?: Acao[] }

const SUGESTOES = ['Quanto vendemos hoje?', 'Quais os sabores que mais venderam esta semana?', 'O que está com estoque baixo?', 'Tem validade vencendo?', 'Qual o preço do açaí 2L?', 'Me dá uma ideia de promoção para hoje']

const Brilho = ({ c = 'h-5 w-5' }: { c?: string }) => (
  <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" aria-hidden><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
)

/** Texto da IA com **negrito** e listas com "-", sem HTML (o React já protege). */
function TextoIA({ t }: { t: string }) {
  return <>{t.split('\n').map((linha, i) => {
    const item = /^\s*[-•]\s+/.test(linha)
    const partes = linha.replace(/^\s*[-•]\s+/, '').split(/\*\*(.+?)\*\*/g)
    const conteudo = partes.map((p, k) => (k % 2 ? <b key={k}>{p}</b> : <Fragment key={k}>{p}</Fragment>))
    return item ? <div key={i} className="pl-1">• {conteudo}</div> : linha ? <p key={i}>{conteudo}</p> : <div key={i} className="h-2" />
  })}</>
}

/** Assistente de IA: perguntas sobre a sorveteria. Mudanças só com "Confirmar". */
export function Assistente({ sessao }: { sessao: SessaoInfo }) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [msgs, ocupado])

  const perguntar = async (q: string) => {
    const t = q.trim().slice(0, 1500)
    if (!t || ocupado) return
    const nova: Msg[] = [...msgs, { role: 'user', content: t }]
    setMsgs(nova); setTexto(''); setErro(''); setOcupado(true)
    try {
      const r = await window.api.invoke('ia:perguntar', sessao.token, nova.map((m) => ({ role: m.role, content: m.content })))
      if (!r.ok) { setErro(r.mensagem); setMsgs(msgs); setTexto(t) } else setMsgs([...nova, { role: 'assistant', content: r.resposta, acoes: r.acoes }])
    } catch (e) { setErro(mensagemDe(e)); setMsgs(msgs); setTexto(t) }
    setOcupado(false)
  }

  const mudar = (i: number, id: string, d: Partial<Acao>) => setMsgs((ms) => ms.map((m, k) => (k === i ? { ...m, acoes: m.acoes?.map((a) => (a.id === id ? { ...a, ...d } : a)) } : m)))
  const confirmar = async (i: number, a: Acao) => {
    mudar(i, a.id, { estado: 'fazendo', erro: '' })
    try {
      const r = await window.api.invoke('ia:executar', sessao.token, a.id)
      mudar(i, a.id, r.ok ? { estado: 'feito' } : { estado: undefined, erro: Object.values(r.erros)[0] ?? 'Não deu certo.' })
    } catch (e) { mudar(i, a.id, { estado: undefined, erro: mensagemDe(e) }) }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-[900px] flex-col gap-3 px-8 pb-6 pt-6">
      <div className="flex items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">Assistente IA</h1><p className="mt-1 text-suave">Pergunte sobre vendas, sabores, estoque, validade e ideias para a loja. Para mudar algo, ela mostra antes e você confirma.</p></div>
        {msgs.length > 0 && <button type="button" onClick={() => { setMsgs([]); setErro('') }} className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-marinho hover:bg-fundo">Nova conversa</button>}
      </div>
      <section className="cartao flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-5" aria-label="Conversa com a IA">
        {msgs.length === 0 && (
          <div className="m-auto max-w-[560px] py-6 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-marinho text-white shadow-lg"><Brilho c="h-7 w-7" /></div>
            <h2 className="mt-4 text-xl font-bold">Pergunte qualquer coisa da sorveteria</h2>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGESTOES.map((s) => <button key={s} type="button" onClick={() => void perguntar(s)} className="rounded-full bg-white px-4 py-2 text-sm font-medium text-marinho ring-1 ring-linha hover:bg-fundo">{s}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[78%] rounded-2xl px-4 py-3 leading-relaxed ${m.role === 'user' ? 'whitespace-pre-wrap bg-marinho text-white' : 'bg-fundo ring-1 ring-linha'}`}>
              {m.role === 'user' ? m.content : <TextoIA t={m.content} />}
              {m.acoes?.map((a) => (
                <div key={a.id} className="mt-3 rounded-xl bg-white p-3 ring-1 ring-linha">
                  <div className="flex gap-2 font-semibold"><span className="mt-0.5 text-marinho"><Brilho c="h-4 w-4" /></span><span>{a.resumo}</span></div>
                  {a.detalhe ? <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-white/70 p-2 font-sans text-sm text-suave">{a.detalhe}</pre> : null}
                  {a.aviso ? <p className="mt-2 text-sm text-suave">{a.aviso}</p>
                    : a.estado === 'feito' ? <p className="mt-2 text-sm font-semibold text-ok">✓ Feito</p>
                    : a.estado === 'descartado' ? <p className="mt-2 text-sm text-suave">Descartado</p>
                    : <>
                      {a.erro && <p role="alert" className="mt-2 text-sm font-medium text-vermelho">{a.erro}</p>}
                      <div className="mt-3 flex justify-end gap-2">
                        <button type="button" disabled={a.estado === 'fazendo'} onClick={() => mudar(i, a.id, { estado: 'descartado' })} className="rounded-lg px-4 py-2 text-sm font-semibold ring-1 ring-linha hover:bg-fundo">Descartar</button>
                        <button type="button" disabled={a.estado === 'fazendo'} onClick={() => void confirmar(i, a)} className="rounded-lg bg-vermelho px-5 py-2 text-sm font-semibold text-white hover:opacity-90">{a.estado === 'fazendo' ? 'Salvando…' : 'Confirmar'}</button>
                      </div>
                    </>}
                </div>
              ))}
            </div>
          </div>
        ))}
        {ocupado && <div className="flex justify-start"><div className="flex gap-1.5 rounded-2xl bg-fundo px-4 py-4 ring-1 ring-linha" aria-label="A IA está pensando">{[0, 1, 2].map((k) => <span key={k} className="h-2 w-2 animate-bounce rounded-full bg-suave" style={{ animationDelay: `${k * 0.15}s` }} />)}</div></div>}
        <div ref={fim} />
      </section>
      {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
      <div className="flex gap-2">
        <input className="entrada h-12 flex-1" aria-label="Pergunta para a IA" value={texto} maxLength={1500} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void perguntar(texto)} placeholder="Escreva sua pergunta e aperte Enter" />
        <button type="button" disabled={ocupado} onClick={() => void perguntar(texto)} className="h-12 rounded-lg bg-marinho px-6 font-semibold text-white hover:bg-marinho-esc disabled:opacity-50">Perguntar</button>
      </div>
    </div>
  )
}
