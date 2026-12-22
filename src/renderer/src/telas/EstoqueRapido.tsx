import { useEffect, useMemo, useRef, useState } from 'react'
import { formatarQuantidade, lerQuantidade } from '../../../core/vendas'
import type { ProdutoLinha, SaldoEstoque } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const caixa = 'h-12 w-full rounded-xl border-2 border-linha bg-papel px-3 text-base outline-none focus:border-marinho'
const q = (milli: number, u: 'UN' | 'KG'): string => (u === 'UN' ? String(milli / 1000) : formatarQuantidade(milli, 'KG'))
const sem = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

function Miniatura({ p }: { p?: ProdutoLinha }) {
  return p?.foto ? <img src={p.foto} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-fundo object-cover" /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-fundo text-xs text-suave">—</span>
}

type ItemEntrada = { chave: number; produto: ProdutoLinha; qtdMilli: number; lote: string; validade: string }

/** Entrada rápida: bipa, digita a quantidade, Enter. No fim, F12 confirma tudo de uma vez. */
export function EntradaRapida({ token, saldos, aoSalvar }: { token: string; saldos: SaldoEstoque[]; aoSalvar: () => Promise<void> }) {
  const [prods, setProds] = useState<ProdutoLinha[]>([])
  const [busca, setBusca] = useState('')
  const [achado, setAchado] = useState<ProdutoLinha | null>(null)
  const [qtd, setQtd] = useState('')
  const [lote, setLote] = useState('')
  const [validade, setValidade] = useState('')
  const [lista, setLista] = useState<ItemEntrada[]>([])
  const [ultimo, setUltimo] = useState<ItemEntrada | null>(null)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [salvando, setSalvando] = useState(false)
  const rCod = useRef<HTMLInputElement>(null)
  const rQtd = useRef<HTMLInputElement>(null)
  useEffect(() => { void window.api.invoke('produtos:listar', token, {}).then(setProds) }, [token])
  useEffect(() => { rCod.current?.focus() }, [])
  const saldoDe = (id: string) => saldos.find((s) => s.produtoId === id)?.saldoMilli ?? 0
  const naLista = (id: string) => lista.filter((i) => i.produto.id === id).reduce((t, i) => t + i.qtdMilli, 0)

  const sugestoes = useMemo(() => {
    const b = sem(busca)
    if (!b || achado || /^\d{6,}$/.test(b)) return []
    return prods.filter((p) => sem(p.nome).includes(b)).slice(0, 6)
  }, [busca, prods, achado])

  const escolher = (p: ProdutoLinha) => { setAchado(p); setBusca(p.nome); setErro(''); setTimeout(() => rQtd.current?.focus(), 0) }
  const procurar = () => {
    const b = busca.trim()
    if (!b) return
    const porCodigo = prods.find((p) => p.codigos.includes(b))
    if (porCodigo) return escolher(porCodigo)
    const exato = sugestoes.find((p) => sem(p.nome) === sem(b))
    if (exato || sugestoes[0]) return escolher(exato ?? sugestoes[0]) // Enter pega o primeiro da lista
    setErro(/^\d{6,}$/.test(b) ? 'Código não cadastrado. Cadastre o produto em Produtos.' : 'Produto não encontrado.')
  }
  const adicionar = () => {
    if (!achado) { procurar(); return }
    const v = lerQuantidade(qtd.trim() === '' ? '1' : qtd, achado.unidade)
    if (v === null || v <= 0) { setErro(achado.unidade === 'UN' ? 'Quantidade em unidades inteiras (ex.: 12).' : 'Peso inválido (ex.: 2,5 ou 500g).'); return }
    const item = { chave: Date.now() + Math.random(), produto: achado, qtdMilli: v, lote: lote.trim(), validade }
    setLista((l) => [item, ...l]); setUltimo(item)
    setAchado(null); setBusca(''); setQtd(''); setErro(''); setOk('')
    setTimeout(() => rCod.current?.focus(), 0)
  }
  const confirmar = async () => {
    if (!lista.length || salvando) return
    setSalvando(true); setErro('')
    try {
      const r = await window.api.invoke('estoque:entradaLote', token, lista.map((i) => ({ produtoId: i.produto.id, qtdMilli: i.qtdMilli, lote: i.lote || undefined, validade: i.validade || undefined })), 'Entrada de mercadoria')
      setLista([]); setUltimo(null); setLote(''); setValidade('')
      setOk(`Pronto! Entrada de ${r.itens} produto(s) gravada.`)
      await aoSalvar()
      rCod.current?.focus()
    } catch (e) { setErro(mensagemDe(e)) }
    setSalvando(false)
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'F12') { e.preventDefault(); void confirmar() } }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  })
  const total = lista.reduce((t, i) => t + (i.produto.unidade === 'UN' ? i.qtdMilli / 1000 : 0), 0)

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={(e) => { e.preventDefault(); adicionar() }} className="cartao grid grid-cols-[2.2fr_1fr_1fr_1.2fr_auto] items-end gap-3 p-4">
        <label className="relative block"><span className="mb-1 block text-xs font-bold text-suave">Código de barras ou nome</span>
          <input ref={rCod} value={busca} onChange={(e) => { setBusca(e.target.value); setAchado(null); setErro('') }} onKeyDown={(e) => { if (e.key === 'Enter' && !achado) { e.preventDefault(); procurar() } }} aria-label="Código de barras ou nome" placeholder="Bipe ou digite…" className={caixa} />
          {sugestoes.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl bg-papel shadow-janela ring-1 ring-linha">
              {sugestoes.map((p, k) => <li key={p.id}><button type="button" onClick={() => escolher(p)} className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-fundo ${k === 0 ? 'bg-marinho-cl' : ''}`}><Miniatura p={p} /><span className="flex-1">{p.nome}</span><span className="text-sm text-suave">tem {q(saldoDe(p.id), p.unidade)}</span></button></li>)}
            </ul>
          )}
        </label>
        <label className="block"><span className="mb-1 block text-xs font-bold text-suave">Quantidade{achado?.unidade === 'KG' ? ' (kg)' : ''}</span><input ref={rQtd} value={qtd} onChange={(e) => setQtd(e.target.value)} inputMode="decimal" placeholder="1" aria-label="Quantidade" className={caixa} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold text-suave">Lote (opcional)</span><input value={lote} maxLength={30} onChange={(e) => setLote(e.target.value)} aria-label="Lote" className={caixa} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold text-suave">Validade (opcional)</span><input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} aria-label="Validade" className={caixa} /></label>
        <button type="submit" className="h-12 rounded-xl bg-marinho px-5 font-bold text-white hover:bg-marinho-esc">Adicionar <span className="ml-1 rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px]">Enter</span></button>
      </form>
      <p className="-mt-1 px-1 text-xs text-suave">Lote e validade ficam iguais para os próximos produtos até você trocar. Quantidade vazia = 1.</p>

      {achado && <div className="cartao flex items-center gap-3 border-marinho/30 bg-marinho-cl px-4 py-3"><Miniatura p={achado} /><b>{achado.nome}</b><span className="text-suave">tem {q(saldoDe(achado.id) + naLista(achado.id), achado.unidade)} · digite a quantidade e aperte Enter</span></div>}
      {!achado && ultimo && <div className="cartao flex items-center gap-3 border-ok/30 bg-ok-cl px-4 py-3"><Miniatura p={ultimo.produto} /><div><b>{ultimo.produto.nome}</b><div className="text-sm font-semibold text-ok">+{q(ultimo.qtdMilli, ultimo.produto.unidade)} adicionado · vai ficar com {q(saldoDe(ultimo.produto.id) + naLista(ultimo.produto.id), ultimo.produto.unidade)}</div></div><span className="ml-auto text-sm text-suave">Bipe o próximo…</span></div>}
      {erro && <p role="alert" className="px-1 text-sm font-semibold text-vermelho">{erro}</p>}
      {ok && <p className="px-1 text-sm font-semibold text-ok">{ok}</p>}

      <div className="cartao overflow-hidden">
        <table className="tabela">
          <thead><tr><th>Produto</th><th className="text-right">Agora</th><th className="text-right">Entrada</th><th className="text-right">Fica</th><th>Lote</th><th>Validade</th><th /></tr></thead>
          <tbody>
            {lista.map((i) => (
              <tr key={i.chave}>
                <td><span className="flex items-center gap-3"><Miniatura p={i.produto} />{i.produto.nome}</span></td>
                <td className="text-right tabular-nums">{q(saldoDe(i.produto.id), i.produto.unidade)}</td>
                <td className="text-right font-bold tabular-nums text-ok">+{q(i.qtdMilli, i.produto.unidade)}</td>
                <td className="text-right font-bold tabular-nums">{q(saldoDe(i.produto.id) + i.qtdMilli, i.produto.unidade)}</td>
                <td>{i.lote || '—'}</td><td>{i.validade ? i.validade.split('-').reverse().join('/') : '—'}</td>
                <td className="text-right"><button type="button" aria-label={`Tirar ${i.produto.nome}`} onClick={() => setLista((l) => l.filter((x) => x.chave !== i.chave))} className="rounded-lg px-2 py-1 font-bold text-vermelho hover:bg-vermelho/10">✕</button></td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-suave">Bipe o primeiro produto que chegou.</td></tr>}
          </tbody>
        </table>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-suave">{lista.length} produto(s){total ? <> · <b className="text-tinta">{total} unidades</b></> : ''}</span>
          <button type="button" disabled={!lista.length || salvando} onClick={() => void confirmar()} className="h-12 rounded-xl bg-vermelho px-6 font-bold text-white disabled:opacity-40">{salvando ? 'Gravando…' : 'Confirmar entrada'} <span className="ml-1 rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px]">F12</span></button>
        </div>
      </div>
    </div>
  )
}

/** Contagem: digita quanto contou de cada produto; mostra a diferença; salva tudo de uma vez. */
export function Contagem({ token, saldos, aoSalvar }: { token: string; saldos: SaldoEstoque[]; aoSalvar: () => Promise<void> }) {
  const [contado, setContado] = useState<Record<string, string>>({})
  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState('')
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [salvando, setSalvando] = useState(false)
  const cats = [...new Set(saldos.map((s) => s.categoriaNome ?? 'Sem categoria'))].sort()
  const vis = saldos.filter((s) => (!cat || (s.categoriaNome ?? 'Sem categoria') === cat) && (!sem(busca) || sem(s.nome).includes(sem(busca))))
  const lido = (s: SaldoEstoque): number | null => { const t = (contado[s.produtoId] ?? '').trim(); if (t === '') return null; return t === '0' ? 0 : lerQuantidade(t, s.unidade) }
  const preenchidos = saldos.filter((s) => (contado[s.produtoId] ?? '').trim() !== '')
  const invalidos = preenchidos.filter((s) => lido(s) === null)
  const comDif = preenchidos.filter((s) => { const v = lido(s); return v !== null && v !== s.saldoMilli })
  const pular = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const todos = [...document.querySelectorAll<HTMLInputElement>('input[data-contagem]')]
    const i = todos.indexOf(e.currentTarget)
    todos[e.key === 'ArrowUp' ? Math.max(0, i - 1) : Math.min(todos.length - 1, i + 1)]?.focus()
  }
  const salvar = async () => {
    if (invalidos.length) { setErro(`Quantidade inválida em ${invalidos[0].nome}.`); return }
    if (!preenchidos.length) { setErro('Digite a quantidade contada de pelo menos um produto.'); return }
    setSalvando(true); setErro('')
    try {
      const r = await window.api.invoke('estoque:contagemLote', token, preenchidos.map((s) => ({ produtoId: s.produtoId, contadoMilli: lido(s) as number })))
      setOk(`Contagem salva: ${preenchidos.length} produto(s) contados, ${r.ajustados} corrigido(s).`); setContado({})
      await aoSalvar()
    } catch (e) { setErro(mensagemDe(e)) }
    setSalvando(false)
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto…" aria-label="Buscar na contagem" className={`${caixa} flex-1`} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria" className="h-12 rounded-xl border-2 border-linha bg-papel px-3"><option value="">Todas as categorias</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <div className="cartao overflow-hidden">
        <table className="tabela">
          <thead><tr><th>Produto</th><th>Categoria</th><th className="text-right">Sistema</th><th className="text-right">Contei</th><th className="text-right">Diferença</th></tr></thead>
          <tbody>
            {vis.map((s) => {
              const v = lido(s)
              const d = v === null ? null : v - s.saldoMilli
              return (
                <tr key={s.produtoId}>
                  <td><b>{s.nome}</b></td>
                  <td className="text-suave">{s.categoriaNome ?? 'Sem categoria'}</td>
                  <td className="text-right tabular-nums">{q(s.saldoMilli, s.unidade)}</td>
                  <td className="text-right"><input data-contagem value={contado[s.produtoId] ?? ''} onChange={(e) => { setContado((c) => ({ ...c, [s.produtoId]: e.target.value })); setOk('') }} onKeyDown={pular} inputMode="decimal" placeholder="—" aria-label={`Contei ${s.nome}`} className="h-10 w-24 rounded-lg border-2 border-linha bg-papel px-2 text-right tabular-nums outline-none focus:border-marinho" /></td>
                  <td className={`text-right font-bold tabular-nums ${d ? 'text-vermelho' : 'text-suave'}`}>{(contado[s.produtoId] ?? '').trim() === '' ? '' : v === null ? '?' : d === 0 ? '0' : `${(d as number) > 0 ? '+' : ''}${q(d as number, s.unidade)}`}</td>
                </tr>
              )
            })}
            {vis.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-suave">Nenhum produto neste filtro.</td></tr>}
          </tbody>
        </table>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-suave">{preenchidos.length} de {saldos.length} contados · {comDif.length} com diferença · <span className="text-xs">Enter ou ↓ vai para o próximo</span></span>
          <button type="button" disabled={salvando || !preenchidos.length} onClick={() => void salvar()} className="h-12 rounded-xl bg-vermelho px-6 font-bold text-white disabled:opacity-40">{salvando ? 'Salvando…' : 'Salvar contagem'}</button>
        </div>
      </div>
      {erro && <p role="alert" className="px-1 text-sm font-semibold text-vermelho">{erro}</p>}
      {ok && <p className="px-1 text-sm font-semibold text-ok">{ok}</p>}
    </div>
  )
}
