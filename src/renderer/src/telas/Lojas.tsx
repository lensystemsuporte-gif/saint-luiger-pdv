import { useCallback, useEffect, useState } from 'react'
import { formatarReais, lerReais } from '../../../core/dinheiro'
import type { LojaLinha, SessaoInfo } from '../../../shared/ipc'
import { Janela } from '../componentes/Janela'
import { mensagemDe } from '../util'

const entrada = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 text-base outline-none focus:border-marinho'
const reaisTexto = (c: number): string => (c / 100).toFixed(2).replace('.', ',')

interface Form { id?: string; nome: string; endereco: string; cidade: string; uf: string; cep: string; telefone: string; meta: string; ativa: boolean }
const VAZIO: Form = { nome: '', endereco: '', cidade: '', uf: 'SP', cep: '', telefone: '', meta: '', ativa: true }

export function Lojas({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const admin = sessao.permissoes.includes('todas_lojas')
  const [lojas, setLojas] = useState<LojaLinha[]>([])
  const [form, setForm] = useState<Form | null>(null)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { try { setLojas(await window.api.invoke('lojas:listar', token)); setErro('') } catch (e) { setErro(mensagemDe(e)) } }, [token])
  useEffect(() => { void carregar() }, [carregar])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 5000); return () => clearTimeout(t) }, [aviso])

  const editar = (l: LojaLinha) => setForm({ id: l.id, nome: l.nome, endereco: l.endereco, cidade: l.cidade, uf: l.uf, cep: l.cep, telefone: l.telefone, meta: l.metaMensalCentavos ? reaisTexto(l.metaMensalCentavos) : '', ativa: l.ativa })

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Lojas e metas</h1>
        {admin && <button type="button" onClick={() => setForm(VAZIO)} className="h-10 rounded-lg bg-vermelho px-4 text-sm font-semibold text-white hover:bg-vermelho-esc">+ Nova loja</button>}
      </div>
      {aviso && <p role="status" className="rounded-lg bg-ok-cl px-4 py-2 text-sm font-medium text-ok">{aviso}</p>}
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      <section className="cartao overflow-hidden">
        <table className="tabela">
          <thead><tr><th>Loja</th><th>Cidade</th><th className="text-right">Meta do mês</th><th className="text-right">Vendido no mês</th><th className="text-right">%</th><th /></tr></thead>
          <tbody>
            {lojas.map((l) => (
              <tr key={l.id}>
                <td><b>{l.codigo}</b> · {l.nome} {!l.ativa && <span className="selo selo-neutro">inativa</span>}</td>
                <td className="text-suave">{[l.cidade, l.uf].filter(Boolean).join(' / ') || '—'}</td>
                <td className="text-right tabular-nums">{l.metaMensalCentavos ? formatarReais(l.metaMensalCentavos) : 'sem meta'}</td>
                <td className="text-right tabular-nums">{formatarReais(l.vendidoMesCentavos)}</td>
                <td className="text-right font-semibold tabular-nums">{l.metaMensalCentavos ? `${Math.round((l.vendidoMesCentavos / l.metaMensalCentavos) * 100)}%` : '—'}</td>
                <td className="text-right"><button type="button" onClick={() => editar(l)} className="text-sm font-semibold text-marinho">Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {form && <FormLoja inicial={form} admin={admin} token={token} aoFechar={() => setForm(null)} aoSalvar={async (n) => { setForm(null); setAviso(`${n} salva.`); await carregar() }} />}
    </div>
  )
}

function FormLoja({ inicial, admin, token, aoFechar, aoSalvar }: { inicial: Form; admin: boolean; token: string; aoFechar: () => void; aoSalvar: (nome: string) => Promise<void> }) {
  const [f, setF] = useState(inicial)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [ocupado, setOcupado] = useState(false)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))
  const salvar = async () => {
    const meta = f.meta.trim() === '' ? 0 : lerReais(f.meta)
    if (meta === null) { setErros({ meta: 'Meta inválida.' }); return }
    setOcupado(true)
    try {
      const r = await window.api.invoke('lojas:salvar', token, { id: f.id, nome: f.nome, endereco: f.endereco, cidade: f.cidade, uf: f.uf, cep: f.cep, telefone: f.telefone, metaMensalCentavos: meta, ativa: f.ativa })
      if (r.ok) await aoSalvar(f.nome.trim()); else setErros(r.erros)
    } catch (e) { setErros({ geral: mensagemDe(e) }) } finally { setOcupado(false) }
  }
  const campo = (k: keyof Form, rotulo: string, extra = '') => (
    <label className={`block ${extra}`}><span className="mb-1 block text-sm font-semibold">{rotulo}</span>
      <input className={entrada} value={String(f[k])} onChange={(e) => set(k, e.target.value as never)} />
      {erros[k === 'meta' ? 'meta' : k] && <span role="alert" className="mt-1 block text-xs font-medium text-vermelho">{erros[k === 'meta' ? 'meta' : k]}</span>}
    </label>
  )
  return (
    <Janela titulo={f.id ? 'Editar loja' : 'Nova loja'} aoFechar={aoFechar} largura="max-w-xl">
      <form className="grid grid-cols-6 gap-3" onSubmit={(e) => { e.preventDefault(); void salvar() }}>
        {campo('nome', 'Nome', 'col-span-6')}
        {campo('endereco', 'Endereço', 'col-span-6')}
        {campo('cidade', 'Cidade', 'col-span-3')}{campo('uf', 'UF', 'col-span-1')}{campo('cep', 'CEP', 'col-span-2')}
        {campo('telefone', 'Telefone', 'col-span-3')}{campo('meta', 'Meta do mês (R$)', 'col-span-3')}
        {admin && <label className="col-span-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ativa} onChange={(e) => set('ativa', e.target.checked)} /> Loja ativa</label>}
        {erros.geral && <p role="alert" className="col-span-6 text-sm font-medium text-vermelho">{erros.geral}</p>}
        <div className="col-span-6 flex justify-end gap-2"><button type="button" onClick={aoFechar} className="h-11 rounded-lg border border-linha px-4 font-semibold">Cancelar</button><button type="submit" disabled={ocupado} className="h-11 rounded-lg bg-marinho px-5 font-bold text-white disabled:opacity-50">Salvar</button></div>
      </form>
    </Janela>
  )
}
