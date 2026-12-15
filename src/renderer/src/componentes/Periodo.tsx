import type { TipoPeriodo } from '../../../shared/ipc'

const pad = (n: number): string => String(n).padStart(2, '0')
export const hojeYmd = (): string => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const somarPeriodo = (ymd: string, tipo: TipoPeriodo, n: number): string => {
  const [a, m, d] = ymd.split('-').map(Number)
  const x = tipo === 'mes' ? new Date(a, m - 1 + n, 1) : new Date(a, m - 1, d + (tipo === 'semana' ? 7 * n : n))
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
export const dataBr = (ymd: string): string => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`
export const tituloPeriodo = (tipo: TipoPeriodo, de: string, ate: string): string =>
  tipo === 'dia' ? dataBr(de) : tipo === 'semana' ? `${dataBr(de)} a ${dataBr(ate)}` : new Date(+de.slice(0, 4), +de.slice(5, 7) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

/** Abas Dia/Semana/Mês + navegação de data, usadas nas telas de Fechamentos, Relatórios e Financeiro. */
export function SeletorPeriodo({ tipo, ref, titulo, aoTipo, aoRef }: { tipo: TipoPeriodo; ref: string; titulo?: string; aoTipo: (t: TipoPeriodo) => void; aoRef: (r: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="inline-flex gap-0.5 rounded-lg border border-linha bg-fundo p-0.5" role="tablist" aria-label="Período">
        {([['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']] as const).map(([id, nome]) => (
          <button key={id} type="button" role="tab" aria-selected={tipo === id} onClick={() => aoTipo(id)} className={`h-8 rounded-md px-4 text-[13px] font-semibold ${tipo === id ? 'bg-white text-tinta shadow-cartao' : 'text-suave'}`}>{nome}</button>
        ))}
      </div>
      <button type="button" aria-label="Período anterior" onClick={() => aoRef(somarPeriodo(ref, tipo, -1))} className="h-9 w-9 rounded-lg border border-linha bg-white shadow-cartao">‹</button>
      <input type="date" value={ref} max={hojeYmd()} onChange={(e) => e.target.value && aoRef(e.target.value)} aria-label="Data de referência" className="h-9 rounded-lg border border-linha bg-white px-2 text-sm" />
      <button type="button" aria-label="Próximo período" onClick={() => aoRef(somarPeriodo(ref, tipo, 1))} disabled={somarPeriodo(ref, tipo, 1) > hojeYmd() && tipo === 'dia'} className="h-9 w-9 rounded-lg border border-linha bg-white shadow-cartao disabled:opacity-40">›</button>
      {titulo && <b className="ml-1 capitalize">{titulo}</b>}
    </div>
  )
}
