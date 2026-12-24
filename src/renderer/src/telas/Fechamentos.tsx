import { useCallback, useEffect, useState } from 'react'
import { formatarReais } from '../../../core/dinheiro'
import { NOME_FORMA } from '../../../core/comprovante'
import type { PainelImpressoras, RelatorioPeriodo, SessaoInfo, TipoPeriodo } from '../../../shared/ipc'
import { mensagemDe } from '../util'
import { Janela } from '../componentes/Janela'

const pad = (n: number): string => String(n).padStart(2, '0')
const hojeYmd = (): string => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const somar = (ymd: string, tipo: TipoPeriodo, n: number): string => {
  const [a, m, d] = ymd.split('-').map(Number)
  const x = tipo === 'mes' ? new Date(a, m - 1 + n, 1) : new Date(a, m - 1, d + (tipo === 'semana' ? 7 * n : n))
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
const br = (ymd: string): string => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`
const titulo = (r: RelatorioPeriodo): string =>
  r.tipo === 'dia' ? br(r.de) : r.tipo === 'semana' ? `${br(r.de)} a ${br(r.ate)}` : new Date(+r.de.slice(0, 4), +r.de.slice(5, 7) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

export function Fechamentos({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const [tipo, setTipo] = useState<TipoPeriodo>('dia')
  const [ref, setRef] = useState(hojeYmd())
  const [r, setR] = useState<RelatorioPeriodo | null>(null)
  const [imp, setImp] = useState<PainelImpressoras | null>(null)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [desfazer, setDesfazer] = useState<number | null>(null)

  const carregar = useCallback(async () => { try { setR(await window.api.invoke('fechamentos:relatorio', token, tipo, ref)); setErro('') } catch (e) { setErro(mensagemDe(e)) } }, [token, tipo, ref])
  useEffect(() => { void carregar() }, [carregar])
  useEffect(() => { void window.api.invoke('impressao:impressoras', token).then(setImp).catch(() => setImp({ nomes: [], atual: null, bobina: 80, produtos: false, modo: 'windows' })) }, [token])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 5000); return () => clearTimeout(t) }, [aviso])

  const imprimir = async () => {
    setErro(''); setAviso('Imprimindo…')
    try { await window.api.invoke('impressao:fechamento', token, tipo, ref); setAviso('Enviado para a impressora.') } catch (e) { setAviso(''); setErro(mensagemDe(e)) }
  }
  const escolher = async (nome: string) => { await window.api.invoke('impressao:definir', token, nome || null); setImp((x) => (x ? { ...x, atual: nome || null } : x)) }
  const trocarBobina = async (mm: 58 | 80) => { try { await window.api.invoke('impressao:bobina', token, mm); setImp((x) => (x ? { ...x, bobina: mm } : x)) } catch (e) { setErro(mensagemDe(e)) } }
  const trocarModo = async (m: 'direta' | 'windows') => { try { await window.api.invoke('impressao:modo', token, m); setImp((x) => (x ? { ...x, modo: m } : x)) } catch (e) { setErro(mensagemDe(e)) } }
  const trocarProdutos = async (sim: boolean) => { try { await window.api.invoke('impressao:produtos', token, sim); setImp((x) => (x ? { ...x, produtos: sim } : x)) } catch (e) { setErro(mensagemDe(e)) } }
  const [contar, setContar] = useState<boolean | null>(null)
  useEffect(() => { void window.api.invoke('caixa:contagem', token).then(setContar).catch(() => setContar(null)) }, [token])
  const trocarContar = async (sim: boolean) => { try { await window.api.invoke('caixa:definirContagem', token, sim); setContar(sim) } catch (e) { setErro(mensagemDe(e)) } }
  const maior = Math.max(1, ...(r?.porOperador.map((o) => o.totalCentavos) ?? [1]))
  const dif = r?.diferencaTotalCentavos ?? 0

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Caixas</h1>
        {imp && (
          <label className="flex items-center gap-2 text-sm text-suave">Impressora
            <select value={imp.atual ?? ''} onChange={(e) => void escolher(e.target.value)} aria-label="Impressora" className="h-10 max-w-60 rounded-lg border border-linha bg-papel px-2 text-sm text-tinta">
              <option value="">Perguntar ao imprimir</option>
              {imp.nomes.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        {imp && (
          <label className="flex items-center gap-2 text-sm text-suave">Modo
            <select value={imp.modo} onChange={(e) => void trocarModo(e.target.value === 'direta' ? 'direta' : 'windows')} aria-label="Modo de impressão" className="h-10 rounded-lg border border-linha bg-papel px-2 text-sm text-tinta">
              <option value="direta">Direto na térmica (gasta menos papel)</option>
              <option value="windows">Pelo Windows</option>
            </select>
          </label>
        )}
        {imp && (
          <label className="flex items-center gap-2 text-sm text-suave">Bobina
            <select value={imp.bobina} onChange={(e) => void trocarBobina(Number(e.target.value) === 58 ? 58 : 80)} aria-label="Largura da bobina" className="h-10 rounded-lg border border-linha bg-papel px-2 text-sm text-tinta">
              <option value={80}>80 mm (larga)</option>
              <option value={58}>58 mm (estreita)</option>
            </select>
          </label>
        )}
        {imp && (
          <label className="flex items-center gap-2 text-sm text-suave" title="Gasta bem mais papel">
            <input type="checkbox" checked={imp.produtos} onChange={(e) => void trocarProdutos(e.target.checked)} className="h-4 w-4 accent-marinho" />
            Imprimir lista de produtos
          </label>
        )}
        {contar !== null && (
          <label className="flex items-center gap-2 text-sm text-suave" title="Desligado: o caixa fecha com o valor do sistema, sem contar">
            <input type="checkbox" checked={contar} onChange={(e) => void trocarContar(e.target.checked)} className="h-4 w-4 accent-marinho" />
            Pedir contagem ao fechar
          </label>
        )}
        <button type="button" onClick={() => void imprimir()} disabled={!r} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white disabled:opacity-50">Imprimir</button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex gap-0.5 rounded-lg border border-linha bg-fundo p-0.5" role="tablist" aria-label="Período">
          {([['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']] as const).map(([id, nome]) => (
            <button key={id} type="button" role="tab" aria-selected={tipo === id} onClick={() => setTipo(id)} className={`h-8 rounded-md px-4 text-[13px] font-semibold ${tipo === id ? 'bg-papel text-tinta shadow-cartao' : 'text-suave'}`}>{nome}</button>
          ))}
        </div>
        <button type="button" aria-label="Período anterior" onClick={() => setRef(somar(ref, tipo, -1))} className="h-9 w-9 rounded-lg border border-linha bg-papel shadow-cartao">‹</button>
        <input type="date" value={ref} max={hojeYmd()} onChange={(e) => e.target.value && setRef(e.target.value)} aria-label="Data de referência" className="h-9 rounded-lg border border-linha bg-papel px-2 text-sm" />
        <button type="button" aria-label="Próximo período" onClick={() => setRef(somar(ref, tipo, 1))} disabled={somar(ref, tipo, 1) > hojeYmd() && tipo === 'dia'} className="h-9 w-9 rounded-lg border border-linha bg-papel shadow-cartao disabled:opacity-40">›</button>
        {r && <b className="ml-1 capitalize">{titulo(r)}</b>}
      </div>
      {aviso && <p role="status" className="rounded-lg bg-marinho-cl px-4 py-2 text-sm font-medium text-marinho">{aviso}</p>}
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}

      {r && (
        <>
          <div className="grid grid-cols-4 gap-3 max-[1000px]:grid-cols-2">
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Total vendido</div><div className="mt-1 text-2xl font-bold tabular-nums">{formatarReais(r.totalCentavos)}</div></div>
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Vendas</div><div className="mt-1 text-2xl font-bold tabular-nums">{r.vendas}</div>{r.canceladas > 0 && <div className="text-xs text-vermelho">{r.canceladas} cancelada(s)</div>}</div>
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Ticket médio</div><div className="mt-1 text-2xl font-bold tabular-nums">{formatarReais(r.ticketMedioCentavos)}</div></div>
            <div className="cartao p-4"><div className="text-xs font-semibold text-suave">Diferença dos caixas</div><div className={`mt-1 text-2xl font-bold tabular-nums ${dif === 0 ? 'text-ok' : 'text-vermelho'}`}>{dif === 0 ? 'Bateu' : `${dif > 0 ? '+' : '−'} ${formatarReais(Math.abs(dif))}`}</div></div>
          </div>

          <div className="grid grid-cols-2 gap-4 max-[1000px]:grid-cols-1">
            <section className="cartao p-5">
              <h2 className="mb-3 text-[15px] font-bold">Formas de pagamento</h2>
              {Object.keys(r.porForma).length === 0 && <p className="text-sm text-suave">Sem vendas neste período.</p>}
              <dl className="space-y-1.5 text-sm">{Object.entries(r.porForma).map(([f, v]) => <div key={f} className="flex justify-between"><dt>{NOME_FORMA[f] ?? f}</dt><dd className="font-semibold tabular-nums">{formatarReais(v)}</dd></div>)}</dl>
              {(r.descontosCentavos > 0 || r.sangriaCentavos > 0 || r.despesaCentavos > 0 || r.suprimentoCentavos > 0) && (
                <dl className="mt-4 space-y-1.5 border-t border-linha pt-3 text-sm text-suave">
                  {r.descontosCentavos > 0 && <div className="flex justify-between"><dt>Descontos dados</dt><dd className="tabular-nums">{formatarReais(r.descontosCentavos)}</dd></div>}
                  {r.suprimentoCentavos > 0 && <div className="flex justify-between"><dt>Suprimentos</dt><dd className="tabular-nums">+ {formatarReais(r.suprimentoCentavos)}</dd></div>}
                  {r.sangriaCentavos > 0 && <div className="flex justify-between"><dt>Sangrias</dt><dd className="tabular-nums">− {formatarReais(r.sangriaCentavos)}</dd></div>}
                  {r.despesaCentavos > 0 && <div className="flex justify-between"><dt>Despesas</dt><dd className="tabular-nums">− {formatarReais(r.despesaCentavos)}</dd></div>}
                </dl>
              )}
            </section>
            <section className="cartao p-5">
              <h2 className="mb-3 text-[15px] font-bold">Vendas por funcionário</h2>
              {r.porOperador.length === 0 && <p className="text-sm text-suave">Sem vendas neste período.</p>}
              <ol className="space-y-3">
                {r.porOperador.map((o, i) => (
                  <li key={o.usuarioId}>
                    <div className="flex justify-between text-sm"><span><b className="mr-1.5 text-suave">{i + 1}º</b>{o.nome} <small className="text-suave">· {o.vendas} venda(s)</small></span><b className="tabular-nums">{formatarReais(o.totalCentavos)}</b></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-fundo"><div className="h-full rounded-full bg-turquesa" style={{ width: `${Math.max(3, (o.totalCentavos / maior) * 100)}%` }} /></div>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {tipo !== 'dia' && r.porDia.length > 0 && (
            <section className="cartao overflow-hidden">
              <table className="tabela"><thead><tr><th>Dia</th><th className="text-right">Vendas</th><th className="text-right">Total</th></tr></thead>
                <tbody>{r.porDia.map((d) => <tr key={d.dia}><td>{br(d.dia)}</td><td className="text-right tabular-nums">{d.vendas}</td><td className="text-right font-semibold tabular-nums">{formatarReais(d.totalCentavos)}</td></tr>)}</tbody></table>
            </section>
          )}

          <section className="cartao overflow-hidden">
            <table className="tabela"><thead><tr><th>Caixa</th><th>Operador</th><th>Abertura</th><th>Fechamento</th><th className="text-right">Esperado</th><th className="text-right">Contado</th><th className="text-right">Diferença</th><th /></tr></thead>
              <tbody>
                {r.caixas.map((c) => (
                  <tr key={c.numero}>
                    <td className="font-semibold">nº {c.numero}</td><td>{c.operador}</td>
                    <td className="text-sm text-suave">{new Date(c.abertaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td className="text-sm text-suave">{c.fechadaEm ? new Date(c.fechadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : <span className="selo selo-aviso">aberto</span>}</td>
                    <td className="text-right tabular-nums">{c.esperadoCentavos === null ? '—' : formatarReais(c.esperadoCentavos)}</td>
                    <td className="text-right tabular-nums">{c.contadoCentavos === null ? '—' : formatarReais(c.contadoCentavos)}</td>
                    <td className={`text-right font-semibold tabular-nums ${c.diferencaCentavos ? 'text-vermelho' : ''}`}>{c.diferencaCentavos === null ? '—' : c.diferencaCentavos === 0 ? 'bateu' : `${c.diferencaCentavos > 0 ? '+' : '−'} ${formatarReais(Math.abs(c.diferencaCentavos))}`}</td>
                    <td className="text-right">{c.fechadaEm && <button type="button" onClick={() => setDesfazer(c.numero)} className="rounded-md px-2 py-1 text-xs font-semibold text-vermelho hover:bg-vermelho/10">Desfazer fechamento</button>}</td>
                  </tr>
                ))}
                {r.caixas.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-suave">Nenhum caixa aberto neste período.</td></tr>}
              </tbody></table>
          </section>
        </>
      )}
      {desfazer !== null && <DesfazerFechamento token={token} numero={desfazer} aoFechar={() => setDesfazer(null)} aoFeito={() => { setDesfazer(null); setAviso(`Fechamento do caixa nº ${desfazer} desfeito. Abra o PDV para contar e fechar de novo.`); void carregar() }} />}
    </div>
  )
}

function DesfazerFechamento({ token, numero, aoFechar, aoFeito }: { token: string; numero: number; aoFechar: () => void; aoFeito: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [pin, setPin] = useState('')
  const [precisaPin, setPrecisaPin] = useState(false)
  const [erro, setErro] = useState('')
  useEffect(() => { void window.api.invoke('autorizacao:necessaria', token, 'caixa.reabrir').then(setPrecisaPin) }, [token])
  const confirmar = async () => {
    setErro('')
    try { await window.api.invoke('caixa:reabrir', token, numero, motivo, precisaPin ? pin : undefined); aoFeito() } catch (e) { setErro(mensagemDe(e)) }
  }
  const campo = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 text-tinta'
  return (
    <Janela titulo={`Desfazer fechamento do caixa nº ${numero}`} aoFechar={aoFechar}>
      <form onSubmit={(e) => { e.preventDefault(); void confirmar() }} className="space-y-3">
        <p className="text-sm text-suave">O caixa volta a ficar <b>aberto</b> para contar e fechar de novo. As vendas não são apagadas, e o fechamento errado fica registrado.</p>
        <label className="block"><span className="mb-1 block text-sm font-semibold">Motivo</span><input autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo" placeholder="Ex.: digitei o valor errado" className={campo} /></label>
        {precisaPin && <label className="block"><span className="mb-1 block text-sm font-semibold">PIN do gerente</span><input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} type="password" inputMode="numeric" autoComplete="off" aria-label="PIN do gerente" className={campo} /></label>}
        {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
        <button type="submit" className="h-12 w-full rounded-lg bg-vermelho font-bold text-white">Desfazer fechamento</button>
      </form>
    </Janela>
  )
}
