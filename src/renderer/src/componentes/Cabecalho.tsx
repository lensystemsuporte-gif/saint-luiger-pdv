import type { EstadoApp, SessaoInfo } from '../../../shared/ipc'
import { Avatar } from './Avatar'
import { Logo } from './Logo'

export type Tela = 'inicio' | 'pdv' | 'produtos' | 'estoque'

const MENU: { tela: Tela; rotulo: string; permissao?: string }[] = [
  { tela: 'inicio', rotulo: 'Início' },
  { tela: 'pdv', rotulo: 'PDV', permissao: 'pdv.vender' },
  { tela: 'produtos', rotulo: 'Produtos', permissao: 'produtos.ver' },
  { tela: 'estoque', rotulo: 'Estoque', permissao: 'estoque.ver' },
]

export function Cabecalho({ sessao, estado, tela, aoNavegar, aoSair }: { sessao: SessaoInfo; estado: EstadoApp; tela: Tela; aoNavegar: (t: Tela) => void; aoSair: () => void }) {
  const u = sessao.usuario
  return (
    <header className="flex items-center gap-4 bg-marinho px-6 py-3 text-white">
      <Logo className="h-12 w-12" />
      <b className="text-lg">Saint Luiger</b>
      <span className="text-sm text-white/70 max-[1100px]:hidden">{estado.loja ? `Loja ${estado.loja.codigo} · ${estado.loja.nome}` : ''}</span>
      <nav className="ml-4 flex gap-1" aria-label="Telas">
        {MENU.filter((m) => !m.permissao || sessao.permissoes.includes(m.permissao)).map((m) => (
          <button
            key={m.tela}
            type="button"
            onClick={() => aoNavegar(m.tela)}
            aria-current={tela === m.tela ? 'page' : undefined}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tela === m.tela ? 'bg-white text-marinho' : 'text-white/80 hover:bg-white/10'}`}
          >
            {m.rotulo}
          </button>
        ))}
      </nav>
      <span className="ml-auto flex items-center gap-3">
        <Avatar nome={u.nome} cor={u.cor} />
        <span className="text-sm leading-tight"><b className="block">{u.nome}</b><small className="text-white/70">{u.perfilNome}</small></span>
        <button type="button" onClick={aoSair} className="ml-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20">Sair</button>
      </span>
    </header>
  )
}
