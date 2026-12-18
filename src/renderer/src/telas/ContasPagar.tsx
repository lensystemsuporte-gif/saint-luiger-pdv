import { useEffect, useState } from 'react'
import { formatarReais, lerReais } from '../../../core/dinheiro'
import type { ContaPagarDados, ContaPagarLinha, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const SITUACAO: Record<ContaPagarLinha['situacao'], [string, string]> = {
  vencida: ['Vencida', 'selo-erro'], vence_hoje: ['Vence hoje', 'selo-neutro'], a_vencer: ['A vencer', 'selo-neutro'], paga: ['Paga', 'selo-ok'],
}
const dia = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const br = (s: string): string => s.split('-').reverse().join('/')

/** Contas a pagar: o que a loja deve e quando vence. Ao pagar, a despesa entra sozinha no Fluxo de caixa. */
export function ContasPagar({ sessao }: { sessao: SessaoInfo }) {
  const [lista, setLista] = useState<ContaPagarLinha[]>([])
  const [edit, setEdit] = useState<ContaPagarDados | null>(null)
  const [valorTxt, setValorTxt] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erro, setErro] = useState('')
  const carregar = () => void window.api.invoke('contas:listar', sessao.token).then(setLista).catch((e) => setErro(mensagemDe(e)))
  useEffect(carregar, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps

  const nova = () => { setEdit({ descricao: '', fornecedor: '', valorCentavos: 0, vencimento: dia(new Date()) }); setValorTxt(''); setErros({}) }
  const editar = (c: ContaPagarLinha) => { setEdit({ id: c.id, descricao: c.descricao, fornecedor: c.fornecedor, valorCentavos: c.valorCentavos, vencimento: c.vencimento }); setValorTxt((c.valorCentavos / 100).toFixed(2).replace('.', ',')); setErros({}) }
  const salvar = async () => {
    if (!edit) return
    const v = lerReais(valorTxt)
    const r = await window.api.invoke('contas:salvar', sessao.token, { ...edit, valorCentavos: v ?? 0 })
    if (!r.ok) { setErros(r.erros); return }
    setEdit(null); carregar()
  }
  const pagar = async (c: ContaPagarLinha) => {
    if (!window.confirm(`Marcar “${c.descricao}” (${formatarReais(c.valorCentavos)}) como paga? A despesa entra no Fluxo de caixa.`)) return
    try { await window.api.invoke('contas:pagar', sessao.token, c.id); carregar() } catch (e) { setErro(mensagemDe(e)) }
  }
  const excluir = async (c: ContaPagarLinha) => {
    if (!window.confirm(`Excluir a conta “${c.descricao}”?`)) return
    try { await window.api.invoke('contas:excluir', sessao.token, c.id); carregar() } catch (e) { setErro(mensagemDe(e)) }
  }
  const soma = (f: (c: ContaPagarLinha) => boolean): number => lista.filter(f).reduce((a, c) => a + c.valorCentavos, 0)

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">Contas a pagar</h1><p className="mt-1 text-suave">Fornecedores, aluguel, luz… Ao marcar como paga, a despesa entra no Fluxo de caixa.</p></div>
        <button type="button" onClick={nova} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white hover:bg-marinho-esc">+ Nova conta</button>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="cartao p-4"><p className="text-sm text-suave">Vencidas</p><p className="text-xl font-bold tabular-nums text-vermelho">{formatarReais(soma((c) => c.situacao === 'vencida'))}</p></div>
        <div className="cartao p-4"><p className="text-sm text-suave">Vencem hoje</p><p className="text-xl font-bold tabular-nums">{formatarReais(soma((c) => c.situacao === 'vence_hoje'))}</p></div>
        <div className="cartao p-4"><p className="text-sm text-suave">A vencer</p><p className="text-xl font-bold tabular-nums">{formatarReais(soma((c) => c.situacao === 'a_vencer'))}</p></div>
      </div>
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      <section className="cartao overflow-hidden">
        <table className="tabela"><thead><tr><th>Conta</th><th>Fornecedor</th><th>Vencimento</th><th className="text-right">Valor</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.descricao}</td>
                <td className="text-suave">{c.fornecedor || '—'}</td>
                <td>{br(c.vencimento)}</td>
                <td className="text-right font-bold tabular-nums">{formatarReais(c.valorCentavos)}</td>
                <td><span className={`selo ${SITUACAO[c.situacao][1]}`}>{SITUACAO[c.situacao][0]}</span></td>
                <td className="space-x-3 text-right">
                  {c.situacao !== 'paga' && <><button type="button" className="font-semibold text-ok" onClick={() => void pagar(c)}>Marcar como paga</button><button type="button" className="font-semibold text-marinho" onClick={() => editar(c)}>Editar</button><button type="button" className="font-semibold text-vermelho" onClick={() => void excluir(c)}>Excluir</button></>}
                </td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-suave">Nenhuma conta. Clique em “Nova conta”.</td></tr>}
          </tbody></table>
      </section>

      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-marinho-esc/50 p-6" role="dialog" aria-modal="true" aria-label="Conta a pagar" onClick={() => setEdit(null)}>
          <div className="cartao w-full max-w-md space-y-3 p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">{edit.id ? 'Editar conta' : 'Nova conta'}</h2>
            <label className="block text-sm font-semibold">O que é
              <input className="entrada mt-1" aria-label="Descrição da conta" value={edit.descricao} onChange={(e) => setEdit({ ...edit, descricao: e.target.value })} />
              {erros.descricao && <span className="text-xs text-vermelho">{erros.descricao}</span>}
            </label>
            <label className="block text-sm font-semibold">Fornecedor (opcional)
              <input className="entrada mt-1" aria-label="Fornecedor" value={edit.fornecedor} onChange={(e) => setEdit({ ...edit, fornecedor: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold">Valor (R$)<input className="entrada mt-1" aria-label="Valor da conta" inputMode="decimal" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} />{erros.valor && <span className="text-xs text-vermelho">{erros.valor}</span>}</label>
              <label className="block text-sm font-semibold">Vencimento<input type="date" className="entrada mt-1" aria-label="Vencimento" value={edit.vencimento} onChange={(e) => setEdit({ ...edit, vencimento: e.target.value })} />{erros.vencimento && <span className="text-xs text-vermelho">{erros.vencimento}</span>}</label>
            </div>
            {erros.geral && <p className="text-sm text-vermelho">{erros.geral}</p>}
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setEdit(null)} className="h-10 rounded-lg px-4 text-sm font-semibold ring-1 ring-linha">Cancelar</button><button type="button" onClick={() => void salvar()} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white">Salvar</button></div>
          </div>
        </div>
      )}
    </div>
  )
}
