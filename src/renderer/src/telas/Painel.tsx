import { useEffect, useState } from 'react'
import { formatarReais } from '../../../core/dinheiro'
import type { PainelDados, SessaoInfo } from '../../../shared/ipc'

const FORMAS: Record<string, [string, string]> = { pix: ['PIX', '#1fa2d6'], dinheiro: ['Dinheiro', '#17845a'], cartao_debito: ['Cartão de débito', '#1e2a6e'], cartao_credito: ['Cartão de crédito', '#c8202f'] }
const DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

function Variacao({ atual, antes }: { atual: number; antes: number }) {
  if (antes <= 0) return <span className="text-xs text-suave">sem período anterior</span>
  const p = ((atual - antes) / antes) * 100
  const sobe = p >= 0
  return <span className={`text-xs font-semibold ${sobe ? 'text-ok' : 'text-vermelho'}`}>{sobe ? '▲' : '▼'} {Math.abs(p).toFixed(1).replace('.', ',')}% <span className="font-normal text-suave">vs. anterior</span></span>
}

function Indicador({ titulo, valor, rodape, cor = '' }: { titulo: string; valor: string; rodape: React.ReactNode; cor?: string }) {
  return (
    <div className="cartao p-4">
      <div className="text-[13px] font-semibold text-suave">{titulo}</div>
      <div className={`mt-1.5 text-[28px] font-bold leading-tight tracking-tight tabular-nums ${cor}`}>{valor}</div>
      <div className="mt-1 text-xs text-suave">{rodape}</div>
    </div>
  )
}

export function Painel({ sessao, alertasEstoque }: { sessao: SessaoInfo; alertasEstoque: number }) {
  const [dias, setDias] = useState(7)
  const [d, setD] = useState<PainelDados | null>(null)
  useEffect(() => {
    const ler = () => void window.api.invoke('painel:dados', sessao.token, dias).then(setD).catch(() => undefined)
    ler()
    const t = setInterval(ler, 30_000)
    return () => clearInterval(t)
  }, [sessao.token, dias])
  if (!d) return null
  const maior = Math.max(1, ...d.porDia.map((x) => x.totalCentavos))
  const totalPag = d.pagamentos.reduce((a, p) => a + p.totalCentavos, 0)
  const ticket = d.vendas ? Math.round(d.faturamentoCentavos / d.vendas) : 0
  const ticketAnt = d.vendasAnterior ? Math.round(d.faturamentoAnteriorCentavos / d.vendasAnterior) : 0
  const hoje = new Date().toISOString().slice(0, 10)
  const verFin = sessao.permissoes.includes('financeiro.ver')
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">Painel</h1>
          <p className="mt-1 text-suave">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })} · comparado com o período anterior</p></div>
        <select aria-label="Período" value={dias} onChange={(e) => setDias(Number(e.target.value))} className="entrada !h-10 !w-auto">
          <option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option>
        </select>
      </div>
      <div className="grid grid-cols-4 gap-4 max-[1100px]:grid-cols-2">
        <Indicador titulo="Faturamento" valor={formatarReais(d.faturamentoCentavos)} rodape={<Variacao atual={d.faturamentoCentavos} antes={d.faturamentoAnteriorCentavos} />} />
        <Indicador titulo="Vendas realizadas" valor={String(d.vendas)} rodape={<Variacao atual={d.vendas} antes={d.vendasAnterior} />} />
        <Indicador titulo="Ticket médio" valor={formatarReais(ticket)} rodape={<Variacao atual={ticket} antes={ticketAnt} />} />
        <Indicador titulo="Produtos vendidos" valor={String(Math.round(d.produtos))} rodape={<Variacao atual={d.produtos} antes={d.produtosAnterior} />} />
        {verFin && <Indicador titulo="Despesas" valor={formatarReais(d.despesasCentavos)} rodape="caixa + lançadas no financeiro" />}
        {verFin && <Indicador titulo="Resultado" valor={formatarReais(d.resultadoCentavos)} cor={d.resultadoCentavos >= 0 ? 'text-ok' : 'text-vermelho'} rodape="faturamento + receitas − despesas" />}
        <Indicador titulo="Alertas de estoque" valor={String(alertasEstoque)} cor={alertasEstoque ? 'text-vermelho' : ''} rodape={alertasEstoque ? 'esgotado ou abaixo do mínimo' : 'tudo em ordem'} />
        <Indicador titulo="Caixas abertos" valor={String(d.caixasAbertos)} rodape={d.caixasAbertos ? 'em operação agora' : 'nenhum caixa aberto'} />
      </div>
      <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-4 max-[1100px]:grid-cols-1">
        <div className="cartao p-5">
          <h2 className="text-[15px] font-bold">Vendas por dia</h2>
          <p className="text-xs text-suave">Faturamento em reais · últimos {d.dias} dias</p>
          <div className="mt-4 flex h-52 items-end gap-2" role="img" aria-label="Gráfico de vendas por dia">
            {d.porDia.map((x) => {
              const dt = new Date(x.data + 'T12:00:00')
              return (
                <div key={x.data} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${x.data.split('-').reverse().join('/')}: ${formatarReais(x.totalCentavos)}`}>
                  <div className="w-full max-w-14 rounded-t-md bg-turquesa" style={{ height: `${x.totalCentavos ? Math.max(3, (x.totalCentavos / maior) * 100) : 0}%`, minHeight: x.totalCentavos ? 3 : 0 }} />
                  <span className={`text-[11px] ${x.data === hoje ? 'font-bold text-tinta' : 'text-suave'}`}>{d.dias > 10 ? dt.getDate() : `${DIA[dt.getDay()]} ${dt.getDate()}`}</span>
                </div>
              )
            })}
          </div>
        </div>
        <div className="cartao p-5">
          <h2 className="text-[15px] font-bold">Formas de pagamento</h2>
          <p className="text-xs text-suave">Valor líquido recebido</p>
          {totalPag === 0 ? <p className="mt-6 text-sm text-suave">Sem vendas neste período.</p> : (
            <>
              <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-fundo">{d.pagamentos.map((p) => <div key={p.forma} style={{ width: `${(p.totalCentavos / totalPag) * 100}%`, background: FORMAS[p.forma]?.[1] }} />)}</div>
              <ul className="mt-4 space-y-3">{d.pagamentos.map((p) => (
                <li key={p.forma} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full" style={{ background: FORMAS[p.forma]?.[1] }} />{FORMAS[p.forma]?.[0] ?? p.forma} <span className="text-suave">{Math.round((p.totalCentavos / totalPag) * 100)}%</span></span><b className="tabular-nums">{formatarReais(p.totalCentavos)}</b></li>
              ))}</ul>
            </>
          )}
        </div>
      </div>
      <div className="cartao p-5">
        <h2 className="text-[15px] font-bold">Produtos mais vendidos</h2>
        {d.maisVendidos.length === 0 ? <p className="mt-3 text-sm text-suave">Sem vendas neste período.</p> : (
          <ul className="mt-3 grid grid-cols-2 gap-x-8 max-[1100px]:grid-cols-1">{d.maisVendidos.map((p, i) => (
            <li key={p.nome + i} className="flex items-center justify-between border-t border-linha py-2.5 text-sm"><span><b className="mr-2 text-suave">{i + 1}</b>{p.nome}</span><b className="tabular-nums">{formatarReais(p.totalCentavos)}</b></li>
          ))}</ul>
        )}
      </div>
    </section>
  )
}
