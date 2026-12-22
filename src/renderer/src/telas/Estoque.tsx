import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatarQuantidade, lerQuantidade } from '../../../core/vendas'
import type { ValidadeLinha, MovimentoEstoque, SaldoEstoque, SessaoInfo, StatusEstoque } from '../../../shared/ipc'
import { mensagemDe } from '../util'
import { Contagem, EntradaRapida } from './EstoqueRapido'

const entrada = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 text-base outline-none focus:border-marinho'
const ROTULO: Record<StatusEstoque, { texto: string; cor: string }> = {
  ok: { texto: 'OK', cor: 'selo-ok' },
  baixo: { texto: 'Estoque baixo', cor: 'selo-aviso' },
  zerado: { texto: 'Zerado', cor: 'selo-erro' },
  negativo: { texto: 'Negativo', cor: 'selo-erro' },
}
const TIPOS: Record<string, string> = { entrada: 'Entrada', saida: 'Saída', venda: 'Venda', perda: 'Perda', ajuste: 'Ajuste de contagem', estorno: 'Estorno', transferencia_saida: 'Transferência (saiu)', transferencia_entrada: 'Transferência (entrou)' }

/** Aceita 0 (para contagem e mínimo); o resto segue as regras de unidade/peso. */
const lerQtdOuZero = (t: string, u: 'UN' | 'KG'): number | null => (t.trim() === '0' ? 0 : lerQuantidade(t, u))
const q = (milli: number, u: 'UN' | 'KG'): string => (u === 'UN' ? String(milli / 1000) : formatarQuantidade(milli, 'KG'))

type Acao = { tipo: 'entrada' | 'perda' | 'saida' | 'contagem' | 'minimo' | 'historico'; item: SaldoEstoque }

export function Estoque({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const pode = (p: string) => sessao.permissoes.includes(p)
  const [itens, setItens] = useState<SaldoEstoque[]>([])
  const [busca, setBusca] = useState('')
  const [soAlertas, setSoAlertas] = useState(false)
  const [acao, setAcao] = useState<Acao | null>(null)
  const [aba, setAba] = useState<'geral' | 'entrada' | 'contagem'>('geral')
  const campo = useRef<HTMLInputElement>(null)

  const [vals, setVals] = useState<ValidadeLinha[]>([])
  const carregar = useCallback(async () => { setItens(await window.api.invoke('estoque:saldos', token)); setVals(await window.api.invoke('estoque:validades', token).catch(() => [])) }, [token])
  useEffect(() => { void carregar() }, [carregar])
  useEffect(() => { if (!acao) campo.current?.focus() }, [acao])

  const visiveis = useMemo(() => {
    const n = busca.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
    return itens.filter((i) => (!soAlertas || i.status !== 'ok') && (!n || i.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(n)))
  }, [itens, busca, soAlertas])
  const alertas = itens.filter((i) => i.status !== 'ok').length

  const abas = (
    <div className="flex gap-1 rounded-xl bg-papel p-1 ring-1 ring-linha" role="tablist">
      {([['geral', 'Visão geral'], ...(pode('estoque.movimentar') ? [['entrada', 'Entrada rápida']] : []), ...(pode('estoque.ajustar') ? [['contagem', 'Contagem']] : [])] as [typeof aba, string][]).map(([k, t]) => (
        <button key={k} type="button" role="tab" aria-selected={aba === k} onClick={() => setAba(k)} className={`h-10 rounded-lg px-4 text-sm font-bold ${aba === k ? 'bg-marinho text-white' : 'text-suave hover:bg-fundo'}`}>{t}</button>
      ))}
    </div>
  )
  if (aba !== 'geral') return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto"><h1 className="text-2xl font-bold tracking-tight">{aba === 'entrada' ? 'Entrada rápida de mercadoria' : 'Contagem de estoque'}</h1>
          <p className="text-sm text-suave">{aba === 'entrada' ? 'Bipe o código, digite a quantidade e aperte Enter. Repita. No fim, confirme tudo de uma vez.' : 'Digite quanto contou de cada produto. O sistema mostra a diferença e corrige tudo ao salvar.'}</p></div>
        {abas}
      </div>
      {aba === 'entrada' ? <EntradaRapida token={token} saldos={itens} aoSalvar={carregar} /> : <Contagem token={token} saldos={itens} aoSalvar={carregar} />}
    </div>
  )

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Estoque</h1>
        {abas}
        <input ref={campo} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto" aria-label="Buscar no estoque" className={`${entrada} max-w-xs`} />
        <button type="button" onClick={() => setSoAlertas((x) => !x)} aria-pressed={soAlertas} className={`h-10 rounded-lg px-4 text-sm font-semibold ring-1 ring-linha ${soAlertas ? 'bg-marinho text-white' : 'bg-papel text-tinta/80 shadow-cartao hover:ring-[#c9cedd]'}`}>Só alertas ({alertas})</button>
      </div>

      {vals.length > 0 && (
        <section className="cartao border-l-4 border-vermelho p-4" aria-label="Validades">
          <h2 className="mb-2 font-bold">Validade: {vals.filter((v) => v.dias < 0).length} vencido(s) e {vals.filter((v) => v.dias >= 0).length} vencendo em até 30 dias</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {vals.slice(0, 12).map((v, k) => (
              <div key={k} className="flex items-center gap-3 rounded-lg bg-fundo px-3 py-2 text-sm">
                <span className={`selo ${v.dias < 0 ? 'selo-erro' : 'selo-neutro'}`}>{v.dias < 0 ? 'Vencido' : v.dias === 0 ? 'Vence hoje' : `${v.dias} dia${v.dias > 1 ? 's' : ''}`}</span>
                <span className="min-w-0 flex-1 truncate"><b>{v.nome}</b>{v.lote && <span className="text-suave"> · lote {v.lote}</span>}</span>
                <span className="tabular-nums text-suave">{v.validade.split('-').reverse().join('/')}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="cartao overflow-hidden">
        <table className="tabela">
          <thead><tr><th>Produto</th><th className="text-right">Saldo</th><th className="text-right">Mínimo</th><th>Situação</th><th className="text-right">Ações</th></tr></thead>
          <tbody>
            {visiveis.map((i) => (
              <tr key={i.produtoId}>
                <td><b>{i.nome}</b><div className="text-xs text-suave">{i.categoriaNome ?? 'Sem categoria'}</div></td>
                <td className="text-right text-base font-bold tabular-nums">{q(i.saldoMilli, i.unidade)}</td>
                <td className="text-right tabular-nums text-suave">{i.minimoMilli ? q(i.minimoMilli, i.unidade) : '—'}</td>
                <td><span className={`selo ${ROTULO[i.status].cor}`}>{ROTULO[i.status].texto}</span></td>
                <td className="text-right">
                  <span className="inline-flex flex-wrap justify-end gap-1.5">
                    {pode('estoque.movimentar') && <button type="button" onClick={() => setAcao({ tipo: 'entrada', item: i })} className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-marinho ring-1 ring-linha hover:bg-fundo">Entrada</button>}
                    {pode('estoque.movimentar') && <button type="button" onClick={() => setAcao({ tipo: 'perda', item: i })} className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-vermelho ring-1 ring-linha hover:bg-fundo">Perda</button>}
                    {pode('estoque.ajustar') && <button type="button" onClick={() => setAcao({ tipo: 'contagem', item: i })} className="rounded-lg px-3 py-1.5 text-[13px] font-semibold ring-1 ring-linha hover:bg-fundo">Contagem</button>}
                    {pode('estoque.ajustar') && <button type="button" onClick={() => setAcao({ tipo: 'minimo', item: i })} className="rounded-lg px-3 py-1.5 text-[13px] ring-1 ring-linha hover:bg-fundo">Mínimo</button>}
                    <button type="button" onClick={() => setAcao({ tipo: 'historico', item: i })} className="rounded-lg px-3 py-1.5 text-suave ring-1 ring-linha hover:bg-fundo">Histórico</button>
                  </span>
                </td>
              </tr>
            ))}
            {visiveis.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-suave">{itens.length === 0 ? 'Nenhum produto cadastrado ainda.' : 'Nenhum produto neste filtro.'}</td></tr>}
          </tbody>
        </table>
      </div>
      {acao && <JanelaAcao acao={acao} token={token} aoFechar={() => setAcao(null)} aoFeito={async () => { setAcao(null); await carregar() }} />}
    </div>
  )
}

function JanelaAcao({ acao, token, aoFechar, aoFeito }: { acao: Acao; token: string; aoFechar: () => void; aoFeito: () => Promise<void> }) {
  const { item, tipo } = acao
  const [valor, setValor] = useState('')
  const [motivo, setMotivo] = useState('')
  const [lote, setLote] = useState('')
  const [validade, setValidade] = useState('')
  const [erro, setErro] = useState('')
  const [hist, setHist] = useState<MovimentoEstoque[]>([])
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aoFechar])
  useEffect(() => { if (tipo === 'historico') void window.api.invoke('estoque:historico', token, item.produtoId).then(setHist) }, [tipo, token, item.produtoId])

  const permiteZero = tipo === 'contagem' || tipo === 'minimo'
  const lido = permiteZero ? lerQtdOuZero(valor, item.unidade) : lerQuantidade(valor, item.unidade)
  const titulo = { entrada: 'Entrada', perda: 'Perda', saida: 'Saída', contagem: 'Contagem de inventário', minimo: 'Estoque mínimo', historico: 'Histórico' }[tipo]

  const confirmar = async () => {
    if (lido === null) { setErro('Quantidade inválida.'); return }
    try {
      if (tipo === 'contagem') await window.api.invoke('estoque:ajustar', token, { produtoId: item.produtoId, contadoMilli: lido, motivo })
      else if (tipo === 'minimo') await window.api.invoke('estoque:minimo', token, item.produtoId, lido)
      else if (tipo === 'entrada' || tipo === 'perda' || tipo === 'saida') await window.api.invoke('estoque:movimentar', token, { produtoId: item.produtoId, tipo, qtdMilli: lido, motivo, ...(tipo === 'entrada' ? { lote, validade } : {}) })
      await aoFeito()
    } catch (e) { setErro(mensagemDe(e)) }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-10 flex items-start justify-center overflow-auto bg-tinta/45 p-6">
      <div className="w-full max-w-lg mt-8 rounded-xl bg-papel p-6 shadow-janela">
        <div className="mb-1 flex items-center"><h2 className="text-xl font-bold">{titulo}</h2><button type="button" onClick={aoFechar} aria-label="Fechar" className="ml-auto h-9 w-9 rounded-lg text-xl hover:bg-fundo">×</button></div>
        <p className="mb-4 text-suave">{item.nome} · saldo atual <b>{q(item.saldoMilli, item.unidade)}</b></p>
        {tipo === 'historico' ? (
          <ul className="max-h-96 divide-y divide-linha overflow-auto rounded-xl ring-1 ring-linha text-sm">
            {hist.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2">
                <span className="w-28 text-xs text-suave">{new Date(m.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                <span className="flex-1">{TIPOS[m.tipo] ?? m.tipo}{m.motivo && <span className="text-suave"> · {m.motivo}</span>}{m.usuarioNome && <span className="block text-xs text-suave">{m.usuarioNome}</span>}</span>
                <b className={`tabular-nums ${m.qtdMilli < 0 ? 'text-vermelho' : 'text-emerald-700'}`}>{m.qtdMilli > 0 ? '+' : ''}{q(m.qtdMilli, item.unidade)}</b>
              </li>
            ))}
            {hist.length === 0 && <li className="px-4 py-8 text-center text-suave">Sem movimentos ainda.</li>}
          </ul>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void confirmar() }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-semibold">{tipo === 'contagem' ? 'Quantidade contada' : tipo === 'minimo' ? 'Avisar quando chegar em' : 'Quantidade'}{item.unidade === 'KG' ? ' (kg ou gramas)' : ''}</span>
              <input autoFocus value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" className={entrada} /></label>
            <p className="h-5 text-sm text-suave">{lido !== null && valor ? `= ${q(lido, item.unidade)}` : ''}</p>
            {tipo === 'entrada' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="mb-1 block text-sm font-semibold">Lote (opcional)</span><input value={lote} maxLength={30} onChange={(e) => setLote(e.target.value)} aria-label="Lote" className={entrada} /></label>
                <label className="block"><span className="mb-1 block text-sm font-semibold">Validade (opcional)</span><input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} aria-label="Validade" className={entrada} /></label>
              </div>
            )}
            {(tipo === 'perda' || tipo === 'saida' || tipo === 'contagem') && (
              <label className="block"><span className="mb-1 block text-sm font-semibold">{tipo === 'contagem' ? 'Observação (opcional)' : 'Motivo'}</span>
                <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={tipo === 'perda' ? 'Ex.: derreteu, vencido, quebrou' : ''} className={entrada} /></label>
            )}
            {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
            <button type="submit" className="h-12 w-full rounded-lg bg-marinho font-bold text-white">Confirmar</button>
          </form>
        )}
      </div>
    </div>
  )
}
