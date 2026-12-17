import { useEffect, useState } from 'react'
import { formatarReais, lerReais } from '../../../core/dinheiro'
import type { ProdutoLinha, PromocaoDados, PromocaoLinha, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const SITUACAO: Record<PromocaoLinha['situacao'], [string, string]> = {
  vigente: ['Valendo hoje', 'selo-ok'], agendada: ['Agendada', 'selo-neutro'], encerrada: ['Encerrada', 'selo-neutro'], pausada: ['Pausada', 'selo-neutro'],
}
const dia = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const br = (s: string): string => s.split('-').reverse().join('/')

/** Promoções: preço especial de um produto por período. O caixa aplica sozinho nos dias de validade. */
export function Promocoes({ sessao }: { sessao: SessaoInfo }) {
  const [lista, setLista] = useState<PromocaoLinha[]>([])
  const [produtos, setProdutos] = useState<ProdutoLinha[]>([])
  const [edit, setEdit] = useState<PromocaoDados | null>(null)
  const [precoTxt, setPrecoTxt] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erro, setErro] = useState('')
  const carregar = () => void window.api.invoke('promocoes:listar', sessao.token).then(setLista).catch((e) => setErro(mensagemDe(e)))
  useEffect(() => {
    carregar()
    void window.api.invoke('produtos:listar', sessao.token, {}).then((p) => setProdutos(p.filter((x) => x.ativo)))
  }, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps

  const nova = () => { setEdit({ produtoId: '', precoPromoCentavos: 0, inicio: dia(new Date()), fim: dia(new Date(Date.now() + 6 * 86400000)), ativo: true }); setPrecoTxt(''); setErros({}) }
  const editar = (p: PromocaoLinha) => { setEdit({ id: p.id, produtoId: p.produtoId, precoPromoCentavos: p.precoPromoCentavos, inicio: p.inicio, fim: p.fim, ativo: p.ativo }); setPrecoTxt((p.precoPromoCentavos / 100).toFixed(2).replace('.', ',')); setErros({}) }
  const salvar = async () => {
    if (!edit) return
    const v = lerReais(precoTxt)
    if (!v) { setErros({ preco: 'Informe o preço da promoção.' }); return }
    const r = await window.api.invoke('promocoes:salvar', sessao.token, { ...edit, precoPromoCentavos: v })
    if (!r.ok) { setErros(r.erros); return }
    setEdit(null); carregar()
  }
  const excluir = async (p: PromocaoLinha) => {
    if (!window.confirm(`Excluir a promoção de ${p.produtoNome}?`)) return
    try { await window.api.invoke('promocoes:excluir', sessao.token, p.id); carregar() } catch (e) { setErro(mensagemDe(e)) }
  }
  const prod = produtos.find((p) => p.id === edit?.produtoId)

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">Promoções</h1><p className="mt-1 text-suave">Preço especial por período. O caixa aplica sozinho e mostra o preço antigo riscado.</p></div>
        <button type="button" onClick={nova} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white hover:bg-marinho-esc">+ Nova promoção</button>
      </div>
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      <section className="cartao overflow-hidden">
        <table className="tabela"><thead><tr><th>Produto</th><th className="text-right">Preço normal</th><th className="text-right">Preço promoção</th><th>Período</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id}>
                <td className="font-semibold">{p.produtoNome}</td>
                <td className="text-right tabular-nums text-suave">{formatarReais(p.precoNormalCentavos)}</td>
                <td className="text-right font-bold tabular-nums text-vermelho">{formatarReais(p.precoPromoCentavos)}</td>
                <td>{br(p.inicio)} a {br(p.fim)}</td>
                <td><span className={`selo ${SITUACAO[p.situacao][1]}`}>{SITUACAO[p.situacao][0]}</span></td>
                <td className="space-x-3 text-right"><button type="button" className="font-semibold text-marinho" onClick={() => editar(p)}>Editar</button><button type="button" className="font-semibold text-vermelho" onClick={() => void excluir(p)}>Excluir</button></td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-suave">Nenhuma promoção. Clique em “Nova promoção”.</td></tr>}
          </tbody></table>
      </section>

      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-marinho-esc/50 p-6" role="dialog" aria-modal="true" aria-label="Promoção" onClick={() => setEdit(null)}>
          <div className="cartao w-full max-w-md space-y-3 p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">{edit.id ? 'Editar promoção' : 'Nova promoção'}</h2>
            <label className="block text-sm font-semibold">Produto
              <select className="entrada mt-1" aria-label="Produto da promoção" value={edit.produtoId} onChange={(e) => setEdit({ ...edit, produtoId: e.target.value })}>
                <option value="">Escolha…</option>
                {produtos.map((p) => <option key={p.id} value={p.id}>{p.nome} — {formatarReais(p.precoCentavos)}</option>)}
              </select>
              {erros.produto && <span className="text-xs text-vermelho">{erros.produto}</span>}
            </label>
            <label className="block text-sm font-semibold">Preço da promoção (R$){prod ? <span className="font-normal text-suave"> · normal {formatarReais(prod.precoCentavos)}</span> : null}
              <input className="entrada mt-1" aria-label="Preço da promoção" inputMode="decimal" value={precoTxt} onChange={(e) => setPrecoTxt(e.target.value)} />
              {erros.preco && <span className="text-xs text-vermelho">{erros.preco}</span>}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold">Início<input type="date" className="entrada mt-1" aria-label="Início da promoção" value={edit.inicio} onChange={(e) => setEdit({ ...edit, inicio: e.target.value })} />{erros.inicio && <span className="text-xs text-vermelho">{erros.inicio}</span>}</label>
              <label className="block text-sm font-semibold">Fim<input type="date" className="entrada mt-1" aria-label="Fim da promoção" value={edit.fim} onChange={(e) => setEdit({ ...edit, fim: e.target.value })} />{erros.fim && <span className="text-xs text-vermelho">{erros.fim}</span>}</label>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={edit.ativo} onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })} className="h-4 w-4 accent-[#1E2A6E]" />Promoção ligada</label>
            {erros.geral && <p className="text-sm text-vermelho">{erros.geral}</p>}
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setEdit(null)} className="h-10 rounded-lg px-4 text-sm font-semibold ring-1 ring-linha">Cancelar</button><button type="button" onClick={() => void salvar()} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white">Salvar</button></div>
          </div>
        </div>
      )}
    </div>
  )
}
