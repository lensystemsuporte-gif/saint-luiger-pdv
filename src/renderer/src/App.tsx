import { useCallback, useEffect, useState } from 'react'
import type { EstadoApp, SessaoInfo } from '../../shared/ipc'
import { Configuracao } from './telas/Configuracao'
import { BarraPdv, MenuLateral, type Tela } from './componentes/Cabecalho'
import { Inicio } from './telas/Inicio'
import { Estoque } from './telas/Estoque'
import { Promocoes } from './telas/Promocoes'
import { Chat } from './telas/Chat'
import { Assistente } from './telas/Assistente'
import { ContasPagar } from './telas/ContasPagar'
import { Clientes } from './telas/Clientes'
import { Auditoria } from './telas/Auditoria'
import { Vendas } from './telas/Vendas'
import { Pdv } from './telas/Pdv'
import { Produtos } from './telas/Produtos'
import { Funcionarios } from './telas/Funcionarios'
import { Backup } from './telas/Backup'
import { Fechamentos } from './telas/Fechamentos'
import { Financeiro } from './telas/Financeiro'
import { Lojas } from './telas/Lojas'
import { Nuvem } from './telas/Nuvem'
import { Relatorios } from './telas/Relatorios'
import { Login } from './telas/Login'

/** A sessão fica só na memória da tela: fechou o programa, entra de novo. */
export function App() {
  const [estado, setEstado] = useState<EstadoApp | null>(null)
  const [sessao, setSessao] = useState<SessaoInfo | null>(null)
  const [aviso, setAviso] = useState('')
  const [tela, setTela] = useState<Tela>('inicio')

  const carregar = useCallback(() => window.api.invoke('app:estado').then(setEstado), [])
  useEffect(() => { void carregar() }, [carregar])

  // Confere a sessão de minuto em minuto: expirou ou o funcionário foi desativado → volta ao login.
  useEffect(() => {
    if (!sessao) return
    const t = setInterval(async () => {
      const s = await window.api.invoke('sessao:atual', sessao.token)
      if (!s) { setSessao(null); setAviso('Sua sessão terminou. Entre novamente.') }
    }, 60_000)
    return () => clearInterval(t)
  }, [sessao])

  const sair = async () => {
    if (sessao) await window.api.invoke('sessao:sair', sessao.token)
    setSessao(null)
    setAviso('')
    setTela('inicio')
  }

  if (!estado) return <div className="flex h-full items-center justify-center text-suave">Carregando…</div>
  if (!estado.configurado) return <Configuracao aoConcluir={() => void carregar()} />
  if (!sessao) return <Login estado={estado} aviso={aviso} aoEntrar={(s) => { setAviso(''); setSessao(s); setTela(s.usuario.perfilId === 'operador' ? 'pdv' : s.usuario.perfilId === 'estoquista' ? 'estoque' : 'inicio') }} />
  const temGestao = ['produtos.ver', 'estoque.ver', 'caixa.ver', 'relatorios.ver', 'financeiro.ver', 'funcionarios.gerenciar', 'lojas.gerenciar', 'config.gerenciar'].some((p) => sessao.permissoes.includes(p))
  if (tela === 'pdv' && sessao.permissoes.includes('pdv.vender')) {
    return (
      <div className="flex h-full flex-col">
        <BarraPdv sessao={sessao} estado={estado} aoSair={() => void sair()} aoGestao={temGestao ? () => setTela('inicio') : undefined} />
        <main className="min-h-0 flex-1"><Pdv sessao={sessao} /></main>
      </div>
    )
  }
  const corpo =
    tela === 'estoque' && sessao.permissoes.includes('estoque.ver') ? <Estoque sessao={sessao} />
    : tela === 'clientes' && sessao.permissoes.includes('clientes.ver') ? <Clientes sessao={sessao} />
    : tela === 'chat' && sessao.permissoes.includes('chat.usar') ? <Chat sessao={sessao} />
    : tela === 'ia' && sessao.permissoes.includes('ia.usar') ? <Assistente sessao={sessao} />
    : tela === 'contas' && sessao.permissoes.includes('financeiro.lancar') ? <ContasPagar sessao={sessao} />
    : tela === 'promocoes' && sessao.permissoes.includes('promocoes.gerenciar') ? <Promocoes sessao={sessao} />
    : tela === 'alertas' && sessao.permissoes.includes('auditoria.ver') ? <Auditoria sessao={sessao} somenteAlertas />
    : tela === 'auditoria' && sessao.permissoes.includes('auditoria.ver') ? <Auditoria sessao={sessao} />
    : tela === 'vendas' && sessao.permissoes.includes('vendas.ver') ? <Vendas sessao={sessao} />
    : tela === 'produtos' && sessao.permissoes.includes('produtos.ver') ? <Produtos sessao={sessao} />
    : tela === 'fechamentos' && sessao.permissoes.includes('caixa.ver') ? <Fechamentos sessao={sessao} />
    : tela === 'relatorios' && sessao.permissoes.includes('relatorios.ver') ? <Relatorios sessao={sessao} />
    : tela === 'financeiro' && sessao.permissoes.includes('financeiro.ver') ? <Financeiro sessao={sessao} />
    : tela === 'lojas' && sessao.permissoes.includes('lojas.gerenciar') ? <Lojas sessao={sessao} />
    : tela === 'nuvem' && sessao.permissoes.includes('config.gerenciar') ? <Nuvem sessao={sessao} />
    : tela === 'backup' && sessao.permissoes.includes('config.gerenciar') ? <Backup sessao={sessao} />
    : tela === 'funcionarios' && sessao.permissoes.includes('funcionarios.gerenciar') ? <Funcionarios sessao={sessao} />
    : <Inicio sessao={sessao} estado={estado} />
  return (
    <div className="flex h-full">
      <MenuLateral sessao={sessao} estado={estado} tela={tela} aoNavegar={setTela} aoSair={() => void sair()} />
      <main className="min-w-0 flex-1 overflow-auto">{corpo}</main>
    </div>
  )
}
