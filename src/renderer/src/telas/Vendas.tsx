import { useEffect, useMemo, useState } from 'react'
import { formatarReais } from '../../../core/dinheiro'
import type { SessaoInfo, TipoPeriodo, VendaDetalhe, VendaHistorico } from '../../../shared/ipc'
import { SeletorPeriodo, hojeYmd, tituloPeriodo } from '../componentes/Periodo'
import { mensagemDe } from '../util'

const FORMA: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'PIX', cartao_debito: 'Débito', cartao_credito: 'Crédito' }
const hora = (iso: string): string => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const qtd = (milli: number, un: 'UN' | 'KG'): string => (un === 'KG' ? `${(milli / 1000).toFixed(3).replace('.', ',')} kg` : String(milli / 1000))

/** Histórico de vendas da loja (consulta). Para cancelar, use o PDV com o caixa aberto: assim o estoque e o caixa continuam certos. */
export function Vendas({ sessao }: { sessao: SessaoInfo }) {
  const [tipo, setTipo] = useState<TipoPeriodo>('dia')
  const [ref, setRef] = useState(hojeYmd())
  const [lista, setLista] = useState<VendaHistorico[]>([])
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'todas' | 'concluida' | 'cancelada'>('todas')
  const [aberta, setAberta] = useState<VendaDetalhe | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => { void window.api.invoke('vendas:historico', sessao.token, tipo, ref).then((x) => { setLista(x); setErro('') }).catch((e) => setErro(mensagemDe(e))) }, [sessao.token, tipo, ref])
  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return lista.filter((v) => (filtro === 'todas' || v.status === filtro) && (!b || String(v.numero).includes(b) || v.operadorNome.toLowerCase().includes(b)))
  }, [lista, busca, filtro])
  const total = visiveis.filter((v) => v.status === 'concluida').reduce((a, v) => a + v.totalCentavos, 0)
  const abrir = (id: string) => void window.api.invoke('vendas:detalhe', sessao.token, id).then(setAberta).catch((e) => setErro(mensagemDe(e)))

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <h1 className="text-2xl font-bold tracking-tight">Vendas</h1>
      <SeletorPeriodo tipo={tipo} ref={ref} titulo={tituloPeriodo(tipo, ref, ref)} aoTipo={setTipo} aoRef={setRef} />
      <div className="flex flex-wrap items-center gap-3">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por número da venda ou operador" aria-label="Buscar venda" className="entrada !h-10 !w-80" />
        <div className="flex gap-1 rounded-xl bg-papel p-1 ring-1 ring-linha" role="tablist" aria-label="Situação">
          {([['todas', 'Todas'], ['concluida', 'Concluídas'], ['cancelada', 'Canceladas']] as const).map(([k, n]) => (
            <button key={k} type="button" role="tab" aria-selected={filtro === k} onClick={() => setFiltro(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${filtro === k ? 'bg-marinho text-white' : 'text-suave hover:bg-fundo'}`}>{n}</button>
          ))}
        </div>
        <span className="ml-auto text-sm text-suave">{visiveis.length} venda(s) · concluídas somam <b className="text-tinta">{formatarReais(total)}</b></span>
      </div>
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      <section className="cartao overflow-hidden">
        <table className="tabela">
          <thead><tr><th>Nº</th><th>Data e hora</th><th>Operador</th><th>Pagamento</th><th className="text-right">Itens</th><th className="text-right">Total</th><th>Situação</th></tr></thead>
          <tbody>
            {visiveis.map((v) => (
              <tr key={v.id} onClick={() => abrir(v.id)} className="cursor-pointer">
                <td className="font-semibold tabular-nums">{v.numero}</td><td>{hora(v.criadaEm)}</td><td>{v.operadorNome}</td>
                <td>{v.formas.map((f) => FORMA[f] ?? f).join(' + ') || '—'}</td><td className="text-right tabular-nums">{v.qtdItens}</td>
                <td className={`text-right font-semibold tabular-nums ${v.status === 'cancelada' ? 'text-suave line-through' : ''}`}>{formatarReais(v.totalCentavos)}</td>
                <td>{v.status === 'cancelada' ? <span className="selo selo-erro">Cancelada</span> : <span className="selo selo-ok">Concluída</span>}</td>
              </tr>
            ))}
            {visiveis.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-suave">Nenhuma venda neste período.</td></tr>}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-suave">Para cancelar uma venda, use o botão “F8 Cancelar venda” no PDV, com o caixa aberto. Isso devolve o estoque e corrige o caixa.</p>

      {aberta && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-marinho-esc/50 p-6" role="dialog" aria-modal="true" aria-label={`Venda ${aberta.numero}`} onClick={() => setAberta(null)}>
          <div className="cartao w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div><h2 className="text-xl font-bold">Venda {aberta.numero}</h2><p className="text-sm text-suave">{hora(aberta.criadaEm)} · {aberta.operadorNome}</p></div>
              <button type="button" onClick={() => setAberta(null)} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-lg text-suave hover:bg-fundo">×</button>
            </div>
            {aberta.status === 'cancelada' && <p className="mt-3 rounded-lg bg-vermelho/10 px-3 py-2 text-sm text-vermelho"><b>Cancelada</b>{aberta.canceladaEm ? ` em ${hora(aberta.canceladaEm)}` : ''}. Motivo: {aberta.motivoCancelamento ?? '—'}</p>}
            <ul className="mt-4 divide-y divide-linha text-sm">
              {aberta.itens.map((i, k) => <li key={k} className="flex justify-between gap-3 py-2"><span>{qtd(i.qtdMilli, i.unidade)} × {i.nome}<small className="block text-suave">{formatarReais(i.precoCentavos)}{i.unidade === 'KG' ? '/kg' : ''}</small></span><b className="tabular-nums">{formatarReais(i.totalCentavos)}</b></li>)}
            </ul>
            <div className="mt-3 space-y-1 border-t border-linha pt-3 text-sm">
              {aberta.descontoCentavos > 0 && <div className="flex justify-between text-suave"><span>Desconto</span><span>− {formatarReais(aberta.descontoCentavos)}</span></div>}
              <div className="flex justify-between text-lg font-bold"><span>Total</span><span className="tabular-nums">{formatarReais(aberta.totalCentavos)}</span></div>
              {aberta.pagamentos.map((p, k) => <div key={k} className="flex justify-between text-suave"><span>{FORMA[p.forma] ?? p.forma}</span><span className="tabular-nums">{formatarReais(p.valorCentavos)}</span></div>)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
