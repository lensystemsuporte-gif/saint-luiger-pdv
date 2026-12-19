import { useEffect, useState } from 'react'
import type { MetaMes, PainelBackup, SaldoEstoque } from '../../../shared/ipc'
import { Painel } from './Painel'
import { horasDesde } from './Backup'
import { formatarReais } from '../../../core/dinheiro'
import { PERMISSOES } from '../../../shared/permissoes'
import type { EstadoApp, EstadoAtualizacao, SessaoInfo } from '../../../shared/ipc'

const PROXIMAS = [
  'Sincronização entre as lojas',
]

export function Inicio({ sessao, estado }: { sessao: SessaoInfo; estado: EstadoApp }) {
  const u = sessao.usuario
  const grupos = [...new Set(PERMISSOES.map((p) => p[0]))]
  const [alertas, setAlertas] = useState<SaldoEstoque[]>([])
  useEffect(() => {
    if (sessao.permissoes.includes('estoque.ver')) void window.api.invoke('estoque:saldos', sessao.token).then((l) => setAlertas(l.filter((i) => i.status !== 'ok')))
  }, [sessao])
  const [meta, setMeta] = useState<MetaMes | null>(null)
  useEffect(() => {
    if (sessao.permissoes.includes('relatorios.ver')) void window.api.invoke('metas:mes', sessao.token).then(setMeta).catch(() => undefined)
  }, [sessao])
  const [backup, setBackup] = useState<PainelBackup | null>(null)
  useEffect(() => {
    if (sessao.permissoes.includes('config.gerenciar')) void window.api.invoke('backup:listar', sessao.token).then(setBackup).catch(() => undefined)
  }, [sessao])
  const horasBackup = backup ? horasDesde(backup.ultimoEm) : 0
  const [atualizacao, setAtualizacao] = useState<EstadoAtualizacao>({ situacao: 'inativa' })
  useEffect(() => {
    const ler = () => void window.api.invoke('atualizacao:estado').then(setAtualizacao)
    ler()
    const t = setInterval(ler, 30_000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="flex min-h-full flex-col">
      {atualizacao.situacao === 'baixando' && (
        <div className="bg-turquesa-cl px-8 py-2 text-sm text-marinho">Baixando a versão {atualizacao.versaoNova} ({atualizacao.percentual ?? 0}%). Você pode continuar trabalhando.</div>
      )}
      {atualizacao.situacao === 'pronta' && (
        <div className="flex items-center gap-4 bg-turquesa-cl px-8 py-2 text-sm text-marinho">
          <span>Versão {atualizacao.versaoNova} pronta. Ela será instalada quando o programa for fechado.</span>
          <button type="button" onClick={() => void window.api.invoke('atualizacao:instalar', sessao.token)} className="rounded-lg bg-marinho px-3 py-1 font-semibold text-white">Reiniciar e atualizar agora</button>
        </div>
      )}
      {sessao.permissoes.includes('relatorios.ver') && <div className="mx-auto w-full max-w-[1320px] px-8 pt-6"><Painel sessao={sessao} alertasEstoque={alertas.length} /></div>}
      <div className="mx-auto grid w-full max-w-[1320px] flex-1 grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 px-8 pb-10 pt-6 max-[1000px]:grid-cols-1">
        <section className="space-y-4">
          {!sessao.permissoes.includes('relatorios.ver') && <div><h1 className="text-2xl font-bold tracking-tight">Olá, {u.nome.split(' ')[0]}!</h1>
          <p className="mt-1 text-suave">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>}
          {meta && (() => {
            const pct = Math.min(100, Math.round((meta.vendidoCentavos / meta.metaCentavos) * 100))
            const esperado = Math.round((meta.metaCentavos * meta.diaDoMes) / meta.diasNoMes)
            const emDia = meta.vendidoCentavos >= esperado
            return (
              <div className="cartao p-5">
                <div className="flex items-baseline justify-between"><h2 className="text-[15px] font-bold">Meta do mês · {meta.lojaNome}</h2><b className="text-xl tabular-nums">{pct}%</b></div>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-fundo" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da meta do mês"><div className={`h-full rounded-full ${meta.vendidoCentavos >= meta.metaCentavos ? 'bg-ok' : 'bg-turquesa'}`} style={{ width: `${pct}%` }} /></div>
                <p className="mt-2 text-sm text-suave">Vendido <b className="text-tinta">{formatarReais(meta.vendidoCentavos)}</b> de {formatarReais(meta.metaCentavos)}.
                  {meta.vendidoCentavos >= meta.metaCentavos ? ' Meta batida! 🎉' : emDia ? ' Você está no ritmo.' : ` Para estar no ritmo, já seriam ${formatarReais(esperado)}.`}</p>
              </div>
            )
          })()}
          <div className="cartao p-5">
            <h2 className="mb-3 text-[15px] font-bold">O que o seu perfil pode fazer</h2>
            <div className="space-y-3">
              {grupos.map((g) => (
                <div key={g}>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-suave">{g}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {PERMISSOES.filter((p) => p[0] === g).map((p) => {
                      const tem = sessao.permissoes.includes(p[1])
                      return (
                        <span key={p[1]} className={`rounded-full px-2.5 py-1 text-[13px] font-medium ${tem ? 'bg-ok-cl text-ok' : 'bg-fundo text-suave/70 line-through'}`}>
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
          <div className="cartao p-5">
            <h2 className="mb-3 text-[15px] font-bold">Este computador</h2>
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
          {backup && (horasBackup === null || horasBackup > 36) && (
            <div className="cartao border-vermelho/40 p-5">
              <h2 className="mb-1 text-[15px] font-bold text-vermelho">Backup atrasado</h2>
              <p className="text-sm text-suave">{horasBackup === null ? 'Ainda não há nenhum backup.' : 'Faz mais de um dia e meio sem backup.'} Abra <b>Backup</b> no menu e faça um agora.</p>
            </div>
          )}
          {alertas.length > 0 && (
            <div className="cartao border-amber-300 p-5">
              <h2 className="mb-1 text-[15px] font-bold">Estoque baixo{estado.loja ? ` — Loja ${estado.loja.codigo}` : ''}</h2>
              <p className="mb-3 text-sm text-suave">{alertas.length} produto(s) pedem atenção.</p>
              <ul className="space-y-1 text-sm">{alertas.slice(0, 6).map((a) => <li key={a.produtoId} className="flex justify-between"><span>{a.nome}</span><b className={a.status === 'baixo' ? 'text-amber-700' : 'text-vermelho'}>{a.status === 'baixo' ? 'baixo' : a.status}</b></li>)}</ul>
              {alertas.length > 6 && <p className="mt-2 text-xs text-suave">e mais {alertas.length - 6} na tela Estoque.</p>}
            </div>
          )}
          <div className="cartao p-5">
            <h2 className="mb-3 text-[15px] font-bold">Próximas etapas</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-suave">{PROXIMAS.map((p) => <li key={p}>{p}</li>)}</ol>
          </div>
        </aside>
      </div>
    </div>
  )
}
