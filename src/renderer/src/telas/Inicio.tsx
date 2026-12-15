import { useEffect, useState } from 'react'
import { PERMISSOES } from '../../../shared/permissoes'
import type { EstadoApp, EstadoAtualizacao, SessaoInfo } from '../../../shared/ipc'
import { Avatar } from '../componentes/Avatar'
import { Logo } from '../componentes/Logo'

const PROXIMAS = [
  'Produtos e código de barras',
  'PDV: venda, pagamento e troco',
  'Caixa: abertura, sangria e fechamento',
  'Estoque por loja e alertas',
  'Financeiro e relatórios',
  'Nota fiscal (NFC-e)',
]

export function Inicio({ sessao, estado, aoSair }: { sessao: SessaoInfo; estado: EstadoApp; aoSair: () => void }) {
  const u = sessao.usuario
  const grupos = [...new Set(PERMISSOES.map((p) => p[0]))]
  const [atualizacao, setAtualizacao] = useState<EstadoAtualizacao>({ situacao: 'inativa' })
  useEffect(() => {
    const ler = () => void window.api.invoke('atualizacao:estado').then(setAtualizacao)
    ler()
    const t = setInterval(ler, 30_000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-4 bg-marinho px-6 py-3 text-white">
        <Logo className="h-12 w-12" />
        <b className="text-lg">Saint Luiger</b>
        <span className="text-sm text-white/70">{estado.loja ? `Loja ${estado.loja.codigo} · ${estado.loja.nome}` : ''}</span>
        <span className="ml-auto flex items-center gap-3">
          <Avatar nome={u.nome} cor={u.cor} />
          <span className="text-sm leading-tight"><b className="block">{u.nome}</b><small className="text-white/70">{u.perfilNome}</small></span>
          <button type="button" onClick={aoSair} className="ml-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20">Sair</button>
        </span>
      </header>
      {atualizacao.situacao === 'baixando' && (
        <div className="bg-turquesa/15 px-6 py-2 text-sm text-marinho">Baixando a versão {atualizacao.versaoNova} ({atualizacao.percentual ?? 0}%). Você pode continuar trabalhando.</div>
      )}
      {atualizacao.situacao === 'pronta' && (
        <div className="flex items-center gap-4 bg-turquesa/15 px-6 py-2 text-sm text-marinho">
          <span>Versão {atualizacao.versaoNova} pronta. Ela será instalada quando o programa for fechado.</span>
          <button type="button" onClick={() => void window.api.invoke('atualizacao:instalar', sessao.token)} className="rounded-lg bg-marinho px-3 py-1 font-semibold text-white">Reiniciar e atualizar agora</button>
        </div>
      )}
      <main className="grid flex-1 grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6 overflow-auto p-8 max-[1000px]:grid-cols-1">
        <section className="space-y-4">
          <h1 className="text-3xl font-bold tracking-tight">Olá, {u.nome.split(' ')[0]}!</h1>
          <p className="text-suave">Login funcionando. As telas de trabalho chegam nas próximas etapas.</p>
          <div className="rounded-2xl bg-white p-6 ring-1 ring-linha">
            <h2 className="mb-3 text-lg font-bold">O que o seu perfil pode fazer</h2>
            <div className="space-y-3">
              {grupos.map((g) => (
                <div key={g}>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-suave">{g}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {PERMISSOES.filter((p) => p[0] === g).map((p) => {
                      const tem = sessao.permissoes.includes(p[1])
                      return (
                        <span key={p[1]} className={`rounded-full px-3 py-1 text-sm ${tem ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'bg-fundo text-suave/70 line-through'}`}>
                          {p[2]}
                        </span>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <aside className="space-y-4">
          <div className="rounded-2xl bg-white p-6 ring-1 ring-linha">
            <h2 className="mb-3 text-lg font-bold">Este computador</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-suave">Empresa</dt><dd className="font-semibold">{estado.empresa?.fantasia}</dd></div>
              <div className="flex justify-between"><dt className="text-suave">CNPJ</dt><dd className="font-semibold">{estado.empresa?.cnpj}</dd></div>
              <div className="flex justify-between"><dt className="text-suave">Terminal</dt><dd className="font-semibold">{estado.terminal?.numero}</dd></div>
              <div className="flex justify-between"><dt className="text-suave">Operador nº</dt><dd className="font-semibold">{u.codigo}</dd></div>
              <div className="flex justify-between"><dt className="text-suave">Sessão válida até</dt><dd className="font-semibold">{new Date(sessao.expiraEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</dd></div>
              <div className="flex justify-between"><dt className="text-suave">Versão</dt><dd className="font-semibold">{estado.versao}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-suave">Atualização</dt><dd className="text-right font-semibold">{{ inativa: '—', procurando: 'procurando…', atualizada: 'em dia', baixando: 'baixando', pronta: 'pronta para instalar', erro: `sem conexão (${atualizacao.mensagem ?? ''})` }[atualizacao.situacao]}</dd></div>
            </dl>
          </div>
          <div className="rounded-2xl bg-white p-6 ring-1 ring-linha">
            <h2 className="mb-3 text-lg font-bold">Próximas etapas</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-suave">{PROXIMAS.map((p) => <li key={p}>{p}</li>)}</ol>
          </div>
        </aside>
      </main>
    </div>
  )
}
