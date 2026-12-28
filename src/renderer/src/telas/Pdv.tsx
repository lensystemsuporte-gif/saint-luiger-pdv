import { fotoDoProduto } from '../catalogo'
import { Balcao } from './Balcao'
import { ID_AVULSO } from '../../../shared/ids'
import { lerEtiquetaBalanca, type CfgBalanca } from '../../../core/balanca'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatarReais, lerReais } from '../../../core/dinheiro'
import type { ClienteLinha } from '../../../shared/ipc'
import { conferirPagamento, FORMAS, formatarQuantidade, lerDesconto, lerQuantidade, somaItens, totalItem, type FormaPagamento } from '../../../core/vendas'
import type { CaixaSessao, CategoriaLinha, ProdutoLinha, ResultadoFechamento, ResumoCaixa, SessaoInfo, VendaLinha, VendaResultado } from '../../../shared/ipc'
import { mensagemDe, uuid } from '../util'

const entrada = 'h-12 w-full rounded-lg border border-linha bg-papel px-3 text-lg outline-none transition focus:border-turquesa focus:ring-4 focus:ring-turquesa-cl'
const NOTAS = [200, 500, 1000, 2000, 5000, 10000]

interface Linha { produto: ProdutoLinha & { precoNormalCentavos?: number }; qtdMilli: number; avulso?: { nome: string; precoCentavos: number }; totalFixo?: number }
const totalLinha = (l: Linha): number => l.totalFixo ?? totalItem(l.produto.precoCentavos, l.qtdMilli)


function Janela({ titulo, aoFechar, children, largura = 'max-w-lg' }: { titulo: string; aoFechar: () => void; children: React.ReactNode; largura?: string }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aoFechar])
  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-10 flex items-start justify-center overflow-auto bg-tinta/45 p-6">
      <div className={`mt-8 w-full ${largura} rounded-xl bg-papel p-6 shadow-janela`}>
        <div className="mb-4 flex items-center"><h2 className="text-xl font-bold">{titulo}</h2><button type="button" onClick={aoFechar} aria-label="Fechar" className="ml-auto h-9 w-9 rounded-lg text-xl hover:bg-fundo">×</button></div>
        {children}
      </div>
    </div>
  )
}

/** Pedidos guardados com F7. Ficam só na memória deste terminal (não são venda; somem se o app fechar). */
const guardados: Linha[][] = []

export function Pdv({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const [caixa, setCaixa] = useState<CaixaSessao | null | undefined>(undefined)
  const [produtos, setProdutos] = useState<ProdutoLinha[]>([])
  const [categorias, setCategorias] = useState<CategoriaLinha[]>([])
  const [categoriaId, setCategoriaId] = useState('')
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [selecionada, setSelecionada] = useState<number>(-1)
  const [leitura, setLeitura] = useState('')
  const [aviso, setAviso] = useState('')
  const [janela, setJanela] = useState<null | 'pagar' | 'quantidade' | 'peso' | 'fechar' | 'movimento' | 'vendas' | 'balcao' | 'avulso' | 'consulta' | 'acabou'>(null)
  const [pesando, setPesando] = useState<ProdutoLinha | null>(null)
  const [concluida, setConcluida] = useState<VendaResultado | null>(null)
  const campo = useRef<HTMLInputElement>(null)

  const [cfgBalanca, setCfgBalanca] = useState<CfgBalanca>({ digitos: 4, modo: 'preco' })
  useEffect(() => { void window.api.invoke('balanca:ler', token).then(setCfgBalanca).catch(() => {}) }, [token])
  const carregar = useCallback(async () => {
    const [c, p, cat] = await Promise.all([
      window.api.invoke('caixa:atual', token),
      window.api.invoke('produtos:listar', token, {}),
      window.api.invoke('categorias:listar', token),
    ])
    setCaixa(c)
    setProdutos(p.filter((x) => x.id !== ID_AVULSO).map((x) => (x.promoCentavos ? { ...x, precoCentavos: x.promoCentavos, precoNormalCentavos: x.precoCentavos } : x)))
    setCategorias(cat)
  }, [token])
  useEffect(() => { void carregar() }, [carregar])
  useEffect(() => { if (!janela && !concluida) campo.current?.focus() }, [janela, concluida, caixa, linhas])

  const total = linhas.reduce((t, l) => t + totalLinha(l), 0)
  void somaItens

  const adicionar = useCallback((p: ProdutoLinha, qtdMilli: number, extra?: { avulso?: Linha['avulso']; totalFixo?: number }) => {
    setAviso('')
    setLinhas((atual) => {
      if (extra?.avulso || extra?.totalFixo !== undefined) { setSelecionada(atual.length); return [...atual, { produto: p, qtdMilli, ...extra }] }
      const i = atual.findIndex((l) => l.produto.id === p.id && !l.avulso && l.totalFixo === undefined)
      if (i >= 0 && p.unidade === 'UN') {
        const nova = atual.map((l, k) => (k === i ? { ...l, qtdMilli: Math.min(l.qtdMilli + qtdMilli, 999_000) } : l))
        setSelecionada(i)
        return nova
      }
      setSelecionada(atual.length)
      return [...atual, { produto: p, qtdMilli }]
    })
  }, [])

  const tocarProduto = (p: ProdutoLinha) => { if (p.unidade === 'KG') { setPesando(p); setJanela('peso') } else adicionar(p, 1000) }

  /** Campo do leitor: "7891995000101" soma 1; "3*7891995000101" soma 3; texto filtra a grade. */
  const aoLer = () => {
    const t = leitura.trim()
    if (!t) return
    const m = /^(\d{1,3})\*(\d{3,14})$/.exec(t)
    const codigo = m ? m[2] : /^\d{3,14}$/.test(t) ? t : null
    if (!codigo) return
    const p = produtos.find((x) => x.codigos.includes(codigo))
    setLeitura('')
    if (!p) {
      const b = lerEtiquetaBalanca(codigo, cfgBalanca)
      if (b) {
        const pb = produtos.find((x) => x.plu === b.plu)
        if (!pb) { setAviso(`Etiqueta da balança: nenhum produto com o código ${b.plu}. Cadastre o código da balança no produto.`); return }
        if (cfgBalanca.modo === 'peso') { adicionar(pb, pb.unidade === 'KG' ? b.valor : Math.max(1, Math.round(b.valor / 1000)) * 1000); return }
        if (pb.unidade !== 'KG' || pb.precoCentavos <= 0) { setAviso(`${pb.nome}: para etiqueta com preço, o produto precisa ser vendido por quilo.`); return }
        adicionar(pb, Math.max(1, Math.round((b.valor * 1000) / pb.precoCentavos)), { totalFixo: b.valor }); return
      }
      setAviso(`Código ${codigo} não encontrado.`); return
    }
    if (p.unidade === 'KG') { setPesando(p); setJanela('peso'); return }
    adicionar(p, m ? Number(m[1]) * 1000 : 1000)
  }

  const [qtdGuardados, setQtdGuardados] = useState(guardados.length)
  /** F7: com itens na tela, guarda o pedido; com a tela vazia, traz de volta o último guardado. */
  const guardarOuRecuperar = useCallback(() => {
    if (linhas.length) {
      guardados.push(linhas); setLinhas([]); setSelecionada(-1)
      setAviso('Pedido guardado. Aperte F7 para recuperar.')
    } else if (guardados.length) {
      const volta = guardados.pop() as Linha[]; setLinhas(volta); setSelecionada(volta.length - 1); setAviso('')
    } else setAviso('Não há pedido guardado.')
    setQtdGuardados(guardados.length)
  }, [linhas])

  const limpar = useCallback(() => { setLinhas([]); setSelecionada(-1); setAviso('') }, [])

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!caixa || janela || concluida) return
      if (e.key === 'F1') { e.preventDefault(); limpar() }
      else if (e.key === 'F2') { e.preventDefault(); if (linhas.length) setJanela('quantidade') }
      else if (e.key === 'F3' || e.key === 'F12') { e.preventDefault(); if (linhas.length) setJanela('pagar') }
      else if (e.key === 'F5') { e.preventDefault(); setJanela('consulta') }
      else if (e.key === 'Insert') { e.preventDefault(); setJanela('avulso') }
      else if (e.key === 'F4') { e.preventDefault(); setJanela('movimento') }
      else if (e.key === 'F6') { e.preventDefault(); setJanela('balcao') }
      else if (e.key === 'F8') { e.preventDefault(); setJanela('vendas') }
      else if (e.key === 'F7') { e.preventDefault(); guardarOuRecuperar() }
      else if (e.key === 'End') { e.preventDefault(); campo.current?.focus(); campo.current?.select() }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [caixa, janela, concluida, linhas.length, limpar, guardarOuRecuperar])

  const grade = useMemo(() => produtos.filter((p) => !categoriaId || p.categoriaId === categoriaId).filter((p) => {
    const n = leitura.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
    return !n || /^\d/.test(n) || p.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(n)
  }), [produtos, categoriaId, leitura])

  if (caixa === undefined) return <div className="flex h-full items-center justify-center text-suave">Carregando…</div>
  if (caixa === null) return <AbrirCaixa sessao={sessao} aoAbrir={(c) => setCaixa(c)} />

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_27rem] gap-4 overflow-hidden p-4 max-[1100px]:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="flex min-h-0 flex-col gap-3">
        <input ref={campo} value={leitura} onChange={(e) => setLeitura(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && aoLer()} placeholder="Bipe o código ou digite o nome  ·  3*código soma 3" aria-label="Leitor de código de barras" className={`${entrada} h-14 border-2 border-marinho/30 text-xl shadow-cartao`} />
        {aviso && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 font-semibold text-vermelho">{aviso}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setCategoriaId('')} className={`h-10 rounded-full px-4 text-sm font-semibold ${!categoriaId ? 'bg-marinho text-white' : 'bg-papel text-tinta/80 ring-1 ring-linha hover:ring-[#c9cedd]'}`}>Todos</button>
          {categorias.map((c) => <button key={c.id} type="button" onClick={() => setCategoriaId(c.id)} className={`h-10 rounded-full px-4 text-sm font-semibold ${categoriaId === c.id ? 'bg-marinho text-white' : 'bg-papel text-tinta/80 ring-1 ring-linha hover:ring-[#c9cedd]'}`}>{c.nome}</button>)}
        </div>
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3 overflow-auto pb-2">
          {grade.map((p) => {
            const foto = p.foto ?? fotoDoProduto(p.nome)
            return (
              <button key={p.id} type="button" onClick={() => tocarProduto(p)} className="cartao flex flex-col gap-2 rounded-2xl p-2.5 text-left transition hover:-translate-y-px hover:border-marinho/40 active:scale-[0.98]">
                <span className="grid h-24 place-items-center rounded-xl bg-fundo">
                  {foto ? <img src={foto} alt="" draggable={false} className="max-h-[5.5rem] max-w-[85%] object-contain" /> : <span className="px-2 text-center text-xs font-semibold text-suave">sem foto</span>}
                </span>
                <span className="line-clamp-2 min-h-[2.4em] text-[13px] font-semibold leading-tight">{p.nome}</span>
                {p.promoCentavos ? <span className="text-xs text-suave tabular-nums line-through">{formatarReais((p as { precoNormalCentavos?: number }).precoNormalCentavos ?? 0)}</span> : null}<span className="text-base font-extrabold text-vermelho tabular-nums">{formatarReais(p.precoCentavos)}{p.unidade === 'KG' ? '/kg' : ''}</span>
              </button>
            )
          })}
          {grade.length === 0 && <p className="col-span-full py-10 text-center text-suave">Nenhum produto. Cadastre em <b>Produtos</b>.</p>}
        </div>
      </section>

      <aside className="cartao flex min-h-0 flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-linha bg-papel-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-suave"><span>Caixa nº {caixa.numero}</span><span className="selo selo-ok normal-case tracking-normal">Caixa aberto</span><span>{linhas.length} item(ns)</span></div>
        <ul className="min-h-0 flex-1 overflow-auto">
          {linhas.map((l, i) => (
            <li key={l.produto.id} onClick={() => setSelecionada(i)} className={`cursor-pointer border-b border-linha px-4 py-3 ${selecionada === i ? 'bg-turquesa-cl' : 'hover:bg-papel-2'}`}>
              <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-fundo">{(l.produto.foto ?? fotoDoProduto(l.produto.nome)) ? <img src={(l.produto.foto ?? fotoDoProduto(l.produto.nome))!} alt="" draggable={false} className="max-h-9 max-w-9 object-contain" /> : <span className="text-xs text-suave">{i + 1}</span>}</span><b className="min-w-0 flex-1 leading-tight">{l.produto.nome}</b><b className="tabular-nums">{formatarReais(totalLinha(l))}</b></div>
              <div className="mt-1 flex items-center justify-between text-sm text-suave">
                <span>{formatarQuantidade(l.qtdMilli, l.produto.unidade)} × {formatarReais(l.produto.precoCentavos)}</span>
                <button type="button" onClick={(e) => { e.stopPropagation(); setLinhas((x) => x.filter((_, k) => k !== i)); setSelecionada(-1) }} className="rounded px-2 text-vermelho hover:bg-fundo">remover</button>
              </div>
            </li>
          ))}
          {linhas.length === 0 && <li className="px-4 py-10 text-center text-suave">Nenhum item. Bipe ou toque num produto.</li>}
        </ul>
        <div className="space-y-3 border-t border-linha p-4">
          <div className="flex items-end justify-between rounded-xl bg-marinho px-4 py-3 text-white"><span className="text-sm text-white/80">Total</span><b className="text-4xl tabular-nums">{formatarReais(total)}</b></div>
          <div className="grid grid-cols-3 gap-2 text-sm font-semibold">
            <button type="button" onClick={limpar} disabled={!linhas.length} className="h-12 rounded-lg border border-linha bg-papel shadow-cartao hover:border-[#c9cedd] disabled:opacity-40">F1 Limpar</button>
            <button type="button" onClick={() => setJanela('quantidade')} disabled={!linhas.length} className="h-12 rounded-lg border border-linha bg-papel shadow-cartao hover:border-[#c9cedd] disabled:opacity-40">F2 Qtd.</button>
            <button type="button" onClick={() => setJanela('pagar')} disabled={!linhas.length} className="h-12 rounded-lg bg-vermelho text-white hover:bg-vermelho-esc disabled:opacity-40">F3 Pagar</button>
          </div>
          <button type="button" onClick={() => setJanela('balcao')} className="h-11 w-full rounded-lg bg-marinho text-sm font-semibold text-white hover:bg-marinho-esc">F6 Balcão: bola de sorvete e açaí</button>
          <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-suave">
            <button type="button" onClick={() => setJanela('avulso')} className="h-10 rounded-lg ring-1 ring-linha hover:bg-fundo">Ins Item avulso</button>
            <button type="button" onClick={() => setJanela('consulta')} className="h-10 rounded-lg ring-1 ring-linha hover:bg-fundo">F5 Consultar preço</button>
            <button type="button" onClick={() => setJanela('acabou')} className="h-10 rounded-lg text-[#b45309] ring-1 ring-[#f59e0b]/50 hover:bg-fundo">Acabou um produto</button>
          </div>
          <div className="grid grid-cols-4 gap-2 text-xs font-semibold text-suave">
            <button type="button" onClick={() => setJanela('movimento')} className="h-10 rounded-lg ring-1 ring-linha hover:bg-fundo">F4 Caixa</button>
            <button type="button" onClick={guardarOuRecuperar} className="h-10 rounded-lg ring-1 ring-linha hover:bg-fundo">F7 Guardar{qtdGuardados ? ` (${qtdGuardados})` : ''}</button>
            <button type="button" onClick={() => setJanela('vendas')} className="h-10 rounded-lg text-vermelho ring-1 ring-vermelho/40 hover:bg-fundo">F8 Cancelar venda</button>
            {sessao.permissoes.includes('caixa.fechar') ? <button type="button" onClick={() => setJanela('fechar')} className="h-10 rounded-lg ring-1 ring-linha hover:bg-fundo">Fechar caixa</button> : <span />}
          </div>
        </div>
      </aside>

      {janela === 'peso' && pesando && <Quantidade titulo={`Peso — ${pesando.nome}`} unidade="KG" aoFechar={() => { setJanela(null); setPesando(null) }} aoConfirmar={(q) => { adicionar(pesando, q); setJanela(null); setPesando(null) }} />}
      {janela === 'quantidade' && linhas.length > 0 && (() => {
        const i = selecionada >= 0 ? selecionada : linhas.length - 1
        const l = linhas[i]
        return <Quantidade titulo={`Quantidade — ${l.produto.nome}`} unidade={l.produto.unidade} aoFechar={() => setJanela(null)} aoConfirmar={(q) => { setLinhas((x) => x.map((y, k) => (k === i ? { ...y, qtdMilli: q, totalFixo: undefined } : y))); setJanela(null) }} />
      })()}
      {janela === 'pagar' && <Pagamento total={total} aoFechar={() => setJanela(null)} token={token} linhas={linhas} aoConcluir={(r) => { setJanela(null); setConcluida(r); limpar() }} />}
      {janela === 'balcao' && <Balcao token={token} aoFechar={() => setJanela(null)} aoAdicionar={(itens) => { for (const i of itens) adicionar(i.produto, i.qtd * 1000); setJanela(null) }} />}
      {janela === 'avulso' && <ItemAvulso aoFechar={() => setJanela(null)} aoConfirmar={(nome, preco, qtd) => { adicionar({ ...AVULSO_BASE, nome: `Avulso: ${nome}`, precoCentavos: preco }, qtd * 1000, { avulso: { nome, precoCentavos: preco } }); setJanela(null) }} />}
      {janela === 'acabou' && <AvisarAcabou token={token} produtos={produtos} aoFechar={() => setJanela(null)} />}
      {janela === 'consulta' && <ConsultaPreco produtos={produtos} cfg={cfgBalanca} aoFechar={() => setJanela(null)} aoAdicionar={(p) => { setJanela(null); tocarProduto(p) }} />}
      {janela === 'movimento' && <MovimentoCaixa token={token} aoFechar={() => setJanela(null)} aoFeito={() => setJanela(null)} />}
      {janela === 'vendas' && <VendasDoCaixa token={token} aoFechar={() => setJanela(null)} />}
      {janela === 'fechar' && <FecharCaixa token={token} aoFechar={() => setJanela(null)} aoFechado={() => { setJanela(null); setCaixa(null); limpar() }} />}
      {concluida && <VendaConcluida r={concluida} aoFechar={() => setConcluida(null)} aoCancelar={() => { setConcluida(null); setJanela('vendas') }} />}
    </div>
  )
}

function Quantidade({ titulo, unidade, aoFechar, aoConfirmar }: { titulo: string; unidade: 'UN' | 'KG'; aoFechar: () => void; aoConfirmar: (qtdMilli: number) => void }) {
  const [t, setT] = useState('')
  const q = lerQuantidade(t, unidade)
  return (
    <Janela titulo={titulo} aoFechar={aoFechar}>
      <form onSubmit={(e) => { e.preventDefault(); if (q) aoConfirmar(q) }}>
        <input autoFocus value={t} onChange={(e) => setT(e.target.value)} inputMode="decimal" aria-label={unidade === 'KG' ? 'Peso' : 'Quantidade'} placeholder={unidade === 'KG' ? 'Ex.: 0,350 ou 350 (gramas)' : 'Ex.: 3'} className={entrada} />
        <p className="mt-2 h-5 text-sm text-suave">{q ? `= ${formatarQuantidade(q, unidade)}` : t ? 'Valor inválido.' : ''}</p>
        <button type="submit" disabled={!q} className="mt-4 h-12 w-full rounded-lg bg-marinho font-bold text-white disabled:opacity-40">Confirmar</button>
      </form>
    </Janela>
  )
}

/**
 * Pagamento "um toque": PIX, débito e crédito fecham a venda na hora (valor total).
 * Dinheiro: digita ou toca nas notas recebidas, mostra o troco, Enter finaliza.
 * "Pagar com duas formas" abre o modo dividido. Atalhos: 1 Dinheiro · 2 PIX · 3 Débito · 4 Crédito · 5 Fiado · F9 desconto.
 */
function Pagamento({ total: subtotal, token, linhas, aoFechar, aoConcluir }: { total: number; token: string; linhas: Linha[]; aoFechar: () => void; aoConcluir: (r: VendaResultado) => void }) {
  const [pagos, setPagos] = useState<{ forma: FormaPagamento; valorCentavos: number }[]>([])
  const [forma, setForma] = useState<FormaPagamento | null>(null)
  const [dividir, setDividir] = useState(false)
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const idVenda = useRef(uuid()) // o mesmo id em toda tentativa: reenviar nunca duplica a venda
  const [descAberto, setDescAberto] = useState(false)
  const [descTxt, setDescTxt] = useState('')
  const [pin, setPin] = useState('')
  const [precisaPin, setPrecisaPin] = useState(false)
  const [clientes, setClientes] = useState<ClienteLinha[]>([])
  const [clienteId, setClienteId] = useState('')
  const rValor = useRef<HTMLInputElement>(null)
  const rDesc = useRef<HTMLInputElement>(null)
  const rCaixa = useRef<HTMLDivElement>(null)
  const [comFiado, setComFiado] = useState(false)
  useEffect(() => { void window.api.invoke('caixa:fiado', token).then(setComFiado).catch(() => setComFiado(false)) }, [token])
  const formas = FORMAS.filter((f) => f.id !== 'fiado' || comFiado)
  // Ao abrir, tira o foco do campo de leitura do PDV (senão os números 1–5 iriam para lá).
  useEffect(() => { rCaixa.current?.focus() }, [])
  useEffect(() => { void window.api.invoke('clientes:listar', token).then((l) => setClientes(l.filter((c) => c.ativo && c.limiteCentavos > 0))).catch(() => setClientes([])) }, [token])
  useEffect(() => { void window.api.invoke('autorizacao:necessaria', token, 'pdv.desconto').then(setPrecisaPin) }, [token])
  const desc = lerDesconto(descTxt, subtotal)
  const descCent = desc ?? 0
  const total = subtotal - descCent
  const jaPago = pagos.reduce((t, p) => t + p.valorCentavos, 0)
  const falta = Math.max(0, total - jaPago)
  const digitado = valor.trim() === '' ? null : lerReais(valor)
  // Dinheiro: o que vai entrar = o digitado (ou o que falta, se vazio).
  const dinheiroAgora = forma === 'dinheiro' ? (digitado ?? falta) : 0
  const trocoPrevisto = forma === 'dinheiro' && !dividir ? Math.max(0, dinheiroAgora - falta) : 0

  const finalizar = async (lista: { forma: FormaPagamento; valorCentavos: number }[]) => {
    if (desc === null) { setErro('Desconto inválido. Use 5% ou 2,50.'); return }
    if (descCent > 0 && precisaPin && pin === '') { setErro('Digite o PIN do gerente para dar o desconto.'); return }
    const c = conferirPagamento(total, lista)
    if (!c.ok) { setErro(c.erro); return }
    if (lista.some((x) => x.forma === 'fiado') && !clienteId) { setErro('Escolha o cliente para vender no fiado.'); return }
    if (enviando) return
    setEnviando(true); setErro('')
    try {
      const r = await window.api.invoke('vendas:registrar', token, {
        id: idVenda.current,
        itens: linhas.map((l) => ({ produtoId: l.produto.id, qtdMilli: l.qtdMilli, avulso: l.avulso, totalCentavos: l.totalFixo })),
        pagamentos: lista,
        clienteId: lista.some((x) => x.forma === 'fiado') ? clienteId : undefined,
        desconto: descCent > 0 ? { centavos: descCent, motivo: 'Desconto no caixa' } : undefined,
        pinGerente: descCent > 0 && precisaPin ? pin : undefined,
      })
      aoConcluir(r)
    } catch (e) {
      setErro(mensagemDe(e))
      setEnviando(false)
    }
  }

  /** Toque numa forma: no modo normal, PIX/cartão já finalizam; dinheiro e fiado pedem um passo. */
  const tocar = (f: FormaPagamento) => {
    setErro('')
    setForma(f)
    setValor('')
    if (!dividir && (f === 'pix' || f === 'cartao_debito' || f === 'cartao_credito')) { void finalizar([...pagos, { forma: f, valorCentavos: falta }]); return }
    setTimeout(() => rValor.current?.focus(), 0)
  }
  /** Confirma a forma escolhida (Enter / botão). */
  const confirmar = () => {
    if (!forma) { setErro('Escolha a forma de pagamento.'); return }
    if (forma === 'fiado' && !clienteId) { setErro('Escolha o cliente para vender no fiado.'); return }
    const v = forma === 'dinheiro' ? dinheiroAgora : (digitado ?? falta)
    if (!v || v <= 0) { setErro('Informe um valor válido.'); return }
    if (!dividir) {
      if (forma === 'dinheiro' && v < falta) { setErro(`Falta ${formatarReais(falta - v)}. Confira o valor recebido ou use "Pagar com duas formas".`); return }
      void finalizar([...pagos, { forma, valorCentavos: forma === 'dinheiro' ? v : falta }])
      return
    }
    // Dividido: vai somando; quando cobrir o total, finaliza.
    const nova = [...pagos, { forma, valorCentavos: v }]
    if (nova.reduce((t, x) => t + x.valorCentavos, 0) >= total) { void finalizar(nova); return }
    setPagos(nova); setValor(''); setForma(null)
  }
  const nota = (n: number) => { setForma('dinheiro'); setErro(''); setValor((v) => formatarReais((lerReais(v) ?? 0) + n).replace('R$', '').trim()); rValor.current?.focus() }

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      const emCampo = !!alvo && !!rCaixa.current?.contains(alvo) && (alvo instanceof HTMLInputElement || alvo instanceof HTMLSelectElement || alvo instanceof HTMLTextAreaElement)
      if (e.key === 'F9') { e.preventDefault(); setDescAberto(true); setTimeout(() => rDesc.current?.focus(), 0); return }
      if (emCampo || enviando) return
      const i = ['1', '2', '3', '4', '5'].indexOf(e.key)
      if (i >= 0 && formas[i]) { e.preventDefault(); tocar(formas[i].id) }
      else if (e.key === 'Enter' && forma) { e.preventDefault(); confirmar() }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  })

  const ICONE: Record<FormaPagamento, string> = {
    dinheiro: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM6 10v4M18 10v4',
    pix: 'M12 3l4 4-4 4-4-4zM12 13l4 4-4 4-4-4zM3 12l4-4M21 12l-4-4M3 12l4 4M21 12l-4 4',
    cartao_debito: 'M3 6h18v12H3zM3 10h18M6 15h4',
    cartao_credito: 'M3 6h18v12H3zM3 10h18M6 15h4M15 15h3',
    fiado: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  }
  const nomeCurto = (id: FormaPagamento, nome: string): string => (id === 'cartao_debito' ? 'Débito' : id === 'cartao_credito' ? 'Crédito' : id === 'fiado' ? 'Fiado' : nome)
  const dica = (id: FormaPagamento): string => dividir ? 'parte do valor' : id === 'dinheiro' ? 'digite o valor' : id === 'fiado' ? 'escolher cliente' : '1 toque = pago'
  return (
    <Janela titulo="Pagamento" aoFechar={aoFechar} largura="max-w-2xl">
      <div ref={rCaixa} tabIndex={-1} className="flex flex-col gap-4 outline-none">
        <div className="flex items-stretch gap-3">
          <div className="flex-1 rounded-2xl bg-marinho px-5 py-4 text-white">
            <div className="text-xs font-bold uppercase tracking-wider text-white/70">Total a pagar</div>
            <b className="block text-5xl tabular-nums">{formatarReais(total)}</b>
            {descCent > 0 && <small className="text-white/70">com desconto de {formatarReais(descCent)}</small>}
          </div>
          {dividir && (
            <div className="w-52 rounded-2xl border border-linha px-4 py-4 text-right">
              <div className="text-xs font-bold uppercase tracking-wider text-suave">Falta receber</div>
              <b className={`block text-3xl tabular-nums ${falta > 0 ? 'text-vermelho' : 'text-ok'}`}>{formatarReais(falta)}</b>
            </div>
          )}
        </div>

        <div className={`grid gap-2 ${formas.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
          {formas.map((f, i) => (
            <button key={f.id} type="button" disabled={enviando} onClick={() => tocar(f.id)} aria-pressed={forma === f.id}
              className={`relative flex h-28 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 text-[14px] font-bold transition ${forma === f.id ? 'border-ok btn-ok' : 'border-linha bg-papel text-tinta hover:border-marinho/40'}`}>
              <span className={`absolute left-2 top-2 rounded px-1.5 font-mono text-[11px] ${forma === f.id ? 'bg-white/20' : 'bg-marinho-cl text-marinho'}`}>{i + 1}</span>
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONE[f.id]} /></svg>
              <span className="leading-tight">{nomeCurto(f.id, f.nome)}</span>
              <small className={`text-[11px] font-medium ${forma === f.id ? 'text-white/80' : 'text-suave'}`}>{dica(f.id)}</small>
            </button>
          ))}
        </div>

        {forma === 'fiado' && (
          <div>
            <select value={clienteId} onChange={(e) => { setClienteId(e.target.value); setErro('') }} aria-label="Cliente do fiado" className={`${entrada} !h-12`}>
              <option value="">Escolha o cliente…</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome} — deve {formatarReais(c.saldoCentavos)} de {formatarReais(c.limiteCentavos)}</option>)}
            </select>
            {clientes.length === 0 && <p className="mt-1 text-xs text-suave">Nenhum cliente com limite de fiado. Cadastre em Gestão → Clientes.</p>}
          </div>
        )}

        {forma && (forma === 'dinheiro' || dividir) && (
          <form onSubmit={(e) => { e.preventDefault(); confirmar() }}>
            <label className="mb-1.5 block text-xs font-bold text-suave">{forma === 'dinheiro' ? 'Dinheiro recebido' : `Valor no ${nomeCurto(forma, FORMAS.find((f) => f.id === forma)?.nome ?? '')}`}</label>
            <input ref={rValor} value={valor} onChange={(e) => { setValor(e.target.value); setErro('') }} inputMode="decimal" aria-label="Valor recebido" placeholder={formatarReais(falta)}
              className="h-16 w-full rounded-2xl border-2 border-marinho bg-papel px-4 text-right text-3xl font-extrabold tabular-nums outline-none ring-4 ring-marinho-cl placeholder:text-suave/50" />
            {forma === 'dinheiro' && <div className="mt-2 grid grid-cols-6 gap-2">{NOTAS.map((n) => <button key={n} type="button" onClick={() => nota(n)} className="h-11 rounded-xl bg-ok-cl text-sm font-bold text-ok hover:brightness-95">{formatarReais(n).replace(',00', '')}</button>)}</div>}
          </form>
        )}

        {dividir && (
          <ul className="space-y-1.5 text-sm">
            {pagos.map((p, i) => <li key={i} className="flex items-center justify-between rounded-xl bg-fundo px-4 py-2.5"><span className="font-semibold">{FORMAS.find((f) => f.id === p.forma)?.nome}</span><span className="flex items-center gap-3 tabular-nums"><b>{formatarReais(p.valorCentavos)}</b><button type="button" aria-label="Remover pagamento" onClick={() => setPagos((x) => x.filter((_, k) => k !== i))} className="rounded px-1.5 text-lg leading-none text-vermelho hover:bg-papel">×</button></span></li>)}
            {pagos.length === 0 && <li className="rounded-xl border border-dashed border-linha px-3 py-3 text-center text-suave">Escolha a primeira forma e digite quanto vai pagar nela.</li>}
          </ul>
        )}

        {forma === 'dinheiro' && !dividir && (
          <div className="flex items-center justify-between rounded-2xl bg-ok-cl px-5 py-3"><span className="text-xs font-bold uppercase tracking-wider text-ok">Troco</span><b className="text-4xl tabular-nums text-ok">{formatarReais(trocoPrevisto)}</b></div>
        )}

        {descAberto && (
          <div className="grid grid-cols-2 gap-3">
            <input ref={rDesc} value={descTxt} onChange={(e) => { setDescTxt(e.target.value); setErro('') }} aria-label="Desconto" placeholder="Desconto: 5% ou 2,50" className="h-11 w-full rounded-xl border border-linha bg-papel px-3 text-sm outline-none focus:border-marinho" />
            {descCent > 0 && precisaPin ? <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} type="password" inputMode="numeric" autoComplete="off" aria-label="PIN do gerente" placeholder="PIN do gerente" className="h-11 w-full rounded-xl border border-linha bg-papel px-3 text-sm outline-none focus:border-marinho" /> : <span />}
            {desc === null && <span role="alert" className="col-span-2 text-sm text-vermelho">Desconto inválido.</span>}
          </div>
        )}

        {erro && <p role="alert" className="text-sm font-semibold text-vermelho">{erro}</p>}
        {forma && (forma === 'dinheiro' || forma === 'fiado' || dividir) && (
          <button type="button" disabled={enviando} onClick={confirmar} className="h-14 w-full rounded-xl btn-ok text-lg font-bold hover:brightness-95 disabled:opacity-40">
            {enviando ? 'Gravando…' : dividir && jaPago + (forma === 'dinheiro' ? dinheiroAgora : digitado ?? falta) < total ? 'Adicionar e escolher a próxima forma' : 'Finalizar venda'} <span className="ml-1 rounded bg-white/20 px-1.5 py-0.5 font-mono text-xs">Enter</span>
          </button>
        )}
        {!forma && enviando && <p className="text-center font-semibold text-suave">Gravando…</p>}

        <div className="flex items-center justify-between text-sm">
          <button type="button" onClick={aoFechar} className="rounded-lg px-3 py-2 font-semibold text-suave hover:bg-fundo">← Voltar (Esc)</button>
          {!descAberto && <button type="button" onClick={() => { setDescAberto(true); setTimeout(() => rDesc.current?.focus(), 0) }} className="rounded-lg px-3 py-2 font-semibold text-marinho hover:bg-fundo">Desconto (F9)</button>}
          <button type="button" onClick={() => { setDividir((d) => !d); setPagos([]); setForma(null); setValor(''); setErro('') }} className="rounded-lg px-3 py-2 font-semibold text-marinho hover:bg-fundo">{dividir ? 'Voltar ao pagamento simples' : 'Pagar com duas formas'}</button>
        </div>
      </div>
    </Janela>
  )
}

function VendaConcluida({ r, aoFechar, aoCancelar }: { r: VendaResultado; aoFechar: () => void; aoCancelar: () => void }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') aoFechar() }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aoFechar])
  return (
    <div role="dialog" aria-label="Venda concluída" className="fixed inset-0 z-20 flex items-center justify-center bg-marinho-esc/60 p-6">
      <div className="w-full max-w-md rounded-2xl bg-papel p-8 text-center shadow-xl">
        <div className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Venda nº {r.numero} concluída</div>
        <div className="mt-4 text-sm text-suave">Total</div><b className="text-4xl tabular-nums">{formatarReais(r.totalCentavos)}</b>
        <div className="mt-4 text-sm text-suave">Troco</div><b className="text-6xl tabular-nums text-emerald-700">{formatarReais(r.trocoCentavos)}</b>
        <button type="button" autoFocus onClick={aoFechar} className="mt-8 h-14 w-full rounded-lg bg-marinho text-lg font-bold text-white">Nova venda (Enter)</button>
        <button type="button" onClick={aoCancelar} className="mt-3 h-11 w-full rounded-lg text-vermelho ring-1 ring-linha hover:bg-fundo">Cancelar esta venda</button>
      </div>
    </div>
  )
}

function AbrirCaixa({ sessao, aoAbrir }: { sessao: SessaoInfo; aoAbrir: (c: CaixaSessao) => void }) {
  const [v, setV] = useState('')
  const [erro, setErro] = useState('')
  const pode = sessao.permissoes.includes('caixa.abrir')
  const valor = v.trim() === '' ? 0 : lerReais(v)
  const abrir = async () => {
    if (valor === null) { setErro('Valor inválido.'); return }
    try {
      const c = await window.api.invoke('caixa:abrir', sessao.token, valor)
      // Comprovante de abertura sai sozinho (se a impressora falhar, o caixa abre do mesmo jeito).
      void window.api.invoke('impressao:caixa', sessao.token, c.numero).catch(() => undefined)
      aoAbrir(c)
    } catch (e) { setErro(mensagemDe(e)) }
  }
  return (
    <div className="flex h-full items-center justify-center p-6">
      <form onSubmit={(e) => { e.preventDefault(); void abrir() }} className="w-full max-w-sm rounded-2xl bg-papel p-8 ring-1 ring-linha">
        <h1 className="text-2xl font-bold">Caixa fechado</h1>
        {pode ? (
          <>
            <p className="mt-1 text-suave">Informe o dinheiro que está na gaveta para começar.</p>
            <label className="mt-5 block text-sm font-semibold" htmlFor="inicial">Valor inicial (R$)</label>
            <input id="inicial" autoFocus value={v} onChange={(e) => setV(e.target.value)} inputMode="decimal" placeholder="0,00" className={`${entrada} mt-1`} />
            {erro && <p role="alert" className="mt-2 text-sm font-medium text-vermelho">{erro}</p>}
            <button type="submit" className="mt-5 h-12 w-full rounded-lg bg-marinho font-bold text-white">Abrir caixa</button>
          </>
        ) : <p className="mt-2 text-suave">Peça a um gerente para abrir o caixa.</p>}
      </form>
    </div>
  )
}

function FecharCaixa({ token, aoFechar, aoFechado }: { token: string; aoFechar: () => void; aoFechado: () => void }) {
  const [r, setR] = useState<ResumoCaixa | null>(null)
  const [contado, setContado] = useState('')
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState<ResultadoFechamento | null>(null)
  const [impresso, setImpresso] = useState('')
  const [naoBateu, setNaoBateu] = useState(false)
  const [sangria, setSangria] = useState(false)
  const [aviso, setAviso] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const [contar, setContar] = useState<boolean | null>(null)
  const [fechando, setFechando] = useState(false)
  const [movs, setMovs] = useState<{ id: string; tipo: string; valorCentavos: number; motivo: string; usuario: string; criadoEm: string; desfeito: boolean; estorno: boolean }[]>([])
  const [desfazendo, setDesfazendo] = useState('')
  const recarregar = () => { void window.api.invoke('caixa:resumo', token).then(setR); void window.api.invoke('caixa:movimentos', token).then(setMovs).catch(() => setMovs([])) }
  useEffect(() => { recarregar(); void window.api.invoke('caixa:contagem', token).then(setContar).catch(() => setContar(false)) }, [token]) // eslint-disable-line react-hooks/exhaustive-deps
  const desfazer = async (id: string) => {
    if (desfazendo) return
    setDesfazendo(id); setErro('')
    try { await window.api.invoke('caixa:desfazerMovimento', token, id); recarregar() } catch (e) { setErro(mensagemDe(e)) } finally { setDesfazendo('') }
  }
  const NOME_MOV: Record<string, string> = { sangria: 'Sangria', suprimento: 'Suprimento', despesa: 'Despesa' }
  const imprimirFechamento = (numero: number) => {
    setImpresso('Imprimindo o comprovante…')
    window.api.invoke('impressao:caixa', token, numero).then(() => setImpresso('Comprovante enviado para a impressora.'), (e) => setImpresso(`Não imprimiu: ${mensagemDe(e)} Use "Imprimir de novo".`))
  }
  // Sem contagem: um clique fecha com o valor do sistema e imprime.
  const fecharDireto = async () => {
    if (fechando) return
    setFechando(true); setErro('')
    try { const f = await window.api.invoke('caixa:fecharSemContagem', token); setFeito(f); imprimirFechamento(f.numero) } catch (e) { setErro(mensagemDe(e)) } finally { setFechando(false) }
  }
  const valor = lerReais(contado)
  const fecharDeVez = async () => {
    if (valor === null) { setErro('Informe o dinheiro contado.'); return }
    try {
      const f = await window.api.invoke('caixa:fechar', token, valor)
      setFeito(f)
      // Comprovante de fechamento sai sozinho; se a impressora falhar, avisa na tela (o caixa já está fechado).
      imprimirFechamento(f.numero)
    } catch (e) { setErro(mensagemDe(e)) }
  }
  const fechar = async () => {
    if (valor === null) { setErro('Informe o dinheiro contado.'); return }
    setErro('')
    try {
      const c = await window.api.invoke('caixa:conferir', token, valor)
      if (c.bateu) await fecharDeVez()
      else setNaoBateu(true)
    } catch (e) { setErro(mensagemDe(e)) }
  }
  const recontar = () => { setNaoBateu(false); setContado(''); setTimeout(() => campo.current?.focus(), 0) }
  if (feito) {
    const d = feito.diferencaCentavos
    return (
      <Janela titulo={`Caixa nº ${feito.numero} fechado`} aoFechar={aoFechado}>
        {d === 0 ? (
          <>
            <p className="text-sm text-suave">Dinheiro na gaveta</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-700">{formatarReais(feito.resumo.esperadoDinheiroCentavos)}</p>
          </>
        ) : (
          <>
            <p className="text-sm text-suave">Dinheiro esperado {formatarReais(feito.resumo.esperadoDinheiroCentavos)} · contado {formatarReais(feito.contadoCentavos)}</p>
            <p className="mt-3 text-3xl font-bold text-vermelho">{d > 0 ? `Sobra de ${formatarReais(d)}` : `Falta de ${formatarReais(-d)}`}</p>
          </>
        )}
        {impresso && <p role="status" className="mt-3 text-sm font-medium text-suave">{impresso}</p>}
        <div className="mt-6 flex gap-2">
          <button type="button" onClick={async () => { setImpresso('Imprimindo…'); try { await window.api.invoke('impressao:caixa', token, feito.numero); setImpresso('Comprovante enviado para a impressora.') } catch (e) { setImpresso(mensagemDe(e)) } }} className="h-12 flex-1 rounded-lg border border-linha bg-papel font-semibold shadow-cartao hover:border-[#c9cedd]">Imprimir de novo</button>
          <button type="button" onClick={aoFechado} className="h-12 flex-1 rounded-lg bg-marinho font-bold text-white">Concluir</button>
        </div>
      </Janela>
    )
  }
  // Sangria antes de fechar: abre a janela de sangria e, ao terminar, volta com o resumo atualizado.
  if (sangria) return <MovimentoCaixa token={token} tipoInicial="sangria" aoFechar={() => setSangria(false)} aoFeito={() => { setSangria(false); setAviso('Sangria lançada. O comprovante foi para a impressora.'); recarregar() }} />
  return (
    <Janela titulo="Fechar caixa" aoFechar={aoFechar}>
      {r && (() => { const ab = new Date(r.sessao.abertaEm), outroDia = ab.toDateString() !== new Date().toDateString(); return <p className={`mb-3 rounded-lg px-3 py-2 text-sm ${outroDia ? 'bg-amber-50 font-medium text-amber-800' : 'bg-fundo text-suave'}`}>Caixa nº {r.sessao.numero} aberto por {r.sessao.operadorNome} em {ab.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às {ab.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}{outroDia ? ' — ele não foi fechado nesse dia, então as vendas desde então estão somadas aqui.' : ''}</p> })()}
      <button type="button" onClick={() => { setAviso(''); setSangria(true) }} disabled={naoBateu} className="mb-4 flex h-12 w-full items-center justify-center gap-2 rounded-lg font-bold text-marinho ring-1 ring-marinho/30 hover:bg-fundo disabled:opacity-40">− Fazer sangria antes de fechar</button>
      {aviso && <p role="status" className="mb-3 text-sm font-semibold text-ok">{aviso}</p>}
      {r && (
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt>Vendas</dt><dd><b>{r.vendas}</b> · {formatarReais(r.totalVendidoCentavos)}</dd></div>
          {FORMAS.filter((f) => f.id !== 'fiado' || (r.porForma.fiado ?? 0) > 0).map((f) => <div key={f.id} className="flex justify-between text-suave"><dt>{f.nome}</dt><dd className="tabular-nums">{formatarReais(r.porForma[f.id] ?? 0)}</dd></div>)}
          <div className="flex justify-between"><dt>Dinheiro inicial</dt><dd className="tabular-nums">{formatarReais(r.sessao.valorInicialCentavos)}</dd></div>
          {r.suprimentoCentavos > 0 && <div className="flex justify-between text-suave"><dt>Suprimentos</dt><dd className="tabular-nums">+ {formatarReais(r.suprimentoCentavos)}</dd></div>}
          {r.sangriaCentavos > 0 && <div className="flex justify-between text-suave"><dt>Sangrias</dt><dd className="tabular-nums">− {formatarReais(r.sangriaCentavos)}</dd></div>}
          {r.despesaCentavos > 0 && <div className="flex justify-between text-suave"><dt>Despesas pagas</dt><dd className="tabular-nums">− {formatarReais(r.despesaCentavos)}</dd></div>}
        </dl>
      )}
      {contar === false && (
        <div className="mt-4">
          {movs.filter((m) => !m.estorno).length > 0 && (
            <div className="mb-3 rounded-xl ring-1 ring-linha">
              <p className="px-3 pt-2 text-xs font-bold uppercase tracking-wide text-suave">Lançados neste caixa</p>
              <ul className="max-h-40 overflow-auto px-3 pb-2">
                {movs.filter((m) => !m.estorno).map((m) => (
                  <li key={m.id} className={`flex items-center gap-2 border-b border-linha py-1.5 text-sm last:border-0 ${m.desfeito ? 'opacity-50' : ''}`}>
                    <span className="flex-1"><b>{NOME_MOV[m.tipo] ?? m.tipo}</b> <span className="text-suave">· {m.usuario} · {new Date(m.criadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></span>
                    <span className={`tabular-nums font-semibold ${m.desfeito ? 'line-through' : ''}`}>{m.tipo === 'suprimento' ? '+' : '−'} {formatarReais(m.valorCentavos)}</span>
                    {m.desfeito ? <span className="w-20 text-right text-xs text-suave">desfeito</span> : <button type="button" disabled={!!desfazendo} onClick={() => void desfazer(m.id)} className="w-20 rounded-md px-2 py-1 text-xs font-semibold text-vermelho ring-1 ring-vermelho/40 hover:bg-vermelho/5 disabled:opacity-50">{desfazendo === m.id ? '…' : 'Desfazer'}</button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r && r.esperadoDinheiroCentavos < 0 && <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">A sangria ficou maior que o dinheiro do caixa. Se foi lançada errada, toque em <b>Desfazer</b> e lance de novo com o valor certo.</p>}
          {r && <div className="flex items-baseline justify-between rounded-xl bg-fundo px-4 py-3"><span className="font-semibold">Dinheiro na gaveta</span><span className={`text-2xl font-bold tabular-nums ${r.esperadoDinheiroCentavos < 0 ? 'text-vermelho' : ''}`}>{formatarReais(r.esperadoDinheiroCentavos)}</span></div>}
          {erro && <p role="alert" className="mt-2 text-sm font-medium text-vermelho">{erro}</p>}
          <button type="button" autoFocus disabled={fechando || !r} onClick={() => void fecharDireto()} className="mt-4 h-14 w-full rounded-lg bg-vermelho text-lg font-bold text-white disabled:opacity-60">{fechando ? 'Fechando…' : 'Fechar caixa e imprimir'}</button>
        </div>
      )}
      {contar && <form onSubmit={(e) => { e.preventDefault(); void fechar() }} className="mt-4">
        <label htmlFor="contado" className="block text-sm font-semibold">Dinheiro contado na gaveta (R$)</label>
        <input id="contado" ref={campo} autoFocus disabled={naoBateu} value={contado} onChange={(e) => setContado(e.target.value)} inputMode="decimal" placeholder="0,00" className={`${entrada} mt-1`} />
        <p className="mt-1 text-xs text-suave">Conte primeiro; o sistema só mostra a diferença depois.</p>
        {erro && <p role="alert" className="mt-2 text-sm font-medium text-vermelho">{erro}</p>}
        {naoBateu ? (
          <div role="alert" className="mt-4 rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200">
            <p className="font-bold text-amber-900">O valor contado não bateu com o sistema.</p>
            <p className="mt-1 text-sm text-amber-900/80">Quer contar a gaveta de novo? Cada contagem fica registrada.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={recontar} className="h-12 rounded-lg bg-marinho font-bold text-white">Recontar</button>
              <button type="button" onClick={() => void fecharDeVez()} className="h-12 rounded-lg font-bold text-vermelho ring-1 ring-vermelho/40 hover:bg-white">Fechar mesmo assim</button>
            </div>
          </div>
        ) : (
          <button type="submit" className="mt-4 h-12 w-full rounded-lg bg-vermelho font-bold text-white">Fechar caixa</button>
        )}
      </form>}
    </Janela>
  )
}

function CampoPin({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">PIN do gerente</span>
      <input value={valor} onChange={(e) => aoMudar(e.target.value.replace(/\D/g, ''))} type="password" inputMode="numeric" autoComplete="off" className={entrada} />
    </label>
  )
}

function MovimentoCaixa({ token, aoFechar, aoFeito, tipoInicial = 'sangria' }: { token: string; aoFechar: () => void; aoFeito: () => void; tipoInicial?: 'sangria' | 'suprimento' | 'despesa' }) {
  const [tipo, setTipo] = useState<'sangria' | 'suprimento' | 'despesa'>(tipoInicial)
  const [valor, setValor] = useState('')
  const [motivo, setMotivo] = useState('')
  const [pin, setPin] = useState('')
  const precisaPin = false
  const [erro, setErro] = useState('')
  const v = lerReais(valor)
  const confirmar = async () => {
    if (!v) { setErro('Informe o valor.'); return }
    try {
      const id = await window.api.invoke('caixa:movimento', token, { tipo, valorCentavos: v, motivo, pinGerente: precisaPin ? pin : undefined })
      void window.api.invoke('impressao:movimento', token, id).catch(() => undefined) // comprovante com assinatura
      aoFeito()
    } catch (e) { setErro(mensagemDe(e)) }
  }
  return (
    <Janela titulo="Movimento de caixa" aoFechar={aoFechar}>
      <form onSubmit={(e) => { e.preventDefault(); void confirmar() }} className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {([['sangria', 'Sangria'], ['suprimento', 'Suprimento'], ['despesa', 'Despesa']] as const).map(([id, nome]) => (
            <button key={id} type="button" aria-pressed={tipo === id} onClick={() => setTipo(id)} className={`h-11 rounded-lg font-semibold ${tipo === id ? 'bg-marinho text-white' : 'ring-1 ring-linha hover:bg-fundo'}`}>{nome}</button>
          ))}
        </div>
        <p className="text-sm text-suave">{{ sangria: 'Tirar dinheiro da gaveta (ex.: levar ao cofre).', suprimento: 'Colocar dinheiro na gaveta (ex.: troco).', despesa: 'Pagar algo com o dinheiro do caixa.' }[tipo]}</p>
        <label className="block"><span className="mb-1 block text-sm font-semibold">Valor (R$)</span><input autoFocus value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" aria-label="Valor" className={entrada} /></label>
        <label className="block"><span className="mb-1 block text-sm font-semibold">Motivo <span className="font-normal text-suave">(opcional)</span></span><input value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo" className={entrada} /></label>
        {precisaPin && <CampoPin valor={pin} aoMudar={setPin} />}
        {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
        <button type="submit" className="h-12 w-full rounded-lg bg-marinho font-bold text-white">Confirmar</button>
      </form>
    </Janela>
  )
}

const NOME_FORMA: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'PIX', cartao_debito: 'Débito', cartao_credito: 'Crédito', fiado: 'Fiado' }

function VendasDoCaixa({ token, aoFechar }: { token: string; aoFechar: () => void }) {
  const [vendas, setVendas] = useState<VendaLinha[]>([])
  const [cancelando, setCancelando] = useState<VendaLinha | null>(null)
  const [motivo, setMotivo] = useState('')
  const [pin, setPin] = useState('')
  const [precisaPin, setPrecisaPin] = useState(false)
  const [erro, setErro] = useState('')
  const recarregar = useCallback(async () => setVendas(await window.api.invoke('vendas:caixa', token)), [token])
  useEffect(() => { void recarregar(); void window.api.invoke('autorizacao:necessaria', token, 'pdv.cancelar_venda').then(setPrecisaPin) }, [recarregar, token])
  const cancelar = async () => {
    try {
      await window.api.invoke('vendas:cancelar', token, { vendaId: cancelando!.id, motivo, pinGerente: precisaPin ? pin : undefined })
      setCancelando(null); setMotivo(''); setPin(''); setErro('')
      await recarregar()
    } catch (e) { setErro(mensagemDe(e)) }
  }
  return (
    <Janela titulo={cancelando ? `Cancelar venda nº ${cancelando.numero}` : 'Vendas deste caixa — toque em Cancelar na venda desejada'} aoFechar={cancelando ? () => { setCancelando(null); setErro('') } : aoFechar} largura="max-w-xl">
      {cancelando ? (
        <form onSubmit={(e) => { e.preventDefault(); void cancelar() }} className="space-y-3">
          <p className="text-suave">Total {formatarReais(cancelando.totalCentavos)}. Os produtos voltam para o estoque.</p>
          <label className="block"><span className="mb-1 block text-sm font-semibold">Motivo do cancelamento</span><input autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo do cancelamento" className={entrada} /></label>
          {precisaPin && <CampoPin valor={pin} aoMudar={setPin} />}
          {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
          <button type="submit" className="h-12 w-full rounded-lg bg-vermelho font-bold text-white">Cancelar esta venda</button>
        </form>
      ) : (
        <ul className="max-h-96 divide-y divide-linha overflow-auto rounded-xl ring-1 ring-linha text-sm">
          {vendas.map((v) => (
            <li key={v.id} className="flex items-center gap-3 px-4 py-3">
              <b className="w-12">nº {v.numero}</b>
              <span className="w-14 text-suave">{new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
              <span className="flex-1 text-suave">{v.formas.map((f) => NOME_FORMA[f] ?? f).join(' + ')}{v.descontoCentavos > 0 && ` · desc. ${formatarReais(v.descontoCentavos)}`}</span>
              <b className={`tabular-nums ${v.status === 'cancelada' ? 'text-suave line-through' : ''}`}>{formatarReais(v.totalCentavos)}</b>
              {v.status === 'cancelada' ? <span className="w-20 text-right text-xs text-vermelho">cancelada</span> : <button type="button" onClick={() => { setCancelando(v); setErro('') }} className="w-20 rounded-lg px-2 py-1 text-vermelho ring-1 ring-linha hover:bg-fundo">Cancelar</button>}
            </li>
          ))}
          {vendas.length === 0 && <li className="px-4 py-8 text-center text-suave">Nenhuma venda neste caixa ainda.</li>}
        </ul>
      )}
    </Janela>
  )
}

const AVULSO_BASE: ProdutoLinha = { id: ID_AVULSO, nome: 'Item avulso', categoriaId: null, categoriaNome: null, unidade: 'UN', precoCentavos: 0, custoCentavos: 0, fornecedor: '', ativo: true, codigos: [] } as unknown as ProdutoLinha

/** Insert: vende algo sem cadastro, digitando nome e valor. */
function ItemAvulso({ aoFechar, aoConfirmar }: { aoFechar: () => void; aoConfirmar: (nome: string, precoCentavos: number, qtd: number) => void }) {
  const [nome, setNome] = useState('')
  const [valor, setValor] = useState('')
  const [qtd, setQtd] = useState('1')
  const [erro, setErro] = useState('')
  const enviar = () => {
    const v = lerReais(valor), q = Number(qtd)
    if (!nome.trim()) { setErro('Escreva o nome do item.'); return }
    if (!v || v <= 0) { setErro('Valor inválido. Ex.: 7,50'); return }
    if (!Number.isInteger(q) || q < 1 || q > 999) { setErro('Quantidade inválida.'); return }
    aoConfirmar(nome.trim().slice(0, 60), v, q)
  }
  return (
    <Janela titulo="Item avulso (sem cadastro)" aoFechar={aoFechar}>
      <form onSubmit={(e) => { e.preventDefault(); enviar() }} className="space-y-3">
        <label className="block text-sm font-semibold">Nome do item<input autoFocus value={nome} maxLength={60} onChange={(e) => { setNome(e.target.value); setErro('') }} aria-label="Nome do item avulso" placeholder="Ex.: Bolo de pote" className={`${entrada} mt-1`} /></label>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <label className="block text-sm font-semibold">Valor (R$)<input value={valor} inputMode="decimal" onChange={(e) => { setValor(e.target.value); setErro('') }} aria-label="Valor do item avulso" placeholder="0,00" className={`${entrada} mt-1`} /></label>
          <label className="block text-sm font-semibold">Qtd.<input value={qtd} inputMode="numeric" onChange={(e) => { setQtd(e.target.value); setErro('') }} aria-label="Quantidade do item avulso" className={`${entrada} mt-1`} /></label>
        </div>
        <p className="h-5 text-sm text-vermelho">{erro}</p>
        <button type="submit" className="h-12 w-full rounded-lg bg-marinho font-bold text-white">Adicionar à venda</button>
      </form>
    </Janela>
  )
}

/** F5: consulta preço (bipe ou nome) sem colocar na venda. */
/** A funcionária marca o(s) produto(s) que acabaram; o dono recebe a notificação no celular. */
function AvisarAcabou({ token, produtos, aoFechar }: { token: string; produtos: ProdutoLinha[]; aoFechar: () => void }) {
  const [t, setT] = useState('')
  const [escolhidos, setEscolhidos] = useState<ProdutoLinha[]>([])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState<{ avisados: number; repetidos: number } | null>(null)
  const sem = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  const n = sem(t)
  const achados = !n ? [] : (/^\d+$/.test(n) ? produtos.filter((p) => p.codigos.includes(n)) : produtos.filter((p) => sem(p.nome).includes(n))).filter((p) => !escolhidos.some((e) => e.id === p.id)).slice(0, 6)
  const escolher = (p: ProdutoLinha) => { setEscolhidos((l) => [...l, p]); setT('') }
  const enviar = async () => {
    if (!escolhidos.length || enviando) return
    setEnviando(true); setErro('')
    try { setFeito(await window.api.invoke('estoque:avisarFalta', token, escolhidos.map((p) => p.id), '')) } catch (e) { setErro(mensagemDe(e)) } finally { setEnviando(false) }
  }
  if (feito) return (
    <Janela titulo="Aviso enviado" aoFechar={aoFechar}>
      <p className="py-2 text-lg font-semibold text-emerald-700">{feito.avisados ? `Pronto! Os donos vão receber o aviso no celular.` : 'Esse produto já foi avisado há pouco.'}</p>
      {feito.repetidos > 0 && feito.avisados > 0 && <p className="text-sm text-suave">{feito.repetidos} já tinha(m) sido avisado(s) na última hora.</p>}
      <button type="button" autoFocus onClick={aoFechar} className="mt-4 h-12 w-full rounded-lg bg-marinho font-semibold text-white">Ok</button>
    </Janela>
  )
  return (
    <Janela titulo="Avisar que um produto acabou" aoFechar={aoFechar}>
      <input autoFocus value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (achados[0]) escolher(achados[0]); else if (!t && escolhidos.length) void enviar() } }} aria-label="Produto que acabou" placeholder="Digite o nome ou bipe o código" className={entrada} />
      {achados.length > 0 && <div className="mt-2 space-y-1">{achados.map((p) => <button key={p.id} type="button" onClick={() => escolher(p)} className="block w-full rounded-lg px-3 py-2 text-left ring-1 ring-linha hover:bg-fundo">{p.nome}</button>)}</div>}
      {n && !achados.length && <p className="py-3 text-center text-sm text-suave">Nenhum produto encontrado.</p>}
      {escolhidos.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">{escolhidos.map((p) => <span key={p.id} className="inline-flex items-center gap-2 rounded-full bg-[#fef3c7] px-3 py-1 text-sm font-semibold text-[#92400e]">{p.nome}<button type="button" aria-label={`Tirar ${p.nome}`} onClick={() => setEscolhidos((l) => l.filter((x) => x.id !== p.id))}>×</button></span>)}</div>
      )}
      {erro && <p role="alert" className="mt-2 text-sm font-medium text-vermelho">{erro}</p>}
      <button type="button" disabled={!escolhidos.length || enviando} onClick={() => void enviar()} className="mt-4 h-12 w-full rounded-lg bg-[#d97706] font-bold text-white disabled:opacity-50">{enviando ? 'Enviando…' : escolhidos.length > 1 ? `Avisar os donos (${escolhidos.length} produtos)` : 'Avisar os donos'}</button>
      <p className="mt-2 text-xs text-suave">O estoque desse produto vai para 0 e os donos recebem o aviso no celular.</p>
    </Janela>
  )
}

function ConsultaPreco({ produtos, cfg, aoFechar, aoAdicionar }: { produtos: ProdutoLinha[]; cfg: CfgBalanca; aoFechar: () => void; aoAdicionar: (p: ProdutoLinha) => void }) {
  const [t, setT] = useState('')
  const n = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  const b = /^\d{13}$/.test(n) ? lerEtiquetaBalanca(n, cfg) : null
  const achados = !n ? [] : /^\d+$/.test(n) ? produtos.filter((p) => p.codigos.includes(n) || (b && p.plu === b.plu) || String(p.plu ?? '') === n) : produtos.filter((p) => p.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(n)).slice(0, 8)
  return (
    <Janela titulo="Consultar preço" aoFechar={aoFechar}>
      <input autoFocus value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && achados[0]) aoAdicionar(achados[0]) }} aria-label="Produto para consultar" placeholder="Bipe o código ou digite o nome" className={entrada} />
      <div className="mt-3 max-h-80 space-y-2 overflow-auto">
        {n && achados.length === 0 && <p className="py-6 text-center text-suave">Nenhum produto encontrado.</p>}
        {achados.map((p) => (
          <div key={p.id} className="flex items-center gap-3 rounded-lg p-2 ring-1 ring-linha">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-fundo">{(p.foto ?? fotoDoProduto(p.nome)) ? <img src={(p.foto ?? fotoDoProduto(p.nome))!} alt="" className="max-h-10 max-w-10 object-contain" /> : null}</span>
            <div className="min-w-0 flex-1"><b className="block truncate">{p.nome}</b><span className="text-xs text-suave">{p.unidade === 'KG' ? 'por quilo' : 'por unidade'}{p.saldoMilli !== undefined ? ` · estoque ${formatarQuantidade(p.saldoMilli, p.unidade)}` : ''}</span></div>
            <b className="text-xl tabular-nums text-marinho">{formatarReais(p.precoCentavos)}</b>
            <button type="button" onClick={() => aoAdicionar(p)} className="h-10 rounded-lg bg-marinho px-3 text-sm font-semibold text-white">Vender</button>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-suave">Enter vende o primeiro da lista. Esc fecha.</p>
    </Janela>
  )
}
