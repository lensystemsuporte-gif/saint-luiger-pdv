/** Contrato entre a tela (renderer) e o processo principal. Só estes canais existem. */

export interface UsuarioLogin {
  id: string
  codigo: number
  nome: string
  perfilId: string
  perfilNome: string
  lojaId: string | null
  cor: string
}

export interface UsuarioSessao {
  id: string
  codigo: number
  nome: string
  perfilId: string
  perfilNome: string
  lojaId: string | null
  lojaNome: string | null
  cor: string
}

export interface SessaoInfo {
  token: string
  usuario: UsuarioSessao
  permissoes: string[]
  expiraEm: string
}

export type ResultadoLogin =
  | { ok: true; sessao: SessaoInfo }
  | { ok: false; motivo: 'pin_incorreto'; tentativasRestantes: number }
  | { ok: false; motivo: 'bloqueado'; bloqueadoSegundos: number }
  | { ok: false; motivo: 'inativo' }

export interface EstadoApp {
  versao: string
  configurado: boolean
  empresa: { fantasia: string; razao: string; cnpj: string } | null
  loja: { id: string; codigo: string; nome: string } | null
  terminal: { id: string; numero: number } | null
}

export interface EstadoAtualizacao {
  situacao: 'inativa' | 'procurando' | 'atualizada' | 'baixando' | 'pronta' | 'erro'
  versaoNova?: string
  percentual?: number
  mensagem?: string
}

export interface DadosConfiguracaoInicial {
  empresa: {
    razao: string
    fantasia: string
    cnpj: string
    ie: string
    endereco: string
    cidade: string
    uf: string
    cep: string
    telefone: string
  }
  lojaNome: string
  adminNome: string
  adminPin: string
}

export type ResultadoConfiguracao = { ok: true } | { ok: false; erros: Record<string, string> }

export interface LojaResumo {
  id: string
  codigo: string
  nome: string
}

/** canal → { args, ret } */
export interface Canais {
  'app:estado': { args: []; ret: EstadoApp }
  'setup:concluir': { args: [DadosConfiguracaoInicial]; ret: ResultadoConfiguracao }
  'login:usuarios': { args: []; ret: { usuarios: UsuarioLogin[]; lojas: LojaResumo[] } }
  'login:entrar': { args: [usuarioId: string, pin: string]; ret: ResultadoLogin }
  'sessao:atual': { args: [token: string]; ret: SessaoInfo | null }
  'sessao:sair': { args: [token: string]; ret: void }
  'atualizacao:estado': { args: []; ret: EstadoAtualizacao }
  'atualizacao:instalar': { args: [token: string]; ret: boolean }
}

export type Canal = keyof Canais

export const CANAIS: readonly Canal[] = [
  'app:estado',
  'setup:concluir',
  'login:usuarios',
  'login:entrar',
  'sessao:atual',
  'sessao:sair',
  'atualizacao:estado',
  'atualizacao:instalar',
]

export interface ApiExposta {
  invoke<K extends Canal>(canal: K, ...args: Canais[K]['args']): Promise<Canais[K]['ret']>
}
