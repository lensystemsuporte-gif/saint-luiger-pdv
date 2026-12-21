/**
 * Catálogo de permissões do sistema (compartilhado entre o processo principal e a tela).
 * [grupo, chave, rótulo, sensível?]. Sensível = exige PIN de responsável quando o
 * operador não tem a permissão (desconto, cancelamento, sangria, etc.).
 */
export type Permissao = readonly [grupo: string, chave: string, rotulo: string, sensivel?: boolean]

export const PERMISSOES: readonly Permissao[] = [
  ['PDV', 'pdv.vender', 'Vender no PDV'],
  ['PDV', 'pdv.desconto', 'Conceder desconto', true],
  ['PDV', 'pdv.cancelar_venda', 'Cancelar venda finalizada', true],
  ['PDV', 'pdv.reimprimir', 'Reimprimir comprovante', true],
  ['PDV', 'pdv.vincular', 'Vincular código de barras no caixa', true],
  ['PDV', 'pdv.cliente', 'Vincular cliente à venda'],
  ['Caixa', 'caixa.abrir', 'Abrir caixa'],
  ['Caixa', 'caixa.sangria', 'Sangria e despesa pelo caixa', true],
  ['Caixa', 'caixa.fechar', 'Fechar caixa'],
  ['Caixa', 'caixa.ver', 'Ver fechamentos de caixa'],
  ['Caixa', 'caixa.reabrir', 'Desfazer fechamento de caixa (fechou errado)', true],
  ['Produtos', 'produtos.ver', 'Consultar produtos'],
  ['Produtos', 'produtos.editar', 'Cadastrar produtos e criar categorias'],
  ['Produtos', 'produtos.custo', 'Ver e mudar o custo (quanto a loja paga) — só donos'],
  ['Produtos', 'produtos.preco', 'Alterar preço de venda', true],
  ['Estoque', 'estoque.ver', 'Consultar estoque'],
  ['Estoque', 'estoque.movimentar', 'Entrada, saída, perda e transferência'],
  ['Estoque', 'estoque.ajustar', 'Ajuste de inventário', true],
  ['Gestão', 'painel.ver', 'Ver painel'],
  ['Gestão', 'vendas.ver', 'Ver histórico de vendas'],
  ['Gestão', 'financeiro.ver', 'Ver financeiro'],
  ['Gestão', 'financeiro.lancar', 'Lançar receitas e despesas'],
  ['Gestão', 'relatorios.ver', 'Ver relatórios'],
  ['Gestão', 'clientes.ver', 'Ver e editar clientes'],
  ['Gestão', 'promocoes.gerenciar', 'Gerenciar promoções', true],
  ['Gestão', 'todas_lojas', 'Ver dados de todas as lojas'],
  ['Gestão', 'chat.usar', 'Usar o chat entre lojas'],
  ['Gestão', 'ia.usar', 'Usar o assistente de IA'],
  ['Administração', 'funcionarios.gerenciar', 'Gerenciar funcionários'],
  ['Administração', 'permissoes.gerenciar', 'Editar permissões'],
  ['Administração', 'lojas.gerenciar', 'Gerenciar lojas e metas'],
  ['Administração', 'config.gerenciar', 'Configurações do sistema'],
  ['Administração', 'auditoria.ver', 'Ver auditoria'],
]

export const TODAS_PERMISSOES: readonly string[] = PERMISSOES.map((p) => p[1])

export const nomeDaPermissao = (chave: string): string => PERMISSOES.find((p) => p[1] === chave)?.[2] ?? chave

export interface PerfilPadrao {
  id: string
  nome: string
  /** Perfil de sistema: não pode ser excluído nem perder permissões automáticas. */
  sistema: boolean
  permissoes: readonly string[]
}

const SEM_ADMIN = ['permissoes.gerenciar', 'lojas.gerenciar', 'config.gerenciar', 'todas_lojas']

/** Os quatro perfis pedidos no projeto. Depois de criados, o administrador pode editar cada um. */
export const PERFIS_PADRAO: readonly PerfilPadrao[] = [
  { id: 'admin', nome: 'Administrador', sistema: true, permissoes: TODAS_PERMISSOES },
  { id: 'gerente', nome: 'Gerente', sistema: false, permissoes: TODAS_PERMISSOES.filter((p) => !SEM_ADMIN.includes(p)) },
  {
    id: 'operador',
    nome: 'Operador de caixa',
    sistema: false,
    permissoes: ['pdv.vender', 'pdv.cliente', 'caixa.abrir', 'caixa.fechar', 'produtos.ver', 'produtos.editar', 'estoque.ver', 'chat.usar'],
  },
  {
    id: 'estoquista',
    nome: 'Estoquista',
    sistema: false,
    permissoes: ['produtos.ver', 'estoque.ver', 'estoque.movimentar', 'chat.usar'],
  },
]

/** Perfis que mexem em dinheiro, preço e configuração exigem PIN mais longo. */
export const PERFIS_PIN_FORTE: readonly string[] = ['admin', 'gerente']
