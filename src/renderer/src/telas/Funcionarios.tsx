import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FuncionarioLinha, LojaResumo, PerfilLinha, SessaoInfo } from '../../../shared/ipc'
import { PERMISSOES } from '../../../shared/permissoes'
import { Avatar } from '../componentes/Avatar'
import { Janela } from '../componentes/Janela'
import { mensagemDe } from '../util'

const campo = 'h-11 w-full rounded-lg border border-linha bg-papel px-3 outline-none transition focus:border-turquesa focus:ring-4 focus:ring-turquesa-cl'
const botaoSec = 'h-9 rounded-lg border border-linha bg-papel px-3 text-[13px] font-semibold text-tinta/80 shadow-cartao hover:border-[#c9cedd]'

function quando(iso: string | null): string {
  if (!iso) return 'nunca entrou'
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function Funcionarios({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const podePerfis = sessao.permissoes.includes('permissoes.gerenciar')
  const ehAdmin = sessao.permissoes.includes('todas_lojas')
  const [aba, setAba] = useState<'equipe' | 'permissoes'>('equipe')
  const [lista, setLista] = useState<FuncionarioLinha[]>([])
  const [perfis, setPerfis] = useState<PerfilLinha[]>([])
  const [lojas, setLojas] = useState<LojaResumo[]>([])
  const [editando, setEditando] = useState<FuncionarioLinha | 'novo' | null>(null)
  const [desativando, setDesativando] = useState<FuncionarioLinha | null>(null)
  const [aviso, setAviso] = useState('')

  const recarregar = useCallback(async () => {
    const [f, p, l] = await Promise.all([window.api.invoke('funcionarios:listar', token), window.api.invoke('perfis:listar', token), window.api.invoke('login:usuarios')])
    setLista(f); setPerfis(p); setLojas(l.lojas)
  }, [token])
  useEffect(() => { void recarregar() }, [recarregar])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 4000); return () => clearTimeout(t) }, [aviso])

  const ativar = async (f: FuncionarioLinha, ativo: boolean) => {
    try { await window.api.invoke('funcionarios:ativar', token, f.id, ativo); setDesativando(null); setAviso(ativo ? `${f.nome} foi reativado(a).` : `${f.nome} foi desativado(a).`); await recarregar() } catch (e) { setAviso(mensagemDe(e)) }
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Funcionários</h1>
        {aba === 'equipe' && <button type="button" onClick={() => setEditando('novo')} className="h-10 rounded-lg bg-vermelho px-4 text-sm font-semibold text-white hover:bg-vermelho-esc">+ Novo funcionário</button>}
      </div>
      {podePerfis && (
        <div className="flex gap-1 border-b border-linha" role="tablist">
          {([['equipe', 'Equipe'], ['permissoes', 'Permissões por perfil']] as const).map(([id, nome]) => (
            <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)} className={`-mb-px h-10 border-b-2 px-3 text-sm font-semibold ${aba === id ? 'border-marinho text-marinho' : 'border-transparent text-suave hover:text-tinta'}`}>{nome}</button>
          ))}
        </div>
      )}
      {aviso && <p role="status" className="rounded-lg bg-marinho-cl px-4 py-2 text-sm font-medium text-marinho">{aviso}</p>}

      {aba === 'equipe' && (
        <div className="cartao overflow-hidden">
          <table className="tabela">
            <thead><tr><th>Funcionário</th><th>Perfil</th><th>Loja</th><th>Situação</th><th>Último acesso</th><th className="text-right">Ações</th></tr></thead>
            <tbody>
              {lista.map((f) => (
                <tr key={f.id} className={f.ativo ? '' : 'text-suave'}>
                  <td><span className="flex items-center gap-3"><Avatar nome={f.nome} cor={f.cor} /><span><b className="block">{f.nome}</b><small className="text-xs text-suave">nº {f.codigo}</small></span></span></td>
                  <td>{f.perfilNome}</td>
                  <td>{f.lojaNome ?? 'Administração'}</td>
                  <td>{!f.ativo ? <span className="selo selo-neutro">Inativo</span> : f.bloqueadoAte ? <span className="selo selo-erro">Bloqueado</span> : <span className="selo selo-ok">Ativo</span>}</td>
                  <td className="text-sm text-suave">{quando(f.ultimoAcesso)}</td>
                  <td className="text-right"><span className="inline-flex gap-1.5">
                    <button type="button" className={botaoSec} onClick={() => setEditando(f)}>Editar</button>
                    {f.ativo
                      ? f.id !== sessao.usuario.id && <button type="button" className={`${botaoSec} text-vermelho`} onClick={() => setDesativando(f)}>Desativar</button>
                      : <button type="button" className={botaoSec} onClick={() => void ativar(f, true)}>Reativar</button>}
                  </span></td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-suave">Nenhum funcionário cadastrado.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {aba === 'permissoes' && podePerfis && <PermissoesPorPerfil token={token} perfis={perfis} aoSalvar={async () => { setAviso('Permissões salvas. Quem já está logado vê as mudanças no próximo login.'); await recarregar() }} />}

      {editando && (
        <FormularioFuncionario
          token={token} ehAdmin={ehAdmin} podePerfis={podePerfis} perfis={perfis} lojas={lojas} lojaDoGerente={sessao.usuario.lojaId} eu={sessao.usuario.id}
          funcionario={editando === 'novo' ? null : editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={async (msg) => { setEditando(null); setAviso(msg); await recarregar() }}
        />
      )}
      {desativando && (
        <Janela titulo={`Desativar ${desativando.nome}?`} aoFechar={() => setDesativando(null)}>
          <p className="text-suave">Ela não vai mais conseguir entrar e as sessões abertas serão encerradas. O histórico de vendas e de caixa dela continua guardado. Dá para reativar depois.</p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setDesativando(null)} className="h-11 flex-1 rounded-lg border border-linha font-semibold">Voltar</button>
            <button type="button" onClick={() => void ativar(desativando, false)} className="h-11 flex-1 rounded-lg bg-vermelho font-bold text-white">Desativar</button>
          </div>
        </Janela>
      )}
    </div>
  )
}

function FormularioFuncionario({ token, ehAdmin, podePerfis, perfis, lojas, lojaDoGerente, eu, funcionario, aoFechar, aoSalvar }: {
  token: string; ehAdmin: boolean; podePerfis: boolean; perfis: PerfilLinha[]; lojas: LojaResumo[]; lojaDoGerente: string | null; eu: string
  funcionario: FuncionarioLinha | null; aoFechar: () => void; aoSalvar: (mensagem: string) => Promise<void>
}) {
  const opcoesPerfil = perfis.filter((p) => ehAdmin || p.id !== 'admin')
  const [nome, setNome] = useState(funcionario?.nome ?? '')
  const [perfilId, setPerfilId] = useState(funcionario?.perfilId ?? 'operador')
  const [lojaId, setLojaId] = useState<string>(funcionario ? (funcionario.lojaId ?? '') : (lojaDoGerente ?? lojas[0]?.id ?? ''))
  const [pin, setPin] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [enviando, setEnviando] = useState(false)
  const proprioPerfilTravado = funcionario?.id === eu
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [mexeu, setMexeu] = useState(false)
  const doPerfil = (id: string): string[] => perfis.find((p) => p.id === id)?.permissoes ?? []
  const podeAjustar = podePerfis && perfilId !== 'admin' && funcionario?.id !== eu
  useEffect(() => {
    if (!podePerfis) return
    if (funcionario) void window.api.invoke('funcionarios:permissoes', token, funcionario.id).then((l) => setMarcadas(new Set(l)))
    else setMarcadas(new Set(doPerfil(perfilId)))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const trocarPerfil = (id: string) => { setPerfilId(id); setErros({}); if (podePerfis && (!mexeu || !funcionario)) { setMarcadas(new Set(doPerfil(id))); setMexeu(false) } }
  const alternar = (k: string) => { setMexeu(true); setMarcadas((m) => { const n = new Set(m); if (n.has(k)) n.delete(k); else n.add(k); return n }) }
  const forte = perfilId === 'admin' || perfilId === 'gerente'

  const salvar = async () => {
    setEnviando(true)
    try {
      const r = await window.api.invoke('funcionarios:salvar', token, { id: funcionario?.id, nome, perfilId, lojaId: lojaId === '' ? null : lojaId, pin: pin || undefined })
      if (!r.ok) { setErros(r.erros); return }
      const idSalvo = r.id ?? funcionario?.id
      if (podeAjustar && idSalvo && (mexeu || !funcionario)) await window.api.invoke('funcionarios:salvarPermissoes', token, idSalvo, [...marcadas])
      await aoSalvar(funcionario ? `${nome.trim()} foi atualizado(a).` : `${nome.trim()} foi cadastrado(a).`)
    } catch (e) { setErros({ geral: mensagemDe(e) }) } finally { setEnviando(false) }
  }

  const Erro = ({ k }: { k: string }) => (erros[k] ? <span role="alert" className="mt-1 block text-xs font-medium text-vermelho">{erros[k]}</span> : null)
  return (
    <Janela titulo={funcionario ? 'Editar funcionário' : 'Novo funcionário'} aoFechar={aoFechar}>
      <form onSubmit={(e) => { e.preventDefault(); void salvar() }} className="space-y-4">
        <label className="block"><span className="mb-1 block text-sm font-semibold">Nome</span><input autoFocus value={nome} onChange={(e) => { setNome(e.target.value); setErros({}) }} aria-label="Nome" className={campo} /><Erro k="nome" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="mb-1 block text-sm font-semibold">Perfil de acesso</span>
            <select value={perfilId} onChange={(e) => trocarPerfil(e.target.value)} disabled={proprioPerfilTravado} aria-label="Perfil de acesso" className={campo}>
              {opcoesPerfil.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select><Erro k="perfilId" />
          </label>
          <label className="block"><span className="mb-1 block text-sm font-semibold">Loja</span>
            <select value={lojaId} onChange={(e) => setLojaId(e.target.value)} disabled={!ehAdmin} aria-label="Loja" className={campo}>
              {ehAdmin && <option value="">Administração (todas)</option>}
              {lojas.map((l) => <option key={l.id} value={l.id}>Loja {l.codigo} · {l.nome}</option>)}
            </select><Erro k="lojaId" />
          </label>
        </div>
        <label className="block"><span className="mb-1 block text-sm font-semibold">{funcionario ? 'Novo PIN (deixe em branco para manter)' : 'PIN de entrada'}</span>
          <input value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setErros({}) }} type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} aria-label="PIN" className={campo} />
          <span className="mt-1 block text-xs text-suave">{forte ? 'Perfis de gerente e administrador usam de 6 a 8 números.' : 'De 4 a 8 números. Evite 1234 ou números repetidos.'}{funcionario && ' Ao trocar o PIN, a pessoa é desconectada.'}</span>
          <Erro k="pin" />
        </label>
        {podeAjustar && (
          <details className="rounded-lg border border-linha p-3" open={!!funcionario}>
            <summary className="cursor-pointer text-sm font-semibold">Permissões deste funcionário ({marcadas.size} liberadas)</summary>
            <p className="mb-2 mt-2 text-xs text-suave">Já vem marcado o que o perfil permite. Marque ou desmarque para este funcionário.</p>
            <div className="max-h-64 space-y-3 overflow-auto pr-1">
              {[...new Set(PERMISSOES.map((p) => p[0]))].map((g) => (
                <fieldset key={g}><legend className="mb-1 text-xs font-bold uppercase tracking-wide text-suave">{g}</legend>
                  {PERMISSOES.filter((p) => p[0] === g).map((p) => (
                    <label key={p[1]} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-fundo"><input type="checkbox" checked={marcadas.has(p[1])} onChange={() => alternar(p[1])} className="h-4 w-4 accent-[#1E2A6E]" />{p[2]}</label>
                  ))}
                </fieldset>
              ))}
            </div>
            <button type="button" onClick={() => { setMarcadas(new Set(doPerfil(perfilId))); setMexeu(true) }} className="mt-2 text-xs font-semibold text-marinho">Voltar ao padrão do perfil</button>
          </details>
        )}
        {erros.geral && <p role="alert" className="text-sm font-medium text-vermelho">{erros.geral}</p>}
        <button type="submit" disabled={enviando} className="h-12 w-full rounded-lg bg-marinho font-bold text-white disabled:opacity-50">{enviando ? 'Salvando…' : 'Salvar'}</button>
      </form>
    </Janela>
  )
}

function PermissoesPorPerfil({ token, perfis, aoSalvar }: { token: string; perfis: PerfilLinha[]; aoSalvar: () => Promise<void> }) {
  const [perfilId, setPerfilId] = useState('operador')
  const perfil = perfis.find((p) => p.id === perfilId) ?? perfis[0]
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [erro, setErro] = useState('')
  useEffect(() => { if (perfil) setMarcadas(new Set(perfil.permissoes)) }, [perfil])
  const grupos = useMemo(() => [...new Set(PERMISSOES.map((p) => p[0]))], [])
  if (!perfil) return null
  const fixo = perfil.id === 'admin'
  const mudou = !fixo && (marcadas.size !== perfil.permissoes.length || perfil.permissoes.some((p) => !marcadas.has(p)))
  const alternar = (k: string) => setMarcadas((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const salvar = async () => {
    try { await window.api.invoke('perfis:salvar', token, perfil.id, [...marcadas]); setErro(''); await aoSalvar() } catch (e) { setErro(mensagemDe(e)) }
  }
  return (
    <div className="grid grid-cols-[16rem_minmax(0,1fr)] gap-4 max-[900px]:grid-cols-1">
      <div className="cartao h-fit p-2" role="listbox" aria-label="Perfis">
        {perfis.map((p) => (
          <button key={p.id} type="button" role="option" aria-selected={p.id === perfil.id} onClick={() => setPerfilId(p.id)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm ${p.id === perfil.id ? 'bg-marinho-cl font-semibold text-marinho' : 'hover:bg-fundo'}`}>
            <span>{p.nome}</span><small className="text-xs text-suave">{p.funcionarios} pessoa(s)</small>
          </button>
        ))}
      </div>
      <div className="cartao p-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-[15px] font-bold">O que “{perfil.nome}” pode fazer</h2>
          {!fixo && <button type="button" disabled={!mudou} onClick={() => void salvar()} className="h-10 rounded-lg bg-marinho px-5 text-sm font-semibold text-white disabled:opacity-40">Salvar permissões</button>}
        </div>
        {fixo && <p className="mb-4 rounded-lg bg-fundo px-4 py-3 text-sm text-suave">O Administrador sempre tem todas as permissões, inclusive as que forem criadas no futuro. Isso evita que alguém fique sem acesso ao sistema.</p>}
        {erro && <p role="alert" className="mb-3 text-sm font-medium text-vermelho">{erro}</p>}
        <div className="space-y-5">
          {grupos.map((g) => (
            <fieldset key={g}>
              <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-suave">{g}</legend>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 max-[1100px]:grid-cols-1">
                {PERMISSOES.filter((p) => p[0] === g).map((p) => (
                  <label key={p[1]} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm ${fixo ? 'opacity-70' : 'cursor-pointer hover:bg-fundo'}`}>
                    <input type="checkbox" checked={fixo || marcadas.has(p[1])} disabled={fixo} onChange={() => alternar(p[1])} className="h-4 w-4 accent-[#1E2A6E]" />
                    <span>{p[2]}</span>
                    {p[3] && !(fixo || marcadas.has(p[1])) && <span className="selo selo-aviso ml-auto" title="Quem não tem esta permissão precisa do PIN de um gerente">pede PIN do gerente</span>}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </div>
    </div>
  )
}
