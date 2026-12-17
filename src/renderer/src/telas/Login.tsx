import { BotaoTema } from '../componentes/BotaoTema'
import lencode from '../assets/lencode.png'
import { FundoSorvetes } from '../componentes/FundoSorvetes'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EstadoApp, LojaResumo, SessaoInfo, UsuarioLogin } from '../../../shared/ipc'
import { Avatar } from '../componentes/Avatar'
import { Logo } from '../componentes/Logo'
import { TecladoPin } from '../componentes/TecladoPin'

const PIN_MAX = 8

interface Props {
  estado: EstadoApp
  aviso?: string
  aoEntrar: (s: SessaoInfo) => void
}

export function Login({ estado, aviso, aoEntrar }: Props) {
  const [usuarios, setUsuarios] = useState<UsuarioLogin[]>([])
  const [lojas, setLojas] = useState<LojaResumo[]>([])
  const [aba, setAba] = useState<'loja' | 'admin'>('loja')
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [erro, setErro] = useState('')
  const [bloqueio, setBloqueio] = useState(0)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    window.api.invoke('login:usuarios').then((r) => {
      setUsuarios(r.usuarios)
      setLojas(r.lojas)
      setAba(r.usuarios.some((u) => u.lojaId) ? 'loja' : 'admin')
    })
  }, [])

  const visiveis = useMemo(
    () => usuarios.filter((u) => (aba === 'admin' ? u.lojaId === null : u.lojaId !== null)),
    [usuarios, aba],
  )
  useEffect(() => {
    if (!visiveis.some((u) => u.id === selecionado)) setSelecionado(visiveis[0]?.id ?? null)
  }, [visiveis, selecionado])

  // Contagem regressiva do bloqueio.
  useEffect(() => {
    if (bloqueio <= 0) return
    const t = setTimeout(() => setBloqueio((b) => b - 1), 1000)
    return () => clearTimeout(t)
  }, [bloqueio])

  const confirmar = useCallback(async () => {
    if (!selecionado || enviando || bloqueio > 0) return
    if (pin.length < 4) return setErro('Digite seu PIN.')
    setEnviando(true)
    try {
      const r = await window.api.invoke('login:entrar', selecionado, pin)
      if (r.ok) return aoEntrar(r.sessao)
      setPin('')
      if (r.motivo === 'bloqueado') {
        setBloqueio(r.bloqueadoSegundos)
        setErro('Muitas tentativas. Aguarde para tentar de novo.')
      } else if (r.motivo === 'pin_incorreto') {
        setErro(`PIN incorreto. Restam ${r.tentativasRestantes} tentativa(s) antes do bloqueio.`)
      } else setErro('Este usuário não pode entrar. Fale com o administrador.')
    } catch {
      setErro('Não foi possível entrar. Tente novamente.')
    } finally {
      setEnviando(false)
    }
  }, [selecionado, enviando, bloqueio, pin, aoEntrar])

  // Teclado físico: números, Backspace e Enter.
  const ref = useRef({ confirmar, bloqueio })
  ref.current = { confirmar, bloqueio }
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (ref.current.bloqueio > 0) return
      if (/^\d$/.test(e.key)) setPin((p) => (p.length < PIN_MAX ? p + e.key : p))
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
      else if (e.key === 'Enter') void ref.current.confirmar()
      if (/^\d$/.test(e.key) || e.key === 'Backspace') setErro('')
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const bloqueado = bloqueio > 0
  const tituloLoja = estado.loja ? `Loja ${estado.loja.codigo} · ${estado.loja.nome}` : 'Loja'

  return (
    <div className="relative grid h-full grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] max-[900px]:grid-cols-1">
      <FundoSorvetes />
      <aside className="relative flex flex-col justify-between p-12 text-white max-[900px]:hidden">
        <Logo className="relative h-36 w-36" />
        <div className="relative">
          <h1 className="font-titulo max-w-md text-6xl font-bold leading-[1.05] [text-shadow:0_2px_14px_rgba(10,16,60,.85)]">{estado.empresa?.fantasia ?? 'Saint Luiger'}</h1>
          <p className="mt-3 max-w-md text-xl font-medium text-white [text-shadow:0_1px_10px_rgba(10,16,60,.9)]">
            Vendas, caixa, estoque e financeiro das lojas, mesmo sem internet.
          </p>
        </div>
        <div className="relative space-y-4"><div className="flex flex-wrap items-center gap-2 text-sm text-white">
          <span className="rounded-full bg-marinho-esc/70 px-3 py-1 font-medium">{tituloLoja}</span>
          {estado.terminal && <span className="rounded-full bg-marinho-esc/70 px-3 py-1 font-medium">Terminal {estado.terminal.numero}</span>}
          <span className="rounded-full bg-marinho-esc/70 px-3 py-1 font-medium">Versão {estado.versao}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-white/85 [text-shadow:0_1px_6px_rgba(10,16,60,.9)]">
          <img src={lencode} alt="" className="h-5 w-5 rounded" />
          Desenvolvido por <b className="font-semibold">LenCode</b>
        </div></div>
      </aside>

      <main className="relative flex items-center justify-center overflow-auto p-8">
        <BotaoTema className="absolute right-5 top-4 bg-papel/90 text-tinta shadow-cartao" />
        <div className="w-full max-w-md space-y-5 rounded-[28px] bg-papel p-8 shadow-2xl shadow-marinho-esc/40">
          <div>
            <h2 className="font-titulo text-4xl font-bold">Entrar</h2>
            <p className="mt-1 text-suave">Escolha seu usuário e digite o PIN.</p>
          </div>
          {aviso && <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{aviso}</p>}

          {lojas.length > 0 && usuarios.some((u) => u.lojaId === null) && usuarios.some((u) => u.lojaId) && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-papel p-1 ring-1 ring-linha" role="tablist" aria-label="Unidade">
              {(['loja', 'admin'] as const).map((a) => (
                <button
                  key={a} role="tab" type="button" aria-selected={aba === a}
                  onClick={() => { setAba(a); setPin(''); setErro('') }}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${aba === a ? 'bg-marinho text-white' : 'text-suave hover:bg-fundo'}`}
                >
                  {a === 'loja' ? `Loja ${lojas[0].codigo}` : 'Administração'}
                </button>
              ))}
            </div>
          )}

          <div className="grid max-h-60 gap-2 overflow-auto" role="listbox" aria-label="Usuários">
            {visiveis.map((u) => (
              <button
                key={u.id} type="button" role="option" aria-selected={u.id === selecionado}
                onClick={() => { setSelecionado(u.id); setPin(''); setErro('') }}
                className={`flex items-center gap-3 rounded-xl border bg-papel p-3 text-left ${u.id === selecionado ? 'border-marinho ring-2 ring-marinho/20' : 'border-linha hover:border-marinho/40'}`}
              >
                <Avatar nome={u.nome} cor={u.cor} />
                <span className="min-w-0">
                  <b className="block truncate font-semibold">{u.nome}</b>
                  <small className="text-suave">{u.perfilNome}</small>
                </span>
              </button>
            ))}
            {visiveis.length === 0 && <p className="rounded-xl bg-papel p-4 text-center text-suave ring-1 ring-linha">Nenhum usuário nesta unidade.</p>}
          </div>

          <div className="flex justify-center gap-3" aria-label={`PIN com ${pin.length} números`}>
            {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
              <span key={i} className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 text-2xl ${i < pin.length ? 'border-marinho bg-papel' : 'border-linha bg-white/60'}`}>
                {i < pin.length ? '•' : ''}
              </span>
            ))}
          </div>

          <p role="alert" className="min-h-6 text-center text-sm font-medium text-vermelho">
            {bloqueado ? `Bloqueado por ${bloqueio}s. ${erro}` : erro}
          </p>

          <TecladoPin
            desabilitado={!selecionado || bloqueado || enviando}
            aoDigitar={(d) => { setPin((p) => (p.length < PIN_MAX ? p + d : p)); setErro('') }}
            aoApagar={() => { setPin((p) => p.slice(0, -1)); setErro('') }}
            aoConfirmar={() => void confirmar()}
          />
        </div>
      </main>
    </div>
  )
}
