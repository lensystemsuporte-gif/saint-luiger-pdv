import { useEffect, useRef, useState } from 'react'
import { lerReais } from '../../../core/dinheiro'
import { lerQuantidade } from '../../../core/vendas'
import type { CategoriaLinha, ProdutoLinha } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const caixa = 'h-11 w-full rounded-xl border-2 border-linha bg-papel px-3 text-[15px] outline-none focus:border-marinho'
const rot = 'mb-1 block text-xs font-bold text-suave'

/**
 * Cadastro relâmpago: uma linha no topo da tela de Produtos.
 * Bipa o código → nome → preço → Enter. Salva, e o cursor volta para o código.
 * Categoria, unidade e custo ficam iguais aos do produto anterior.
 */
export function CadastroRelampago({ token, categorias, produtos, verCusto, podePreco, aoCriar, aoAbrirExistente }: {
  token: string; categorias: CategoriaLinha[]; produtos: ProdutoLinha[]; verCusto: boolean; podePreco: boolean
  aoCriar: (id: string) => Promise<void>; aoAbrirExistente: (p: ProdutoLinha) => void
}) {
  const [codigo, setCodigo] = useState('')
  const [nome, setNome] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [unidade, setUnidade] = useState<'UN' | 'KG'>('UN')
  const [preco, setPreco] = useState('')
  const [custo, setCusto] = useState('')
  const [estoque, setEstoque] = useState('')
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [existe, setExiste] = useState<ProdutoLinha | null>(null)
  const [salvando, setSalvando] = useState(false)
  const rCod = useRef<HTMLInputElement>(null)
  const rNome = useRef<HTMLInputElement>(null)
  useEffect(() => { rCod.current?.focus() }, [])

  const conferirCodigo = (c: string): boolean => {
    const t = c.trim()
    const p = t ? produtos.find((x) => x.codigos.includes(t)) : undefined
    setExiste(p ?? null)
    return !p
  }
  const salvar = async () => {
    setErro(''); setOk('')
    const c = codigo.trim()
    if (c && !/^\d{3,14}$/.test(c)) { setErro('Código de barras só com números (3 a 14).'); rCod.current?.focus(); return }
    if (!conferirCodigo(c)) return
    if (nome.trim().length < 2) { setErro('Digite o nome do produto.'); rNome.current?.focus(); return }
    const p = lerReais(preco)
    if (!p || p <= 0) { setErro('Digite o preço (ex.: 24,90).'); return }
    const cu = custo.trim() === '' ? 0 : lerReais(custo)
    if (cu === null) { setErro('Custo inválido (ex.: 14,50).'); return }
    const est = estoque.trim() === '' ? undefined : estoque.trim() === '0' ? 0 : lerQuantidade(estoque, unidade)
    if (est === null) { setErro(unidade === 'UN' ? 'Estoque em unidades inteiras (ex.: 10).' : 'Estoque em kg (ex.: 2,5).'); return }
    setSalvando(true)
    try {
      const r = await window.api.invoke('produtos:salvar', token, { nome: nome.trim(), categoriaId: categoriaId || null, unidade, precoCentavos: p, custoCentavos: verCusto ? cu : 0, fornecedor: '', ativo: true, codigos: c ? [c] : [], estoqueMilli: est })
      if (!r.ok) { setErro(Object.values(r.erros)[0] ?? 'Não deu para salvar.'); setSalvando(false); return }
      setOk(`✓ ${nome.trim()} cadastrado.`)
      setCodigo(''); setNome(''); setPreco(''); setEstoque(''); setExiste(null)
      await aoCriar(r.id)
      rCod.current?.focus()
    } catch (e) { setErro(mensagemDe(e)) }
    setSalvando(false)
  }

  if (!podePreco) return null
  return (
    <form onSubmit={(e) => { e.preventDefault(); void salvar() }} className="cartao border-2 border-marinho/25 p-4" aria-label="Cadastro relâmpago">
      <div className={`grid items-end gap-2.5 ${verCusto ? 'grid-cols-[1.3fr_2.1fr_1.3fr_.8fr_1fr_1fr_.9fr_auto]' : 'grid-cols-[1.3fr_2.4fr_1.3fr_.8fr_1fr_.9fr_auto]'}`}>
        <label className="block"><span className={rot}>Código de barras</span>
          <input ref={rCod} value={codigo} onChange={(e) => { setCodigo(e.target.value.replace(/\D/g, '')); setExiste(null); setErro('') }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (conferirCodigo(codigo)) rNome.current?.focus() } }}
            inputMode="numeric" placeholder="Bipe (ou deixe vazio)" aria-label="Código de barras do novo produto" className={caixa} /></label>
        <label className="block"><span className={rot}>Nome</span><input ref={rNome} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder="Ex.: 2L Napolitano" aria-label="Nome do novo produto" className={caixa} /></label>
        <label className="block"><span className={rot}>Categoria</span>
          <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} aria-label="Categoria do novo produto" className={caixa}>
            <option value="">Sem categoria</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select></label>
        <label className="block"><span className={rot}>Vende por</span>
          <select value={unidade} onChange={(e) => setUnidade(e.target.value === 'KG' ? 'KG' : 'UN')} aria-label="Unidade do novo produto" className={caixa}><option value="UN">UN</option><option value="KG">KG</option></select></label>
        <label className="block"><span className={rot}>Preço{unidade === 'KG' ? ' do kg' : ''}</span><input value={preco} onChange={(e) => setPreco(e.target.value)} inputMode="decimal" placeholder="0,00" aria-label="Preço do novo produto" className={caixa} /></label>
        {verCusto && <label className="block"><span className={rot}>Custo</span><input value={custo} onChange={(e) => setCusto(e.target.value)} inputMode="decimal" placeholder="opcional" aria-label="Custo do novo produto" className={caixa} /></label>}
        <label className="block"><span className={rot}>Estoque</span><input value={estoque} onChange={(e) => setEstoque(e.target.value)} inputMode="decimal" placeholder="opcional" aria-label="Estoque do novo produto" className={caixa} /></label>
        <button type="submit" disabled={salvando} className="h-11 rounded-xl bg-marinho px-4 font-bold text-white hover:bg-marinho-esc disabled:opacity-50">+ <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px]">Enter</span></button>
      </div>
      <div className="mt-2 min-h-5 text-sm">
        {existe ? <span className="font-semibold text-aviso">Esse código já é do produto <b>{existe.nome}</b>. <button type="button" onClick={() => { aoAbrirExistente(existe); setCodigo(''); setExiste(null) }} className="underline">Abrir para editar</button></span>
          : erro ? <span role="alert" className="font-semibold text-vermelho">{erro}</span>
          : ok ? <span className="font-semibold text-ok">{ok} Bipe o próximo.</span>
          : <span className="text-suave">Bipe o código → digite nome e preço → <b>Enter</b>. Categoria, unidade e custo repetem para o próximo. Foto e detalhes: clique no produto na lista.</span>}
      </div>
    </form>
  )
}
