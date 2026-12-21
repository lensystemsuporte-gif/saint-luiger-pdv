import { BotaoTema } from './BotaoTema'
import type { EstadoApp, SessaoInfo } from '../../../shared/ipc'
import { Avatar } from './Avatar'
import { Icone } from './Icones'
import { Logo } from './Logo'

export type Tela = 'inicio' | 'pdv' | 'clientes' | 'promocoes' | 'alertas' | 'auditoria' | 'vendas' | 'produtos' | 'estoque' | 'funcionarios' | 'backup' | 'fechamentos' | 'relatorios' | 'financeiro' | 'contas' | 'chat' | 'ia' | 'lojas' | 'nuvem'

const MENU: { tela: Tela; rotulo: string; icone: 'inicio' | 'clientes' | 'promocoes' | 'alertas' | 'auditoria' | 'vendas' | 'produtos' | 'estoque' | 'equipe' | 'backup' | 'fechamentos' | 'relatorios' | 'financeiro' | 'contas' | 'lojas' | 'nuvem' | 'ia'; grupo: string; permissao?: string }[] = [
  { tela: 'inicio', rotulo: 'Painel', icone: 'inicio', grupo: 'Visão geral' },
  { tela: 'ia', rotulo: 'Assistente IA', icone: 'ia', grupo: 'Visão geral', permissao: 'ia.usar' },
  { tela: 'alertas', rotulo: 'Central de alertas', icone: 'alertas', grupo: 'Visão geral', permissao: 'auditoria.ver' },
  { tela: 'vendas', rotulo: 'Vendas', icone: 'vendas', grupo: 'Operação', permissao: 'vendas.ver' },
  { tela: 'fechamentos', rotulo: 'Caixas', icone: 'fechamentos', grupo: 'Operação', permissao: 'caixa.ver' },
  { tela: 'produtos', rotulo: 'Produtos', icone: 'produtos', grupo: 'Operação', permissao: 'produtos.ver' },
  { tela: 'estoque', rotulo: 'Estoque', icone: 'estoque', grupo: 'Operação', permissao: 'estoque.ver' },
  { tela: 'clientes', rotulo: 'Clientes', icone: 'clientes', grupo: 'Operação', permissao: 'clientes.ver' },
  { tela: 'promocoes', rotulo: 'Promoções', icone: 'promocoes', grupo: 'Operação', permissao: 'promocoes.gerenciar' },
  { tela: 'financeiro', rotulo: 'Fluxo de caixa', icone: 'financeiro', grupo: 'Financeiro', permissao: 'financeiro.ver' },
  { tela: 'contas', rotulo: 'Contas a pagar', icone: 'financeiro', grupo: 'Financeiro', permissao: 'financeiro.lancar' },
  { tela: 'chat', rotulo: 'Chat entre lojas', icone: 'clientes', grupo: 'Operação', permissao: 'chat.usar' },
  { tela: 'relatorios', rotulo: 'Relatórios', icone: 'relatorios', grupo: 'Financeiro', permissao: 'relatorios.ver' },
  { tela: 'lojas', rotulo: 'Lojas e metas', icone: 'lojas', grupo: 'Administração', permissao: 'lojas.gerenciar' },
  { tela: 'funcionarios', rotulo: 'Funcionários', icone: 'equipe', grupo: 'Administração', permissao: 'funcionarios.gerenciar' },
  { tela: 'auditoria', rotulo: 'Auditoria', icone: 'auditoria', grupo: 'Administração', permissao: 'auditoria.ver' },
  { tela: 'nuvem', rotulo: 'Nuvem', icone: 'nuvem', grupo: 'Administração', permissao: 'config.gerenciar' },
  { tela: 'backup', rotulo: 'Backup', icone: 'backup', grupo: 'Administração', permissao: 'config.gerenciar' },
]

/** Menu lateral das telas de gestão (o PDV usa a barra própria, BarraPdv). */
export function MenuLateral({ sessao, estado, tela, aoNavegar, aoSair }: { sessao: SessaoInfo; estado: EstadoApp; tela: Tela; aoNavegar: (t: Tela) => void; aoSair: () => void }) {
  const u = sessao.usuario
  const itens = MENU.filter((m) => !m.permissao || sessao.permissoes.includes(m.permissao))
  const grupos = [...new Set(itens.map((m) => m.grupo))]
  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-linha bg-papel">
      <div className="flex items-center gap-3 px-4 pb-2 pt-4">
        <Logo className="h-14 w-14" />
        <span className="min-w-0 leading-tight"><b className="block text-sm">Saint Luiger</b><small className="block text-xs text-suave">{estado.loja ? `Loja ${estado.loja.codigo} · ${estado.loja.nome}` : ''}</small></span>
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 overflow-auto px-2.5 pb-3" aria-label="Telas">
        {sessao.permissoes.includes('pdv.vender') && (
          <button type="button" onClick={() => aoNavegar('pdv')} className="mb-1 mt-1 flex h-10 items-center gap-2.5 rounded-lg bg-vermelho px-3 text-sm font-semibold text-white hover:bg-vermelho-esc">
            <Icone nome="pdv" /> Abrir PDV
          </button>
        )}
        {grupos.map((g) => (
          <div key={g} className="flex flex-col gap-0.5">
            <span className="px-2.5 pb-1.5 pt-4 text-[11px] font-bold uppercase tracking-wider text-suave/70">{g}</span>
            {itens.filter((m) => m.grupo === g).map((m) => (
              <button key={m.tela} type="button" onClick={() => aoNavegar(m.tela)} aria-current={tela === m.tela ? 'page' : undefined}
                className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm ${tela === m.tela ? 'bg-marinho-cl font-semibold text-marinho' : 'font-medium text-tinta/80 hover:bg-fundo'}`}>
                <Icone nome={m.icone} /> {m.rotulo}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-2.5 border-t border-linha p-3">
        <Avatar nome={u.nome} cor={u.cor} />
        <span className="min-w-0 flex-1 leading-tight"><b className="block truncate text-[13px]">{u.nome}</b><small className="text-xs text-suave">{u.perfilNome}</small></span>
        <BotaoTema compacto className="text-suave hover:bg-fundo hover:text-tinta" />
        <button type="button" onClick={aoSair} aria-label="Sair" title="Sair" className="grid h-9 w-9 place-items-center rounded-lg text-suave hover:bg-fundo hover:text-tinta"><Icone nome="sair" /></button>
      </div>
    </aside>
  )
}

/** Barra do PDV: tela cheia, com o essencial do caixa. */
export function BarraPdv({ sessao, estado, aoSair, aoGestao }: { sessao: SessaoInfo; estado: EstadoApp; aoSair: () => void; aoGestao?: () => void }) {
  const u = sessao.usuario
  return (
    <header className="flex items-center gap-4 bg-marinho px-5 py-2.5 text-white">
      <Logo className="h-11 w-11" />
      <b>Saint Luiger</b>
      <span className="text-sm text-white/70 max-[1100px]:hidden">{estado.loja ? `Loja ${estado.loja.codigo} · ${estado.loja.nome}` : ''}{estado.terminal ? ` · Terminal ${estado.terminal.numero}` : ''}</span>
      <span className="ml-auto flex items-center gap-3">
        <Avatar nome={u.nome} cor={u.cor} />
        <span className="text-sm leading-tight"><b className="block">{u.nome}</b><small className="text-white/70">Operador nº {u.codigo}</small></span>
        <BotaoTema compacto className="bg-white/10 text-white hover:bg-white/20" />
        {aoGestao && <button type="button" onClick={aoGestao} className="ml-2 h-9 rounded-lg bg-white/10 px-4 text-sm font-semibold hover:bg-white/20">Gestão</button>}
        <button type="button" onClick={aoSair} className="h-9 rounded-lg bg-white/10 px-4 text-sm font-semibold hover:bg-white/20">Sair</button>
      </span>
    </header>
  )
}
