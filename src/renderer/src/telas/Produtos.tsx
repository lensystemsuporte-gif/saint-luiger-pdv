import { fotoDoProduto } from '../catalogo'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatarReais, lerReais, margemPercentual, sugerirPreco } from '../../../core/dinheiro'
import type { CategoriaLinha, ProdutoDados, ProdutoLinha, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'
import { ImportarProdutos } from './ImportarProdutos'
import { CadastroRelampago } from './CadastroRelampago'

const entrada = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 text-base outline-none focus:border-marinho disabled:bg-fundo disabled:text-suave'
const centavosParaTexto = (c: number): string => (c / 100).toFixed(2).replace('.', ',')

function Campo({ rotulo, erro, dica, children }: { rotulo: string; erro?: string; dica?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{rotulo}</span>
      {children}
      {dica && !erro && <span className="mt-1 block text-xs text-suave">{dica}</span>}
      {erro && <span role="alert" className="mt-1 block text-xs font-medium text-vermelho">{erro}</span>}
    </label>
  )
}

/** Reduz a foto escolhida para no máximo 256 px (WebP) para ficar leve e sincronizar rápido. */
async function reduzirFoto(arquivo: File): Promise<string> {
  const bmp = await createImageBitmap(arquivo)
  const k = Math.min(1, 256 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k))
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/webp', 0.85)
}

const qtdTexto = (m: number): string => (m % 1000 === 0 ? String(m / 1000) : (m / 1000).toFixed(3).replace('.', ','))
/** "12" → 12000; "1,5" → 1500; vazio → undefined (não mexe); inválido → null. */
function lerQtd(t: string): number | undefined | null {
  const s = t.trim().replace(',', '.')
  if (!s) return undefined
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null
  return Math.round(Number(s) * 1000)
}

interface Form {
  id?: string
  nome: string
  categoriaId: string
  unidade: 'UN' | 'KG'
  preco: string
  custo: string
  fornecedor: string
  ativo: boolean
  codigos: string[]
  foto: string | null
  estoque: string
  plu: string
}

export function Produtos({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const podeEditar = sessao.permissoes.includes('produtos.editar')
  const podePreco = sessao.permissoes.includes('produtos.preco')
  const verCusto = sessao.permissoes.includes('produtos.custo')
  const [produtos, setProdutos] = useState<ProdutoLinha[]>([])
  const [categorias, setCategorias] = useState<CategoriaLinha[]>([])
  const [busca, setBusca] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [inativos, setInativos] = useState(false)
  const [form, setForm] = useState<Form | null>(null)
  const [gerenciando, setGerenciando] = useState(false)
  const [importando, setImportando] = useState(false)
  const [balanca, setBalanca] = useState(false)
  const [aviso, setAviso] = useState('')
  const [novos, setNovos] = useState<string[]>([])
  const campoBusca = useRef<HTMLInputElement>(null)

  const carregar = useCallback(async () => {
    const [p, c] = await Promise.all([
      window.api.invoke('produtos:listar', token, { incluirInativos: true }),
      window.api.invoke('categorias:listar', token),
    ])
    setProdutos(p)
    setCategorias(c)
  }, [token])
  useEffect(() => { void carregar() }, [carregar])
  useEffect(() => { if (!form && !gerenciando && !importando && !(podeEditar && podePreco)) campoBusca.current?.focus() }, [form, gerenciando, importando, podeEditar, podePreco])

  const visiveis = useMemo(() => {
    const n = busca.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
    return produtos.filter((p) =>
      (inativos || p.ativo) &&
      (!categoriaId || p.categoriaId === categoriaId) &&
      (!n || p.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(n) || p.codigos.some((c) => c.includes(n))),
    )
  }, [produtos, busca, categoriaId, inativos])

  const abrir = (p?: ProdutoLinha, codigoNovo?: string) => {
    setAviso('')
    if (p) {
      setForm({ id: p.id, nome: p.nome, categoriaId: p.categoriaId ?? '', unidade: p.unidade, preco: centavosParaTexto(p.precoCentavos), custo: centavosParaTexto(p.custoCentavos), fornecedor: p.fornecedor, ativo: p.ativo, codigos: p.codigos, foto: p.foto ?? null, estoque: qtdTexto(p.saldoMilli ?? 0), plu: p.plu ? String(p.plu) : '' })
      return
    }
    const cat = categorias.find((c) => c.id === categoriaId)
    setForm({ nome: '', categoriaId, unidade: 'UN', preco: cat?.precoPadraoCentavos != null ? centavosParaTexto(cat.precoPadraoCentavos) : '', custo: '', fornecedor: '', ativo: true, codigos: codigoNovo ? [codigoNovo] : [], foto: null, estoque: '', plu: '' })
  }

  /** Leitor de código de barras: bipou → Enter. Achou, abre o produto; não achou, oferece cadastrar com esse código. */
  const aoApertarEnter = () => {
    const c = busca.trim()
    if (!/^\d{3,14}$/.test(c)) return
    const achado = produtos.find((p) => p.codigos.includes(c))
    if (achado) { abrir(achado); setBusca('') }
    else if (podeEditar) { abrir(undefined, c); setBusca('') }
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Produtos</h1>
        {podeEditar && <button type="button" onClick={() => setGerenciando(true)} className="h-10 rounded-lg border border-linha bg-papel px-4 text-sm font-semibold text-tinta/80 shadow-cartao hover:border-[#c9cedd]">Categorias</button>}
        {podeEditar && <button type="button" onClick={() => setBalanca(true)} className="h-10 rounded-lg border border-linha bg-papel px-4 text-sm font-semibold text-tinta/80 shadow-cartao hover:border-[#c9cedd]">Balança</button>}
        {podeEditar && <button type="button" onClick={() => setImportando(true)} className="h-10 rounded-lg border border-linha bg-papel px-4 text-sm font-semibold text-tinta/80 shadow-cartao hover:border-[#c9cedd]">Importar / colar do Excel</button>}
        {podeEditar && <button type="button" onClick={() => abrir()} className="h-10 rounded-lg bg-vermelho px-4 text-sm font-semibold text-white hover:bg-vermelho-esc">+ Novo produto</button>}
      </div>

      {podeEditar && <CadastroRelampago token={token} categorias={categorias} produtos={produtos} verCusto={verCusto} podePreco={podePreco}
        aoCriar={async (id) => { setNovos((n) => [id, ...n]); await carregar() }} aoAbrirExistente={(p) => abrir(p)} />}

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={campoBusca}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && aoApertarEnter()}
          placeholder="Buscar por nome ou bipar o código de barras"
          aria-label="Buscar produto"
          className={`${entrada} max-w-md`}
        />
        <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} aria-label="Categoria" className={`${entrada} max-w-xs`}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome} ({c.produtos})</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={inativos} onChange={(e) => setInativos(e.target.checked)} /> Mostrar inativos</label>
        <span className="ml-auto text-sm text-suave">{visiveis.length} produto(s)</span>
      </div>

      <div className="cartao overflow-hidden">
        <table className="tabela">
          <thead>
            <tr><th>Produto</th><th>Categoria</th><th className="text-right">Preço</th>{verCusto && <><th className="text-right">Custo</th><th className="text-right">Margem</th></>}<th>Códigos</th></tr>
          </thead>
          <tbody>
            {[...visiveis].sort((a, b) => (novos.indexOf(a.id) === -1 ? 1e9 : novos.indexOf(a.id)) - (novos.indexOf(b.id) === -1 ? 1e9 : novos.indexOf(b.id))).map((p) => {
              const m = margemPercentual(p.precoCentavos, p.custoCentavos)
              return (
                <tr key={p.id} onClick={() => abrir(p)} className={`cursor-pointer ${p.ativo ? '' : 'text-suave'} ${novos.includes(p.id) ? 'bg-ok-cl' : ''}`}>
                  <td className="font-semibold">{p.nome}{novos.includes(p.id) && <span className="ml-2 rounded-full bg-ok px-2 py-0.5 text-xs font-bold text-white">novo</span>}{!p.ativo && <span className="ml-2 rounded bg-fundo px-2 py-0.5 text-xs">inativo</span>}</td>
                  <td>{p.categoriaNome ?? '—'}</td>
                  <td className="text-right tabular-nums">{formatarReais(p.precoCentavos)}{p.unidade === 'KG' ? '/kg' : ''}</td>
                  {verCusto && <><td className="text-right tabular-nums">{p.custoCentavos ? formatarReais(p.custoCentavos) : '—'}</td>
                  <td className="text-right tabular-nums">{m === null || !p.custoCentavos ? '—' : `${m.toString().replace('.', ',')}%`}</td></>}
                  <td className="text-xs text-suave">{p.codigos.length ? p.codigos.join(', ') : <span className="text-suave">sem código · vende pelo toque ou nome</span>}</td>
                </tr>
              )
            })}
            {visiveis.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-suave">Nenhum produto encontrado.{podeEditar && ' Toque em “+ Novo produto” para cadastrar.'}</td></tr>}
          </tbody>
        </table>
      </div>

      {form && <FormularioProduto form={form} categorias={categorias} podeEditar={podeEditar} podePreco={podePreco} podeAjustar={sessao.permissoes.includes('estoque.ajustar')} verCusto={verCusto} token={token} aviso={aviso}
        aoFechar={() => setForm(null)} aoSalvar={async () => { setForm(null); await carregar() }} />}
      {balanca && <ConfigBalanca token={token} aoFechar={() => setBalanca(false)} />}
      {importando && <ImportarProdutos token={token} aoFechar={async () => { setImportando(false); await carregar() }} />}
      {gerenciando && <GerenciarCategorias categorias={categorias} token={token} aoFechar={async () => { setGerenciando(false); await carregar() }} />}
    </div>
  )
}

function Modal({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aoFechar])
  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-10 flex items-start justify-center overflow-auto bg-tinta/45 p-6">
      <div className="w-full max-w-2xl mt-8 rounded-xl bg-papel p-6 shadow-janela">
        <div className="mb-4 flex items-center"><h2 className="text-xl font-bold">{titulo}</h2><button type="button" onClick={aoFechar} aria-label="Fechar" className="ml-auto h-9 w-9 rounded-lg text-xl hover:bg-fundo">×</button></div>
        {children}
      </div>
    </div>
  )
}

function FormularioProduto({ form: inicial, categorias, podeEditar, podePreco, podeAjustar, verCusto, token, aviso, aoFechar, aoSalvar }: { form: Form; categorias: CategoriaLinha[]; podeEditar: boolean; podePreco: boolean; podeAjustar: boolean; verCusto: boolean; token: string; aviso: string; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  const [f, setF] = useState(inicial)
  const [codigo, setCodigo] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)
  const [confirmaExcluir, setConfirmaExcluir] = useState(false)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))
  const preco = lerReais(f.preco)
  const custo = f.custo.trim() === '' ? 0 : lerReais(f.custo)
  const margem = preco !== null && custo !== null ? margemPercentual(preco, custo) : null
  // Custo subiu? Sugere o preço novo (com base no preço e custo de antes de mexer).
  const precoAntes = lerReais(inicial.preco) ?? 0
  const custoAntes = lerReais(inicial.custo) ?? 0
  const sugestao = f.id && verCusto && custo ? sugerirPreco(precoAntes, custoAntes, custo) : null
  const pct = (n: number) => n.toString().replace('.', ',')
  const somenteLeitura = !podeEditar
  const qtdOriginal = inicial.estoque
  const travaEstoque = !!f.id && !podeAjustar

  const adicionarCodigo = () => {
    const c = codigo.trim()
    if (!c) return
    if (!/^\d{3,14}$/.test(c)) { setErros((e) => ({ ...e, codigos: 'Só números, de 3 a 14 dígitos.' })); return }
    if (!f.codigos.includes(c)) set('codigos', [...f.codigos, c])
    setCodigo('')
    setErros((e) => ({ ...e, codigos: '' }))
  }

  const salvar = async () => {
    const e: Record<string, string> = {}
    if (preco === null) e.preco = 'Informe o preço, por exemplo 1,99.'
    if (custo === null) e.custo = 'Custo inválido.'
    const qtd = lerQtd(f.estoque)
    if (f.plu.trim() && !/^\d{1,5}$/.test(f.plu.trim())) e.plu = 'Só números, até 5 dígitos.'
    if (qtd === null) e.estoque = 'Quantidade inválida. Ex.: 12 ou 1,5'
    if (Object.keys(e).length) { setErros(e); return }
    setSalvando(true)
    try {
      const dados: ProdutoDados = { id: f.id, nome: f.nome, categoriaId: f.categoriaId || null, unidade: f.unidade, precoCentavos: preco!, custoCentavos: custo!, fornecedor: f.fornecedor, ativo: f.ativo, codigos: f.codigos, foto: f.foto, plu: f.plu.trim() ? Number(f.plu.trim()) : null, estoqueMilli: f.id && !podeAjustar && f.estoque === qtdOriginal ? undefined : (lerQtd(f.estoque) ?? undefined) }
      const r = await window.api.invoke('produtos:salvar', token, dados)
      if (r.ok) await aoSalvar()
      else setErros(r.erros)
    } catch (x) {
      setErros({ geral: mensagemDe(x) })
    } finally {
      setSalvando(false)
    }
  }

  const excluir = async () => {
    try { await window.api.invoke('produtos:excluir', token, f.id!); await aoSalvar() } catch (x) { setErros({ geral: mensagemDe(x) }) }
  }

  return (
    <Modal titulo={f.id ? 'Editar produto' : 'Novo produto'} aoFechar={aoFechar}>
      {aviso && <p className="mb-3 text-sm text-suave">{aviso}</p>}
      <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
        <div className="col-span-2 max-[700px]:col-span-1"><Campo rotulo="Nome" erro={erros.nome}><input autoFocus className={entrada} value={f.nome} disabled={somenteLeitura} onChange={(e) => set('nome', e.target.value)} /></Campo></div>
        <Campo rotulo="Categoria" erro={erros.categoria}>
          <select className={entrada} value={f.categoriaId} disabled={somenteLeitura} onChange={(e) => {
            const c = categorias.find((x) => x.id === e.target.value)
            setF((x) => ({ ...x, categoriaId: e.target.value, preco: !x.id && x.preco === '' && c?.precoPadraoCentavos != null ? centavosParaTexto(c.precoPadraoCentavos) : x.preco }))
          }}>
            <option value="">Sem categoria</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Vendido por" erro={erros.unidade}>
          <select className={entrada} value={f.unidade} disabled={somenteLeitura} onChange={(e) => set('unidade', e.target.value as 'UN' | 'KG')}>
            <option value="UN">Unidade</option><option value="KG">Quilo (balança)</option>
          </select>
        </Campo>
        <Campo rotulo={f.unidade === 'KG' ? 'Preço por kg (R$)' : 'Preço de venda (R$)'} erro={erros.preco} dica={f.id && !podePreco ? 'Você não tem permissão para alterar o preço.' : undefined}>
          <input inputMode="decimal" className={entrada} value={f.preco} disabled={somenteLeitura || (!!f.id && !podePreco)} onChange={(e) => set('preco', e.target.value)} placeholder="0,00" />
        </Campo>
        {verCusto && <Campo rotulo="Custo (R$)" erro={erros.custo} dica={margem !== null && custo ? `Margem: ${margem.toString().replace('.', ',')}%` : undefined}>
          <input inputMode="decimal" aria-label="Custo" className={entrada} value={f.custo} disabled={somenteLeitura} onChange={(e) => set('custo', e.target.value)} placeholder="0,00" />
        </Campo>}
        {sugestao && (
          <div className="col-span-full rounded-xl bg-aviso/10 p-4 ring-1 ring-aviso/30" role="status" aria-label="Sugestão de preço">
            <p className="font-bold">O custo subiu {pct(sugestao.aumentoCustoPct)}% ({formatarReais(custoAntes)} → {formatarReais(custo as number)})</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-papel p-3 ring-1 ring-linha">
                <div className="text-xs font-bold text-suave">Manter a margem de {pct(sugestao.margemPct)}% (recomendado)</div>
                <div className="mt-1 flex items-center justify-between gap-2"><b className="text-2xl tabular-nums">{formatarReais(sugestao.manterMargem)}</b>
                  {(!f.id || podePreco) && <button type="button" onClick={() => set('preco', centavosParaTexto(sugestao.manterMargem))} className="rounded-lg bg-marinho px-3 py-2 text-sm font-bold text-white">Usar este</button>}</div>
              </div>
              <div className="rounded-lg bg-papel p-3 ring-1 ring-linha">
                <div className="text-xs font-bold text-suave">Mínimo para ganhar os mesmos {formatarReais(precoAntes - custoAntes)}</div>
                <div className="mt-1 flex items-center justify-between gap-2"><b className="text-2xl tabular-nums">{formatarReais(sugestao.manterLucro)}</b>
                  {(!f.id || podePreco) && <button type="button" onClick={() => set('preco', centavosParaTexto(sugestao.manterLucro))} className="rounded-lg border border-marinho px-3 py-2 text-sm font-bold text-marinho">Usar este</button>}</div>
              </div>
            </div>
            <p className="mt-2 text-xs text-suave">Preço de hoje: {formatarReais(precoAntes)}. Os valores já vêm arredondados para terminar em ,90.</p>
          </div>
        )}
        <Campo rotulo={f.unidade === 'KG' ? 'Quantidade em estoque (kg)' : 'Quantidade em estoque'} erro={erros.estoque} dica={travaEstoque ? 'Para mudar a quantidade precisa da permissão de ajuste de estoque.' : f.id ? 'Mudar aqui registra um ajuste de estoque.' : 'Opcional. Entra como estoque inicial desta loja.'}>
          <input inputMode="decimal" aria-label="Quantidade em estoque" className={entrada} value={f.estoque} disabled={somenteLeitura || travaEstoque} onChange={(e) => set('estoque', e.target.value)} placeholder="0" />
        </Campo>
        <Campo rotulo="Código na balança (opcional)" erro={erros.plu} dica="O número do produto na balança. O caixa lê a etiqueta que a balança imprime.">
          <input inputMode="numeric" aria-label="Código na balança" className={entrada} value={f.plu} disabled={somenteLeitura} onChange={(e) => set('plu', e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="Ex.: 12" />
        </Campo>
        <div className="col-span-2 flex items-center gap-4 max-[700px]:col-span-1">
          <span className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-fundo ring-1 ring-linha">
            {(f.foto ?? fotoDoProduto(f.nome)) ? <img src={(f.foto ?? fotoDoProduto(f.nome))!} alt="Foto do produto" className="max-h-full max-w-full object-contain" /> : <span className="px-2 text-center text-xs text-suave">sem foto</span>}
          </span>
          <div className="space-y-1">
            <label className={`inline-flex h-10 cursor-pointer items-center rounded-lg px-4 text-sm font-semibold text-marinho ring-1 ring-linha hover:bg-fundo ${somenteLeitura ? 'pointer-events-none opacity-40' : ''}`}>
              Escolher foto
              <input type="file" accept="image/*" aria-label="Escolher foto do produto" className="hidden" disabled={somenteLeitura} onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; if (a) void reduzirFoto(a).then((u) => set('foto', u)).catch(() => setErros((x) => ({ ...x, foto: 'Não consegui ler essa imagem.' }))) }} />
            </label>
            {f.foto && !somenteLeitura && <button type="button" onClick={() => set('foto', null)} className="ml-2 text-sm font-semibold text-vermelho">Remover foto</button>}
            <p className="text-xs text-suave">A foto aparece no botão do caixa. Sem foto própria, usa a foto do catálogo Saint Luiger quando o nome combina.</p>
            {erros.foto && <p className="text-xs text-vermelho">{erros.foto}</p>}
          </div>
        </div>
        <div className="col-span-2 max-[700px]:col-span-1"><Campo rotulo="Fornecedor"><input className={entrada} value={f.fornecedor} disabled={somenteLeitura} onChange={(e) => set('fornecedor', e.target.value)} /></Campo></div>
        <div className="col-span-2 max-[700px]:col-span-1">
          <Campo rotulo="Códigos de barras" erro={erros.codigos} dica="Opcional. Sem código, o produto aparece na grade do caixa e é achado pelo nome (tecla End). Se tiver, bipe aqui; pode ter vários.">
            <div className="flex gap-2">
              <input className={entrada} value={codigo} disabled={somenteLeitura} inputMode="numeric" onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adicionarCodigo() } }} placeholder="Bipe aqui" />
              <button type="button" disabled={somenteLeitura} onClick={adicionarCodigo} className="h-11 shrink-0 rounded-lg px-4 font-semibold text-marinho ring-1 ring-linha hover:bg-fundo disabled:opacity-40">Adicionar</button>
            </div>
          </Campo>
          <div className="mt-2 flex flex-wrap gap-2">
            {f.codigos.map((c) => (
              <span key={c} className="inline-flex items-center gap-2 rounded-full bg-fundo px-3 py-1 text-sm tabular-nums ring-1 ring-linha">{c}
                {!somenteLeitura && <button type="button" aria-label={`Remover ${c}`} onClick={() => set('codigos', f.codigos.filter((x) => x !== c))} className="text-suave hover:text-vermelho">×</button>}
              </span>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ativo} disabled={somenteLeitura} onChange={(e) => set('ativo', e.target.checked)} /> Ativo (aparece no caixa)</label>
      </div>
      {erros.geral && <p role="alert" className="mt-3 text-sm font-medium text-vermelho">{erros.geral}</p>}
      <div className="mt-6 flex items-center gap-3">
        {podeEditar && f.id && (confirmaExcluir
          ? <><button type="button" onClick={() => void excluir()} className="h-11 rounded-lg bg-vermelho px-4 font-bold text-white">Confirmar exclusão</button><button type="button" onClick={() => setConfirmaExcluir(false)} className="h-11 rounded-lg px-4 ring-1 ring-linha">Cancelar</button></>
          : <button type="button" onClick={() => setConfirmaExcluir(true)} className="h-11 rounded-lg px-4 font-semibold text-vermelho ring-1 ring-linha hover:bg-fundo">Excluir</button>)}
        <span className="ml-auto flex gap-3">
          <button type="button" onClick={aoFechar} className="h-11 rounded-lg px-5 font-semibold ring-1 ring-linha hover:bg-fundo">{somenteLeitura ? 'Fechar' : 'Cancelar'}</button>
          {podeEditar && <button type="button" disabled={salvando} onClick={() => void salvar()} className="h-11 rounded-lg bg-marinho px-6 font-bold text-white disabled:opacity-50">{salvando ? 'Salvando…' : 'Salvar'}</button>}
        </span>
      </div>
    </Modal>
  )
}

function GerenciarCategorias({ categorias, token, aoFechar }: { categorias: CategoriaLinha[]; token: string; aoFechar: () => void }) {
  const [lista, setLista] = useState(categorias)
  const [nome, setNome] = useState('')
  const [preco, setPreco] = useState('')
  const [erro, setErro] = useState('')
  const recarregar = async () => setLista(await window.api.invoke('categorias:listar', token))

  const criar = async () => {
    const p = preco.trim() === '' ? null : lerReais(preco)
    if (preco.trim() !== '' && p === null) { setErro('Preço inválido.'); return }
    const r = await window.api.invoke('categorias:salvar', token, { nome, precoPadraoCentavos: p })
    if (r.ok) { setNome(''); setPreco(''); setErro(''); await recarregar() } else setErro(Object.values(r.erros)[0] ?? 'Não foi possível salvar.')
  }
  const excluir = async (id: string) => {
    try { await window.api.invoke('categorias:excluir', token, id); setErro(''); await recarregar() } catch (x) { setErro(mensagemDe(x)) }
  }
  return (
    <Modal titulo="Categorias" aoFechar={aoFechar}>
      <ul className="divide-y divide-linha rounded-xl ring-1 ring-linha">
        {lista.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <b className="mr-auto">{c.nome}</b>
            <span className="text-suave">{c.precoPadraoCentavos != null ? `preço padrão ${formatarReais(c.precoPadraoCentavos)}` : 'sem preço padrão'}</span>
            <span className="w-24 text-right text-suave">{c.produtos} produto(s)</span>
            <button type="button" onClick={() => void excluir(c.id)} className="rounded-lg px-3 py-1 text-vermelho ring-1 ring-linha hover:bg-fundo">Excluir</button>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-[1fr_9rem_auto] items-end gap-3 max-[700px]:grid-cols-1">
        <Campo rotulo="Nova categoria"><input className={entrada} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
        <Campo rotulo="Preço padrão (R$)"><input className={entrada} inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} placeholder="opcional" /></Campo>
        <button type="button" onClick={() => void criar()} className="h-11 rounded-lg bg-marinho px-5 font-bold text-white">Adicionar</button>
      </div>
      {erro && <p role="alert" className="mt-3 text-sm font-medium text-vermelho">{erro}</p>}
    </Modal>
  )
}

/** Formato da etiqueta que a balança imprime (vale para este computador). */
function ConfigBalanca({ token, aoFechar }: { token: string; aoFechar: () => void }) {
  const [c, setC] = useState<{ digitos: 4 | 5; modo: 'preco' | 'peso' }>({ digitos: 4, modo: 'preco' })
  const [ok, setOk] = useState('')
  useEffect(() => { void window.api.invoke('balanca:ler', token).then(setC).catch(() => {}) }, [token])
  const op = (on: boolean): string => `h-11 flex-1 rounded-lg border-2 text-sm font-semibold ${on ? 'border-marinho bg-marinho text-white' : 'border-linha'}`
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-marinho-esc/50 p-6" role="dialog" aria-modal="true" aria-label="Etiqueta da balança" onClick={aoFechar}>
      <div className="cartao w-full max-w-md space-y-4 p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold">Etiqueta da balança</h2>
        <p className="text-sm text-suave">A balança imprime um código que começa com 2. O caixa lê esse código e acha o produto pelo “Código na balança” do cadastro.</p>
        <div><p className="mb-1 text-sm font-semibold">Quantos dígitos tem o código do produto na etiqueta?</p><div className="flex gap-2"><button type="button" className={op(c.digitos === 4)} onClick={() => setC({ ...c, digitos: 4 })}>4 dígitos</button><button type="button" className={op(c.digitos === 5)} onClick={() => setC({ ...c, digitos: 5 })}>5 dígitos</button></div></div>
        <div><p className="mb-1 text-sm font-semibold">A etiqueta traz</p><div className="flex gap-2"><button type="button" className={op(c.modo === 'preco')} onClick={() => setC({ ...c, modo: 'preco' })}>O preço</button><button type="button" className={op(c.modo === 'peso')} onClick={() => setC({ ...c, modo: 'peso' })}>O peso</button></div></div>
        <p className="text-xs text-suave">Se não souber, deixe 4 dígitos e preço (o mais comum nas balanças Toledo e Filizola). Para testar, imprima uma etiqueta e bipe no caixa.</p>
        {ok && <p className="text-sm font-semibold text-ok">{ok}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={aoFechar} className="h-10 rounded-lg px-4 text-sm font-semibold ring-1 ring-linha">Fechar</button><button type="button" onClick={() => void window.api.invoke('balanca:salvar', token, c).then(() => setOk('Salvo.'))} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white">Salvar</button></div>
      </div>
    </div>
  )
}
