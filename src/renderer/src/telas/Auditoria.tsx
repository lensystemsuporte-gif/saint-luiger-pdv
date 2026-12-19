import { useEffect, useMemo, useState } from 'react'
import type { AuditoriaLinha, SessaoInfo } from '../../../shared/ipc'
import { mensagemDe } from '../util'

const NOMES: Record<string, string> = {
  LOGIN_OK: 'Entrou no sistema', LOGIN_FALHA: 'PIN errado', LOGIN_BLOQUEADO: 'Login bloqueado', LOGIN_RECUSADO: 'Login recusado', LOGOUT: 'Saiu do sistema',
  VENDA_CANCELADA: 'Venda cancelada', DESCONTO_CONCEDIDO: 'Desconto concedido', PRECO_ALTERADO: 'Preço alterado', CAIXA_ABERTO: 'Caixa aberto', CAIXA_FECHADO: 'Caixa fechado',
  ESTOQUE_AJUSTE: 'Ajuste de estoque', ESTOQUE_MINIMO: 'Estoque mínimo alterado', PRODUTO_CRIADO: 'Produto cadastrado', PRODUTO_EDITADO: 'Produto editado', PRODUTO_EXCLUIDO: 'Produto excluído',
  PRODUTOS_IMPORTADOS: 'Produtos importados', USUARIO_CRIADO: 'Funcionário cadastrado', USUARIO_EDITADO: 'Funcionário editado', USUARIO_DESATIVADO: 'Funcionário desativado',
  USUARIO_PIN_REDEFINIDO: 'PIN redefinido', PERMISSOES_ALTERADAS: 'Permissões alteradas', AUTORIZACAO_OK: 'Gerente autorizou', AUTORIZACAO_RECUSADA: 'Autorização recusada',
  LANCAMENTO_CRIADO: 'Lançamento financeiro', LANCAMENTO_EDITADO: 'Lançamento editado', LANCAMENTO_EXCLUIDO: 'Lançamento excluído', LOJA_CRIADA: 'Loja criada', LOJA_EDITADA: 'Loja editada',
}
/** Ações que merecem atenção do dono. */
export const ACOES_ALERTA = new Set(['VENDA_CANCELADA', 'DESCONTO_CONCEDIDO', 'PRECO_ALTERADO', 'LOGIN_FALHA', 'LOGIN_BLOQUEADO', 'AUTORIZACAO_RECUSADA', 'ESTOQUE_AJUSTE', 'LANCAMENTO_EXCLUIDO', 'PRODUTO_EXCLUIDO', 'PERMISSOES_ALTERADAS', 'USUARIO_PIN_REDEFINIDO'])
export const nomeAcao = (a: string): string => NOMES[a] ?? a.replace(/_/g, ' ').toLowerCase()
const quando = (iso: string): string => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** `somenteAlertas` = Central de alertas (só o que merece atenção); senão, o registro completo. */
export function Auditoria({ sessao, somenteAlertas = false }: { sessao: SessaoInfo; somenteAlertas?: boolean }) {
  const [dias, setDias] = useState(7)
  const [lista, setLista] = useState<AuditoriaLinha[]>([])
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  useEffect(() => { void window.api.invoke('auditoria:listar', sessao.token, dias).then((x) => { setLista(x); setErro('') }).catch((e) => setErro(mensagemDe(e))) }, [sessao.token, dias])
  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return lista.filter((l) => (!somenteAlertas || ACOES_ALERTA.has(l.acao)) && (!b || `${nomeAcao(l.acao)} ${l.detalhe} ${l.usuarioNome ?? ''}`.toLowerCase().includes(b)))
  }, [lista, busca, somenteAlertas])
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">{somenteAlertas ? 'Central de alertas' : 'Auditoria'}</h1>
          <p className="mt-1 text-suave">{somenteAlertas ? 'Cancelamentos, descontos, preços alterados, PIN errado e outras ações que merecem atenção.' : 'Tudo o que foi feito no sistema: quem, quando e o quê.'}</p></div>
        <select aria-label="Período" value={dias} onChange={(e) => setDias(Number(e.target.value))} className="entrada !h-10 !w-auto"><option value={1}>Últimas 24 horas</option><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option></select>
      </div>
      <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por ação, pessoa ou detalhe" aria-label="Buscar" className="entrada !h-10 !w-96" />
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      <section className="cartao overflow-hidden">
        <table className="tabela"><thead><tr><th>Quando</th><th>Ação</th><th>Quem</th><th>Detalhe</th><th>Autorizado por</th></tr></thead>
          <tbody>
            {visiveis.map((l) => (
              <tr key={l.id}><td className="whitespace-nowrap tabular-nums">{quando(l.data)}</td>
                <td><span className={`selo ${ACOES_ALERTA.has(l.acao) ? 'selo-aviso' : 'selo-neutro'}`}>{nomeAcao(l.acao)}</span></td>
                <td>{l.usuarioNome ?? '—'}</td><td className="text-suave">{l.detalhe}</td><td>{l.autorizadoPorNome ?? ''}</td></tr>
            ))}
            {visiveis.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-suave">{somenteAlertas ? 'Nenhum alerta neste período. Tudo tranquilo.' : 'Nada registrado neste período.'}</td></tr>}
          </tbody></table>
      </section>
    </div>
  )
}
