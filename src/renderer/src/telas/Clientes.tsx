import { useEffect, useMemo, useState } from 'react'
import { formatarReais, lerReais } from '../../../core/dinheiro'
import type { ClienteDados, ClienteLinha, ClienteMovimento, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const FORMA: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'PIX', cartao_debito: 'Débito', cartao_credito: 'Crédito', fiado: 'Fiado' }
const data = (iso: string): string => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
const VAZIO: ClienteDados = { nome: '', telefone: '', cpf: '', limiteCentavos: 0, ativo: true }

/** Cadastro de clientes, fiado (venda a prazo) e recebimento das dívidas. */
export function Clientes({ sessao }: { sessao: SessaoInfo }) {
  const [lista, setLista] = useState<ClienteLinha[]>([])
  const [busca, setBusca] = useState('')
  const [soDevedores, setSoDevedores] = useState(false)
  const [fiado, setFiado] = useState<boolean | null>(null)
  const admin = sessao.permissoes.includes('todas_lojas')
  useEffect(() => { void window.api.invoke('caixa:fiado', sessao.token).then(setFiado).catch(() => setFiado(null)) }, [sessao.token])
  const trocarFiado = async (sim: boolean) => { try { await window.api.invoke('caixa:definirFiado', sessao.token, sim); setFiado(sim) } catch { /* sem permissão */ } }
  const [edit, setEdit] = useState<ClienteDados | null>(null)
  const [limiteTxt, setLimiteTxt] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [ver, setVer] = useState<ClienteLinha | null>(null)
  const [movs, setMovs] = useState<ClienteMovimento[]>([])
  const [valor, setValor] = useState('')
  const [forma, setForma] = useState('dinheiro')
  const [erro, setErro] = useState('')
  const carregar = () => void window.api.invoke('clientes:listar', sessao.token).then(setLista).catch((e) => setErro(mensagemDe(e)))
  useEffect(carregar, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return lista.filter((c) => (!soDevedores || c.saldoCentavos > 0) && (!b || c.nome.toLowerCase().includes(b) || c.cpf.includes(b.replace(/\D/g, '') || '§') || c.telefone.includes(b)))
  }, [lista, busca, soDevedores])
  const totalDevido = lista.reduce((a, c) => a + Math.max(0, c.saldoCentavos), 0)

  const abrirEdicao = (c?: ClienteLinha) => { setEdit(c ? { ...c } : { ...VAZIO }); setLimiteTxt(c ? (c.limiteCentavos / 100).toFixed(2).replace('.', ',') : ''); setErros({}) }
  const salvar = async () => {
    if (!edit) return
    const limite = limiteTxt.trim() === '' ? 0 : lerReais(limiteTxt)
    if (limite === null) { setErros({ limite: 'Limite inválido.' }); return }
    const r = await window.api.invoke('clientes:salvar', sessao.token, { ...edit, limiteCentavos: limite })
    if (!r.ok) { setErros(r.erros); return }
    setEdit(null); carregar()
  }
  const abrirCliente = (c: ClienteLinha) => { setVer(c); setValor(''); setErro(''); void window.api.invoke('clientes:movimentos', sessao.token, c.id).then(setMovs) }
  const receber = async () => {
    if (!ver) return
    const v = valor.trim() === '' ? ver.saldoCentavos : lerReais(valor)
    if (!v || v <= 0) { setErro('Informe um valor válido.'); return }
    try {
      await window.api.invoke('clientes:receber', sessao.token, { clienteId: ver.id, valorCentavos: v, forma })
      const l = await window.api.invoke('clientes:listar', sessao.token); setLista(l)
      const novo = l.find((c) => c.id === ver.id) ?? null; setVer(novo); setValor(''); setErro('')
      void window.api.invoke('clientes:movimentos', sessao.token, ver.id).then(setMovs)
    } catch (e) { setErro(mensagemDe(e)) }
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">Clientes</h1><p className="mt-1 text-suave">Cadastro, fiado e recebimentos. Total a receber: <b className="text-tinta">{formatarReais(totalDevido)}</b></p></div>
        {admin && fiado !== null && (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-papel px-4 py-2.5 ring-1 ring-linha">
            <span className="text-sm"><b>Vender no fiado</b><br /><span className="text-suave">{fiado ? 'Ligado: aparece no pagamento' : 'Desligado: não aparece no caixa'}</span></span>
            <input type="checkbox" role="switch" aria-label="Vender no fiado" checked={fiado} onChange={(e) => void trocarFiado(e.target.checked)} className="h-5 w-5 accent-marinho" />
          </label>
        )}
        <button type="button" onClick={() => abrirEdicao()} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white hover:bg-marinho-esc">+ Novo cliente</button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, telefone ou CPF" aria-label="Buscar cliente" className="entrada !h-10 !w-80" />
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={soDevedores} onChange={(e) => setSoDevedores(e.target.checked)} className="h-4 w-4 accent-[#1E2A6E]" />Só quem está devendo</label>
      </div>
      {erro && !ver && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      <section className="cartao overflow-hidden">
        <table className="tabela"><thead><tr><th>Nome</th><th>Telefone</th><th className="text-right">Limite</th><th className="text-right">Deve</th><th>Situação</th></tr></thead>
          <tbody>
            {visiveis.map((c) => (
              <tr key={c.id} onClick={() => abrirCliente(c)} className="cursor-pointer">
                <td className="font-semibold">{c.nome}</td><td>{c.telefone || '—'}</td><td className="text-right tabular-nums">{formatarReais(c.limiteCentavos)}</td>
                <td className={`text-right font-semibold tabular-nums ${c.saldoCentavos > 0 ? 'text-vermelho' : ''}`}>{formatarReais(c.saldoCentavos)}</td>
                <td>{c.ativo ? <span className="selo selo-ok">Ativo</span> : <span className="selo selo-neutro">Inativo</span>}</td>
              </tr>
            ))}
            {visiveis.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-suave">Nenhum cliente. Clique em “Novo cliente”.</td></tr>}
          </tbody></table>
      </section>

      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-marinho-esc/50 p-6" role="dialog" aria-modal="true" aria-label="Cliente" onClick={() => setEdit(null)}>
          <div className="cartao w-full max-w-md space-y-3 p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold">{edit.id ? 'Editar cliente' : 'Novo cliente'}</h2>
            <label className="block text-sm font-semibold">Nome<input className="entrada mt-1" value={edit.nome} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} autoFocus />{erros.nome && <small className="text-vermelho">{erros.nome}</small>}</label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold">Telefone<input className="entrada mt-1" value={edit.telefone} onChange={(e) => setEdit({ ...edit, telefone: e.target.value })} /></label>
              <label className="block text-sm font-semibold">CPF (opcional)<input className="entrada mt-1" value={edit.cpf} inputMode="numeric" onChange={(e) => setEdit({ ...edit, cpf: e.target.value })} />{erros.cpf && <small className="text-vermelho">{erros.cpf}</small>}</label>
            </div>
            <label className="block text-sm font-semibold">Limite de fiado (R$)<input className="entrada mt-1" value={limiteTxt} inputMode="decimal" placeholder="0,00 = sem fiado" onChange={(e) => setLimiteTxt(e.target.value)} />{erros.limite && <small className="text-vermelho">{erros.limite}</small>}</label>
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={edit.ativo} onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })} className="h-4 w-4 accent-[#1E2A6E]" />Cliente ativo</label>
            {erros.geral && <p className="text-sm text-vermelho">{erros.geral}</p>}
            <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setEdit(null)} className="h-10 rounded-lg px-4 text-sm font-semibold text-suave hover:bg-fundo">Cancelar</button><button type="button" onClick={() => void salvar()} className="h-10 rounded-lg bg-marinho px-5 text-sm font-semibold text-white">Salvar</button></div>
          </div>
        </div>
      )}

      {ver && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-marinho-esc/50 p-6" role="dialog" aria-modal="true" aria-label={ver.nome} onClick={() => setVer(null)}>
          <div className="cartao max-h-[90vh] w-full max-w-xl space-y-4 overflow-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between"><div><h2 className="text-xl font-bold">{ver.nome}</h2><p className="text-sm text-suave">{ver.telefone || 'sem telefone'} · limite {formatarReais(ver.limiteCentavos)}</p></div>
              <div className="flex gap-1"><button type="button" onClick={() => { abrirEdicao(ver); setVer(null) }} className="h-9 rounded-lg px-3 text-sm font-semibold text-marinho hover:bg-fundo">Editar</button><button type="button" onClick={() => setVer(null)} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-lg text-suave hover:bg-fundo">×</button></div></div>
            <div className="rounded-xl bg-fundo p-4"><div className="text-xs font-semibold text-suave">DEVE</div><div className={`text-3xl font-bold tabular-nums ${ver.saldoCentavos > 0 ? 'text-vermelho' : 'text-ok'}`}>{formatarReais(ver.saldoCentavos)}</div></div>
            {ver.saldoCentavos > 0 && (
              <div className="space-y-2"><h3 className="text-sm font-bold">Receber pagamento</h3>
                <div className="flex flex-wrap gap-2"><input className="entrada !w-40" value={valor} inputMode="decimal" placeholder={`Tudo: ${(ver.saldoCentavos / 100).toFixed(2).replace('.', ',')}`} onChange={(e) => setValor(e.target.value)} aria-label="Valor recebido" />
                  <select className="entrada !w-auto" value={forma} onChange={(e) => setForma(e.target.value)} aria-label="Forma">{['dinheiro', 'pix', 'cartao_debito', 'cartao_credito'].map((f) => <option key={f} value={f}>{FORMA[f]}</option>)}</select>
                  <button type="button" onClick={() => void receber()} className="h-11 rounded-lg bg-ok px-4 text-sm font-semibold text-white">Receber</button></div>
                {erro && <p role="alert" className="text-sm font-medium text-vermelho">{erro}</p>}
                <p className="text-xs text-suave">Em dinheiro, o valor entra no caixa aberto como suprimento.</p></div>
            )}
            <div><h3 className="mb-1 text-sm font-bold">Histórico</h3>
              <ul className="divide-y divide-linha text-sm">{movs.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2"><span>{m.tipo === 'fiado' ? `Fiado · venda ${m.vendaNumero ?? ''}` : `Pagamento · ${FORMA[m.forma] ?? m.forma}`}{m.vendaCancelada && <span className="selo selo-erro ml-2">Venda cancelada</span>}<small className="block text-suave">{data(m.criadoEm)} · {m.usuarioNome}</small></span>
                  <b className={`tabular-nums ${m.tipo === 'fiado' ? (m.vendaCancelada ? 'text-suave line-through' : 'text-vermelho') : 'text-ok'}`}>{m.tipo === 'fiado' ? '+' : '−'} {formatarReais(m.valorCentavos)}</b></li>
              ))}{movs.length === 0 && <li className="py-3 text-suave">Sem movimentos.</li>}</ul></div>
          </div>
        </div>
      )}
    </div>
  )
}
