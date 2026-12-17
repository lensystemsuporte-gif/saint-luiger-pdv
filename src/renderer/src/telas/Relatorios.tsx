import { useEffect, useState } from 'react'
import { formatarReais } from '../../../core/dinheiro'
import type { RelatorioVendas, SessaoInfo, TipoPeriodo } from '../../../shared/ipc'
import { SeletorPeriodo, hojeYmd, tituloPeriodo } from '../componentes/Periodo'
import { mensagemDe } from '../util'

const qtd = (milli: number, un: 'UN' | 'KG'): string => (un === 'KG' ? `${(milli / 1000).toFixed(3).replace('.', ',')} kg` : String(milli / 1000))

export function Relatorios({ sessao }: { sessao: SessaoInfo }) {
  const [tipo, setTipo] = useState<TipoPeriodo>('dia')
  const [ref, setRef] = useState(hojeYmd())
  const [r, setR] = useState<RelatorioVendas | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => { void window.api.invoke('relatorios:vendas', sessao.token, tipo, ref).then((x) => { setR(x); setErro('') }).catch((e) => setErro(mensagemDe(e))) }, [sessao.token, tipo, ref])
  const maiorHora = Math.max(1, ...(r?.porHora.map((h) => h.totalCentavos) ?? [1]))
  const maiorCat = Math.max(1, ...(r?.porCategoria.map((c) => c.totalCentavos) ?? [1]))
  const mostrarLucro = sessao.permissoes.includes('financeiro.ver')

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <h1 className="text-2xl font-bold tracking-tight">Relatórios de vendas</h1>
      <SeletorPeriodo tipo={tipo} ref={ref} titulo={r ? tituloPeriodo(r.tipo, r.de, r.ate) : undefined} aoTipo={setTipo} aoRef={setRef} />
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      {r && (
        <>
          <div className="grid grid-cols-3 gap-3 max-[1000px]:grid-cols-1">
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Total vendido</div><div className="mt-1 text-2xl font-bold tabular-nums">{formatarReais(r.totalCentavos)}</div></div>
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Vendas</div><div className="mt-1 text-2xl font-bold tabular-nums">{r.vendas}</div></div>
            {mostrarLucro && <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Lucro estimado</div><div className="mt-1 text-2xl font-bold tabular-nums text-ok">{formatarReais(r.lucroCentavos)}</div><div className="text-xs text-suave">preço − custo cadastrado</div></div>}
          </div>
          <div className="grid grid-cols-2 gap-4 max-[1000px]:grid-cols-1">
            <section className="cartao p-5">
              <h2 className="mb-3 text-[15px] font-bold">Vendas por categoria</h2>
              {r.porCategoria.length === 0 && <p className="text-sm text-suave">Sem vendas neste período.</p>}
              <ul className="space-y-3">{r.porCategoria.map((c) => (
                <li key={c.nome}><div className="flex justify-between text-sm"><span>{c.nome}</span><b className="tabular-nums">{formatarReais(c.totalCentavos)}</b></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-fundo"><div className="h-full rounded-full bg-marinho" style={{ width: `${Math.max(3, (c.totalCentavos / maiorCat) * 100)}%` }} /></div></li>
              ))}</ul>
            </section>
            <section className="cartao p-5">
              <h2 className="mb-3 text-[15px] font-bold">Vendas por hora</h2>
              {r.porHora.length === 0 && <p className="text-sm text-suave">Sem vendas neste período.</p>}
              <ul className="space-y-2">{r.porHora.map((h) => (
                <li key={h.hora} className="flex items-center gap-3 text-sm"><span className="w-12 tabular-nums text-suave">{String(h.hora).padStart(2, '0')}h</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-fundo"><div className="h-full rounded-full bg-turquesa" style={{ width: `${Math.max(3, (h.totalCentavos / maiorHora) * 100)}%` }} /></div>
                  <span className="w-28 text-right tabular-nums">{formatarReais(h.totalCentavos)}</span><span className="w-16 text-right text-xs text-suave">{h.vendas} venda(s)</span></li>
              ))}</ul>
            </section>
          </div>
          <section className="cartao overflow-hidden">
            <h2 className="px-5 pt-4 text-[15px] font-bold">Produtos mais vendidos</h2>
            <table className="tabela"><thead><tr><th>#</th><th>Produto</th><th className="text-right">Quantidade</th><th className="text-right">Total</th>{mostrarLucro && <th className="text-right">Lucro</th>}</tr></thead>
              <tbody>
                {r.produtos.map((p, i) => <tr key={p.produtoId}><td className="text-suave">{i + 1}</td><td className="font-medium">{p.nome}</td><td className="text-right tabular-nums">{qtd(p.qtdMilli, p.unidade)}</td><td className="text-right font-semibold tabular-nums">{formatarReais(p.totalCentavos)}</td>{mostrarLucro && <td className="text-right tabular-nums">{formatarReais(p.lucroCentavos)}</td>}</tr>)}
                {r.produtos.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-suave">Sem vendas neste período.</td></tr>}
              </tbody></table>
          </section>
        </>
      )}
    </div>
  )
}
