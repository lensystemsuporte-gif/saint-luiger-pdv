import { useCallback, useEffect, useState } from 'react'
import { formatarReais, lerReais } from '../../../core/dinheiro'
import type { LancamentoLinha, ResumoFinanceiro, SessaoInfo, TipoPeriodo } from '../../../shared/ipc'
import { Janela } from '../componentes/Janela'
import { SeletorPeriodo, dataBr, hojeYmd, tituloPeriodo } from '../componentes/Periodo'
import { mensagemDe } from '../util'

const entrada = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 text-base outline-none focus:border-marinho'
const SUGESTOES = ['Aluguel', 'Energia', 'Água', 'Internet', 'Salários', 'Fornecedor', 'Manutenção', 'Impostos', 'Outras']

export function Financeiro({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const podeLancar = sessao.permissoes.includes('financeiro.lancar')
  const [tipo, setTipo] = useState<TipoPeriodo>('mes')
  const [ref, setRef] = useState(hojeYmd())
  const [r, setR] = useState<ResumoFinanceiro | null>(null)
  const [erro, setErro] = useState('')
  const [editando, setEditando] = useState<Partial<LancamentoLinha> | null>(null)
  const carregar = useCallback(async () => { try { setR(await window.api.invoke('financeiro:resumo', token, tipo, ref)); setErro('') } catch (e) { setErro(mensagemDe(e)) } }, [token, tipo, ref])
  useEffect(() => { void carregar() }, [carregar])
  const excluir = async (l: LancamentoLinha) => { try { await window.api.invoke('financeiro:excluir', token, l.id); await carregar() } catch (e) { setErro(mensagemDe(e)) } }
  const res = r?.resultadoCentavos ?? 0

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Fluxo de caixa</h1>
        {podeLancar && <button type="button" onClick={() => setEditando({ tipo: 'despesa', data: hojeYmd() })} className="h-10 rounded-lg bg-vermelho px-4 text-sm font-semibold text-white hover:bg-vermelho-esc">+ Lançar</button>}
      </div>
      <SeletorPeriodo tipo={tipo} ref={ref} titulo={r ? tituloPeriodo(r.tipo, r.de, r.ate) : undefined} aoTipo={setTipo} aoRef={setRef} />
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      {r && (
        <>
          <div className="grid grid-cols-4 gap-3 max-[1000px]:grid-cols-2">
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Vendas</div><div className="mt-1 text-2xl font-bold tabular-nums">{formatarReais(r.vendasCentavos)}</div></div>
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Custo dos produtos vendidos</div><div className="mt-1 text-2xl font-bold tabular-nums">{formatarReais(r.custoCentavos)}</div></div>
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Despesas</div><div className="mt-1 text-2xl font-bold tabular-nums">{formatarReais(r.despesasCaixaCentavos + r.despesasLancadasCentavos)}</div></div>
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Resultado</div><div className={`mt-1 text-2xl font-bold tabular-nums ${res >= 0 ? 'text-ok' : 'text-vermelho'}`}>{res < 0 ? '− ' : ''}{formatarReais(Math.abs(res))}</div></div>
          </div>
          <p className="text-xs text-suave">Resultado = vendas − custo dos produtos + outras receitas − despesas (as do caixa e as lançadas aqui). O custo vem do cadastro do produto no momento da venda.</p>
          <div className="grid grid-cols-[2fr_3fr] gap-4 max-[1000px]:grid-cols-1">
            <section className="cartao p-5">
              <h2 className="mb-3 text-[15px] font-bold">Despesas por categoria</h2>
              {r.despesasPorCategoria.length === 0 && <p className="text-sm text-suave">Nenhuma despesa no período.</p>}
              <dl className="space-y-1.5 text-sm">{r.despesasPorCategoria.map((d) => <div key={d.categoria} className="flex justify-between"><dt>{d.categoria}</dt><dd className="font-semibold tabular-nums">{formatarReais(d.valorCentavos)}</dd></div>)}</dl>
            </section>
            <section className="cartao overflow-hidden">
              <h2 className="px-5 pt-4 text-[15px] font-bold">Lançamentos</h2>
              <table className="tabela"><thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th className="text-right">Valor</th><th /></tr></thead>
                <tbody>
                  {r.lancamentos.map((l) => (
                    <tr key={l.id}><td>{dataBr(l.data)}</td><td>{l.categoria}</td><td className="text-sm text-suave">{l.descricao}</td>
                      <td className={`text-right font-semibold tabular-nums ${l.tipo === 'receita' ? 'text-ok' : ''}`}>{l.tipo === 'receita' ? '+ ' : '− '}{formatarReais(l.valorCentavos)}</td>
                      <td className="text-right">{podeLancar && <><button type="button" onClick={() => setEditando(l)} className="mr-2 text-sm font-semibold text-marinho">Editar</button><button type="button" onClick={() => void excluir(l)} className="text-sm font-semibold text-vermelho">Excluir</button></>}</td></tr>
                  ))}
                  {r.lancamentos.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-suave">Nenhum lançamento no período.{podeLancar && ' Use “+ Lançar” para registrar aluguel, energia, salários…'}</td></tr>}
                </tbody></table>
            </section>
          </div>
        </>
      )}
      {editando && <FormLancamento inicial={editando} token={token} aoFechar={async (salvou) => { setEditando(null); if (salvou) await carregar() }} />}
    </div>
  )
}

function FormLancamento({ inicial, token, aoFechar }: { inicial: Partial<LancamentoLinha>; token: string; aoFechar: (salvou: boolean) => void }) {
  const [tipo, setTipo] = useState<'receita' | 'despesa'>(inicial.tipo ?? 'despesa')
  const [categoria, setCategoria] = useState(inicial.categoria ?? '')
  const [descricao, setDescricao] = useState(inicial.descricao ?? '')
  const [valor, setValor] = useState(inicial.valorCentavos ? (inicial.valorCentavos / 100).toFixed(2).replace('.', ',') : '')
  const [data, setData] = useState(inicial.data ?? hojeYmd())
  const [erro, setErro] = useState('')
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault()
    const c = lerReais(valor)
    if (c === null || c <= 0) { setErro('Informe um valor maior que zero.'); return }
    try {
      const r = await window.api.invoke('financeiro:salvar', token, { id: inicial.id, tipo, categoria, descricao, valorCentavos: c, data })
      if (r.ok) aoFechar(true); else setErro(Object.values(r.erros)[0])
    } catch (x) { setErro(mensagemDe(x)) }
  }
  return (
    <Janela titulo={inicial.id ? 'Editar lançamento' : 'Novo lançamento'} aoFechar={() => aoFechar(false)}>
      <form onSubmit={(e) => void salvar(e)} className="space-y-3">
        <div className="inline-flex gap-0.5 rounded-lg border border-linha bg-fundo p-0.5" role="radiogroup" aria-label="Tipo">
          {(['despesa', 'receita'] as const).map((t) => <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)} className={`h-8 rounded-md px-4 text-[13px] font-semibold ${tipo === t ? 'bg-papel shadow-cartao' : 'text-suave'}`}>{t === 'despesa' ? 'Despesa' : 'Receita'}</button>)}
        </div>
        <label className="block text-sm font-semibold">Categoria<input className={entrada} list="cats-fin" value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ex.: Aluguel" /></label>
        <datalist id="cats-fin">{SUGESTOES.map((s) => <option key={s} value={s} />)}</datalist>
        <label className="block text-sm font-semibold">Descrição (opcional)<input className={entrada} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Valor (R$)<input className={entrada} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" /></label>
          <label className="block text-sm font-semibold">Data<input type="date" className={entrada} value={data} max={hojeYmd()} onChange={(e) => setData(e.target.value)} /></label>
        </div>
        {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={() => aoFechar(false)} className="h-11 rounded-lg border border-linha px-4 font-semibold">Cancelar</button><button type="submit" className="h-11 rounded-lg bg-marinho px-5 font-bold text-white">Salvar</button></div>
      </form>
    </Janela>
  )
}
