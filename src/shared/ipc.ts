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

export interface CategoriaLinha {
  id: string
  nome: string
  precoPadraoCentavos: number | null
  produtos: number
}

export interface ProdutoDados {
  id?: string
  nome: string
  categoriaId: string | null
  unidade: 'UN' | 'KG'
  precoCentavos: number
  custoCentavos: number
  fornecedor: string
  ativo: boolean
  codigos: string[]
  /** Foto do produto (imagem pequena em data URL). undefined = não mexe; null = remove. */
  foto?: string | null
  /** Código do produto na etiqueta da balança (PLU). null = sem código. */
  plu?: number | null
  /** Quantidade em estoque desta loja (em milésimos). undefined = não mexe. */
  estoqueMilli?: number
}

export interface ProdutoLinha extends ProdutoDados {
  id: string
  /** Preço de promoção vigente hoje nesta loja (null se não houver). */
  promoCentavos?: number | null
  plu?: number | null
  /** Saldo atual em estoque nesta loja (milésimos). */
  saldoMilli?: number
  categoriaNome: string | null
  atualizadoEm: string
  versao: number
}

export interface PromocaoDados { id?: string; produtoId: string; precoPromoCentavos: number; inicio: string; fim: string; ativo: boolean }
export interface PromocaoLinha {
  id: string; produtoId: string; produtoNome: string; precoNormalCentavos: number; precoPromoCentavos: number
  inicio: string; fim: string; ativo: boolean; situacao: 'vigente' | 'agendada' | 'encerrada' | 'pausada'
}

export interface ContaPagarDados { id?: string; descricao: string; fornecedor: string; valorCentavos: number; vencimento: string }
export interface ContaPagarLinha {
  id: string; descricao: string; fornecedor: string; valorCentavos: number; vencimento: string; pagoEm: string | null
  situacao: 'vencida' | 'vence_hoje' | 'a_vencer' | 'paga'
}

export interface ChatMensagem { id: string; lojaId: string; lojaNome: string; autorNome: string; texto: string; criadoEm: string; minha: boolean }

export interface FiltroProdutos {
  busca?: string
  categoriaId?: string
  incluirInativos?: boolean
}

export interface LinhaImportacao {
  linha: number
  nome: string
  acao: 'criar' | 'atualizar' | 'igual' | 'erro'
  mensagem?: string
}
export interface ResultadoImportacao {
  aplicado: boolean
  erroGeral?: string
  linhas: LinhaImportacao[]
  criar: number
  atualizar: number
  iguais: number
  erros: number
  categoriasNovas: string[]
}

export interface LancamentoDados { id?: string; tipo: 'receita' | 'despesa'; categoria: string; descricao: string; valorCentavos: number; data: string }
export interface LancamentoLinha extends LancamentoDados { id: string; usuarioNome: string }
export interface ResumoFinanceiro {
  tipo: TipoPeriodo
  de: string
  ate: string
  vendasCentavos: number
  custoCentavos: number
  lucroBrutoCentavos: number
  despesasCaixaCentavos: number
  receitasExtrasCentavos: number
  despesasLancadasCentavos: number
  resultadoCentavos: number
  despesasPorCategoria: { categoria: string; valorCentavos: number }[]
  lancamentos: LancamentoLinha[]
}
export interface VendaHistorico {
  id: string
  numero: number
  criadaEm: string
  totalCentavos: number
  descontoCentavos: number
  status: 'concluida' | 'cancelada'
  operadorNome: string
  qtdItens: number
  formas: string[]
}
export interface VendaDetalhe {
  id: string
  numero: number
  criadaEm: string
  totalCentavos: number
  descontoCentavos: number
  status: 'concluida' | 'cancelada'
  operadorNome: string
  motivoCancelamento: string | null
  canceladaEm: string | null
  itens: { nome: string; unidade: 'UN' | 'KG'; qtdMilli: number; precoCentavos: number; totalCentavos: number }[]
  pagamentos: { forma: string; valorCentavos: number; recebidoCentavos: number }[]
}
export interface AuditoriaLinha { id: string; data: string; acao: string; detalhe: string; usuarioNome: string | null; autorizadoPorNome: string | null }
export interface PainelDados {
  dias: number
  faturamentoCentavos: number
  faturamentoAnteriorCentavos: number
  vendas: number
  vendasAnterior: number
  produtos: number
  produtosAnterior: number
  despesasCentavos: number
  resultadoCentavos: number
  caixasAbertos: number
  porDia: { data: string; totalCentavos: number }[]
  pagamentos: { forma: string; totalCentavos: number }[]
  maisVendidos: { nome: string; qtdMilli: number; totalCentavos: number }[]
}
export interface RelatorioVendas {
  tipo: TipoPeriodo
  de: string
  ate: string
  vendas: number
  totalCentavos: number
  lucroCentavos: number
  produtos: { produtoId: string; nome: string; unidade: 'UN' | 'KG'; qtdMilli: number; totalCentavos: number; lucroCentavos: number }[]
  porCategoria: { nome: string; totalCentavos: number }[]
  porHora: { hora: number; vendas: number; totalCentavos: number }[]
}

export interface LojaDados { id?: string; nome: string; endereco: string; cidade: string; uf: string; cep: string; telefone: string; metaMensalCentavos: number; ativa: boolean }
export interface LojaLinha extends LojaDados { id: string; codigo: string; vendidoMesCentavos: number }
export interface MetaMes { lojaNome: string; metaCentavos: number; vendidoCentavos: number; diasNoMes: number; diaDoMes: number }

export interface EstadoNuvem {
  lojaId: string
  terminalId: string
  email: string
  conectado: boolean
  conectadaEm: string | null
  pendentes: number
  comProblema: number
  ultimoEnvioEm: string | null
  erro: string
  cofreDisponivel: boolean
}
export interface ProblemaEnvio { entidade: string; entidadeId: string; erro: string }
export interface ResultadoEnvio { enviados: number; pendentes: number; comProblema: number; erro: string }
export type ResultadoNuvem = { ok: true } | { ok: false; mensagem: string }

export interface MensagemIA { role: 'user' | 'assistant'; content: string }
export interface AcaoIA { id: string; tipo: 'lancamento' | 'preco' | 'custo' | 'produto' | 'estoque'; resumo: string; aviso?: string; detalhe?: string }
export type RespostaIA = { ok: true; resposta: string; acoes: AcaoIA[] } | { ok: false; mensagem: string }
export type ResultadoSalvar = { ok: true; id: string } | { ok: false; erros: Record<string, string> }

export interface CaixaSessao {
  id: string
  numero: number
  abertaEm: string
  valorInicialCentavos: number
  operadorNome: string
}

export interface ResumoCaixa {
  sessao: CaixaSessao
  vendas: number
  totalVendidoCentavos: number
  porForma: Record<string, number>
  suprimentoCentavos: number
  sangriaCentavos: number
  despesaCentavos: number
  esperadoDinheiroCentavos: number
}

export interface ResultadoFechamento {
  numero: number
  resumo: ResumoCaixa
  contadoCentavos: number
  diferencaCentavos: number
}

export interface ClienteDados { id?: string; nome: string; telefone: string; cpf: string; limiteCentavos: number; ativo: boolean }
export interface ClienteLinha extends ClienteDados { id: string; saldoCentavos: number }
export interface ClienteMovimento { id: string; tipo: 'fiado' | 'pagamento'; valorCentavos: number; forma: string; criadoEm: string; vendaNumero: number | null; vendaCancelada: boolean; usuarioNome: string }
export interface VendaEntrada {
  /** Gerado pela tela (UUID). Reenviar a mesma venda nunca duplica. */
  id: string
  /** avulso: só com o produto ID_AVULSO (nome e preço digitados). totalCentavos: valor impresso na etiqueta da balança. */
  itens: { produtoId: string; qtdMilli: number; avulso?: { nome: string; precoCentavos: number }; totalCentavos?: number }[]
  pagamentos: { forma: 'dinheiro' | 'pix' | 'cartao_debito' | 'cartao_credito' | 'fiado'; valorCentavos: number }[]
  /** Obrigatório quando há pagamento "fiado". */
  clienteId?: string
  /** Desconto no total da venda. Exige a permissão de desconto ou o PIN de um gerente. */
  desconto?: { centavos: number; motivo: string }
  pinGerente?: string
}

export interface VendaLinha {
  id: string
  numero: number
  criadaEm: string
  totalCentavos: number
  descontoCentavos: number
  status: 'concluida' | 'cancelada'
  formas: string[]
  operadorNome: string
}

export interface MovimentoCaixaEntrada {
  tipo: 'sangria' | 'suprimento' | 'despesa'
  valorCentavos: number
  motivo: string
  pinGerente?: string
}

export interface VendaResultado {
  id: string
  numero: number
  totalCentavos: number
  trocoCentavos: number
  repetida: boolean
}

export type StatusEstoque = 'ok' | 'baixo' | 'zerado' | 'negativo'

export interface SaldoEstoque {
  produtoId: string
  nome: string
  categoriaNome: string | null
  unidade: 'UN' | 'KG'
  saldoMilli: number
  minimoMilli: number
  status: StatusEstoque
}

export interface ValidadeLinha { produtoId: string; nome: string; unidade: 'UN' | 'KG'; lote: string | null; validade: string; qtdMilli: number; dias: number }
export interface MovimentoEstoque {
  id: string
  tipo: string
  qtdMilli: number
  motivo: string
  usuarioNome: string | null
  criadoEm: string
}

export interface DadosConfiguracaoInicial {
  /** Número da loja deste computador (2 dígitos). Padrão "01"; a segunda loja usa "02", e assim por diante. */
  lojaCodigo?: string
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

export interface FuncionarioLinha {
  id: string
  codigo: number
  nome: string
  perfilId: string
  perfilNome: string
  lojaId: string | null
  lojaNome: string | null
  cor: string
  ativo: boolean
  /** ISO, só quando o bloqueio por PIN errado ainda está valendo. */
  bloqueadoAte: string | null
  ultimoAcesso: string | null
}

export interface FuncionarioDados {
  id?: string
  nome: string
  perfilId: string
  /** null = administração (todas as lojas). */
  lojaId: string | null
  /** Obrigatório ao cadastrar; ao editar, preencher redefine o PIN. */
  pin?: string
}

export interface PerfilLinha {
  id: string
  nome: string
  sistema: boolean
  permissoes: string[]
  funcionarios: number
}

export type TipoBackup = 'auto' | 'fechamento' | 'manual' | 'seguranca'

export interface InfoBackup {
  nome: string
  tipo: TipoBackup
  tamanhoBytes: number
  /** ISO. */
  criadoEm: string
}

export interface PainelBackup {
  backups: InfoBackup[]
  pasta: string
  pastaExtra: string | null
  ultimoEm: string | null
}

export type TipoPeriodo = 'dia' | 'semana' | 'mes'

export interface RelatorioPeriodo {
  tipo: TipoPeriodo
  /** Datas locais AAAA-MM-DD, início e fim (inclusive). */
  de: string
  ate: string
  lojaNome: string
  geradoEm: string
  vendas: number
  canceladas: number
  canceladasCentavos: number
  brutoCentavos: number
  descontosCentavos: number
  totalCentavos: number
  ticketMedioCentavos: number
  porForma: Record<string, number>
  porOperador: { usuarioId: string; nome: string; vendas: number; totalCentavos: number }[]
  porDia: { dia: string; vendas: number; totalCentavos: number }[]
  sangriaCentavos: number
  suprimentoCentavos: number
  despesaCentavos: number
  caixas: { numero: number; operador: string; abertaEm: string; fechadaEm: string | null; inicialCentavos: number; esperadoCentavos: number | null; contadoCentavos: number | null; diferencaCentavos: number | null }[]
  diferencaTotalCentavos: number
  /** Produtos vendidos no período (vendas concluídas), do que mais vendeu para o que menos vendeu. */
  produtos: { nome: string; unidade: 'UN' | 'KG'; qtdMilli: number; totalCentavos: number }[]
  /** Totais por categoria (a "família" do cupom). */
  categorias: { nome: string; qtdMilli: number; totalCentavos: number }[]
  /** Soma dos valores iniciais (troco) dos caixas abertos no período. */
  inicialCentavos: number
}

export interface PainelImpressoras {
  nomes: string[]
  atual: string | null
  /** Largura da bobina em mm (80 ou 58). */
  bobina: 58 | 80
  /** Fechamento impresso com a lista de todos os produtos vendidos (gasta mais papel). */
  produtos: boolean
  /** direta = texto ESC/POS na térmica (recomendado); windows = pelo driver do Windows. */
  modo: 'direta' | 'windows'
}

/** canal → { args, ret } */
export interface Canais {
  'app:estado': { args: []; ret: EstadoApp }
  'setup:concluir': { args: [DadosConfiguracaoInicial]; ret: ResultadoConfiguracao }
  'login:usuarios': { args: []; ret: { usuarios: UsuarioLogin[]; lojas: LojaResumo[] } }
  'login:entrar': { args: [usuarioId: string, pin: string]; ret: ResultadoLogin }
  'sessao:atual': { args: [token: string]; ret: SessaoInfo | null }
  'sessao:sair': { args: [token: string]; ret: void }
  'fechamentos:relatorio': { args: [token: string, tipo: TipoPeriodo, referencia: string]; ret: RelatorioPeriodo }
  'impressao:impressoras': { args: [token: string]; ret: Promise<PainelImpressoras> }
  'impressao:definir': { args: [token: string, nome: string | null]; ret: void }
  'impressao:bobina': { args: [token: string, mm: number]; ret: void }
  'impressao:modo': { args: [token: string, modo: string]; ret: void }
  'impressao:produtos': { args: [token: string, sim: boolean]; ret: void }
  'impressao:fechamento': { args: [token: string, tipo: TipoPeriodo, referencia: string]; ret: Promise<void> }
  'impressao:caixa': { args: [token: string, numeroCaixa: number]; ret: Promise<void> }
  'backup:listar': { args: [token: string]; ret: PainelBackup }
  'backup:agora': { args: [token: string]; ret: { backup: InfoBackup; extraErro: string | null } }
  /** definir=true abre a janela para escolher a pasta; false remove a pasta extra. */
  'backup:pasta-extra': { args: [token: string, definir: boolean]; ret: Promise<string | null> }
  'backup:restaurar': { args: [token: string, nome: string]; ret: void }
  'funcionarios:listar': { args: [token: string]; ret: FuncionarioLinha[] }
  'funcionarios:salvar': { args: [token: string, dados: FuncionarioDados]; ret: ResultadoSalvar }
  'funcionarios:permissoes': { args: [token: string, id: string]; ret: string[] }
  'funcionarios:salvarPermissoes': { args: [token: string, id: string, permissoes: string[]]; ret: void }
  'funcionarios:ativar': { args: [token: string, id: string, ativo: boolean]; ret: void }
  'perfis:listar': { args: [token: string]; ret: PerfilLinha[] }
  'perfis:salvar': { args: [token: string, perfilId: string, permissoes: string[]]; ret: void }
  'produtos:listar': { args: [token: string, filtro: FiltroProdutos]; ret: ProdutoLinha[] }
  'produtos:salvar': { args: [token: string, dados: ProdutoDados]; ret: ResultadoSalvar }
  'financeiro:resumo': { args: [token: string, tipo: TipoPeriodo, referencia: string]; ret: ResumoFinanceiro }
  'financeiro:salvar': { args: [token: string, dados: LancamentoDados]; ret: ResultadoSalvar }
  'financeiro:excluir': { args: [token: string, id: string]; ret: void }
  'vendas:historico': { args: [token: string, tipo: TipoPeriodo, referencia: string]; ret: VendaHistorico[] }
  'vendas:detalhe': { args: [token: string, vendaId: string]; ret: VendaDetalhe }
  'auditoria:listar': { args: [token: string, dias: number]; ret: AuditoriaLinha[] }
  'promocoes:listar': { args: [token: string]; ret: PromocaoLinha[] }
  'promocoes:salvar': { args: [token: string, dados: PromocaoDados]; ret: ResultadoSalvar }
  'promocoes:excluir': { args: [token: string, id: string]; ret: void }
  'balcao:garantir': { args: [token: string]; ret: Record<string, string> }
  'balanca:ler': { args: [token: string]; ret: { digitos: 4 | 5; modo: 'preco' | 'peso' } }
  'balanca:salvar': { args: [token: string, cfg: { digitos: 4 | 5; modo: 'preco' | 'peso' }]; ret: void }
  'sistema:zerar': { args: [token: string, confirmacao: string, modo?: 'tudo' | 'vendas']; ret: Promise<{ apagados: number }> }
  'chat:listar': { args: [token: string]; ret: ChatMensagem[] }
  'chat:enviar': { args: [token: string, texto: string]; ret: void }
  'ia:perguntar': { args: [token: string, mensagens: MensagemIA[]]; ret: Promise<RespostaIA> }
  'ia:executar': { args: [token: string, id: string]; ret: ResultadoSalvar }
  'contas:listar': { args: [token: string]; ret: ContaPagarLinha[] }
  'contas:salvar': { args: [token: string, dados: ContaPagarDados]; ret: ResultadoSalvar }
  'contas:pagar': { args: [token: string, id: string]; ret: void }
  'contas:excluir': { args: [token: string, id: string]; ret: void }
  'clientes:listar': { args: [token: string]; ret: ClienteLinha[] }
  'clientes:salvar': { args: [token: string, dados: ClienteDados]; ret: ResultadoSalvar }
  'clientes:movimentos': { args: [token: string, clienteId: string]; ret: ClienteMovimento[] }
  'clientes:receber': { args: [token: string, dados: { clienteId: string; valorCentavos: number; forma: string }]; ret: void }
  'painel:dados': { args: [token: string, dias: number]; ret: PainelDados }
  'relatorios:vendas': { args: [token: string, tipo: TipoPeriodo, referencia: string]; ret: RelatorioVendas }
  'lojas:listar': { args: [token: string]; ret: LojaLinha[] }
  'lojas:salvar': { args: [token: string, dados: LojaDados]; ret: ResultadoSalvar }
  'metas:mes': { args: [token: string]; ret: MetaMes | null }
  'nuvem:estado': { args: [token: string]; ret: EstadoNuvem }
  'nuvem:sql': { args: [token: string, email: string]; ret: string }
  'nuvem:conectar': { args: [token: string, email: string, senha: string]; ret: Promise<ResultadoNuvem> }
  'nuvem:enviar-agora': { args: [token: string]; ret: Promise<ResultadoEnvio> }
  'nuvem:problemas': { args: [token: string]; ret: ProblemaEnvio[] }
  'nuvem:tentar-de-novo': { args: [token: string]; ret: void }
  'nuvem:desconectar': { args: [token: string]; ret: void }
  'produtos:importar': { args: [token: string, csv: string, aplicar: boolean]; ret: ResultadoImportacao }
  'produtos:excluir': { args: [token: string, id: string]; ret: void }
  'produtos:por-codigo': { args: [token: string, codigo: string]; ret: ProdutoLinha | null }
  'categorias:listar': { args: [token: string]; ret: CategoriaLinha[] }
  'categorias:salvar': { args: [token: string, dados: { id?: string; nome: string; precoPadraoCentavos: number | null }]; ret: ResultadoSalvar }
  'categorias:excluir': { args: [token: string, id: string]; ret: void }
  'caixa:atual': { args: [token: string]; ret: CaixaSessao | null }
  'caixa:abrir': { args: [token: string, valorInicialCentavos: number]; ret: CaixaSessao }
  'caixa:resumo': { args: [token: string]; ret: ResumoCaixa | null }
  'caixa:fechar': { args: [token: string, contadoCentavos: number]; ret: ResultadoFechamento }
  'vendas:registrar': { args: [token: string, venda: VendaEntrada]; ret: VendaResultado }
  'estoque:saldos': { args: [token: string]; ret: SaldoEstoque[] }
  'estoque:movimentar': { args: [token: string, dados: { produtoId: string; tipo: 'entrada' | 'perda' | 'saida'; qtdMilli: number; motivo: string; lote?: string; validade?: string }]; ret: void }
  'estoque:validades': { args: [token: string]; ret: ValidadeLinha[] }
  'estoque:ajustar': { args: [token: string, dados: { produtoId: string; contadoMilli: number; motivo: string }]; ret: { diferencaMilli: number } }
  'estoque:avisarFalta': { args: [token: string, produtoIds: string[], obs: string]; ret: { avisados: number; repetidos: number } }
  'estoque:entradaLote': { args: [token: string, itens: { produtoId: string; qtdMilli: number; lote?: string; validade?: string }[], motivo: string]; ret: { itens: number } }
  'estoque:contagemLote': { args: [token: string, itens: { produtoId: string; contadoMilli: number }[]]; ret: { ajustados: number } }
  'estoque:minimo': { args: [token: string, produtoId: string, minimoMilli: number]; ret: void }
  'estoque:historico': { args: [token: string, produtoId: string]; ret: MovimentoEstoque[] }
  'vendas:caixa': { args: [token: string]; ret: VendaLinha[] }
  'vendas:cancelar': { args: [token: string, dados: { vendaId: string; motivo: string; pinGerente?: string }]; ret: void }
  'caixa:movimento': { args: [token: string, dados: MovimentoCaixaEntrada]; ret: string }
  'caixa:reabrir': { args: [token: string, numero: number, motivo: string, pinGerente?: string]; ret: void }
  'caixa:fiado': { args: [token: string]; ret: boolean }
  'caixa:contagem': { args: [token: string]; ret: boolean }
  'caixa:movimentos': { args: [token: string]; ret: { id: string; tipo: string; valorCentavos: number; motivo: string; usuario: string; criadoEm: string; desfeito: boolean; estorno: boolean }[] }
  'caixa:desfazerMovimento': { args: [token: string, id: string]; ret: void }
  'caixa:definirContagem': { args: [token: string, sim: boolean]; ret: void }
  'caixa:fecharSemContagem': { args: [token: string]; ret: ResultadoFechamento }
  'caixa:definirFiado': { args: [token: string, sim: boolean]; ret: void }
  'caixa:conferir': { args: [token: string, contadoCentavos: number]; ret: { bateu: boolean } }
  'impressao:movimento': { args: [token: string, movimentoId: string]; ret: Promise<void> }
  'autorizacao:necessaria': { args: [token: string, permissao: string]; ret: boolean }
  'atualizacao:estado': { args: []; ret: EstadoAtualizacao }
  'atualizacao:instalar': { args: [token: string]; ret: boolean }
}

export type Canal = keyof Canais

export const CANAIS: readonly Canal[] = [
  'app:estado',
  'setup:concluir',
  'login:usuarios',
  'fechamentos:relatorio',
  'impressao:impressoras',
  'impressao:definir',
  'impressao:bobina',
  'impressao:produtos',
  'impressao:modo',
  'impressao:fechamento',
  'impressao:caixa',
  'backup:listar',
  'backup:agora',
  'backup:pasta-extra',
  'backup:restaurar',
  'funcionarios:listar',
  'funcionarios:salvar',
  'funcionarios:permissoes',
  'funcionarios:salvarPermissoes',
  'funcionarios:ativar',
  'perfis:listar',
  'perfis:salvar',
  'login:entrar',
  'sessao:atual',
  'sessao:sair',
  'produtos:listar',
  'produtos:salvar',
  'financeiro:resumo',
  'financeiro:salvar',
  'financeiro:excluir',
  'relatorios:vendas',
  'painel:dados',
  'promocoes:listar',
  'promocoes:salvar',
  'promocoes:excluir',
  'balcao:garantir',
  'balanca:ler',
  'balanca:salvar',
  'sistema:zerar',
  'chat:listar',
  'chat:enviar',
  'ia:perguntar',
  'ia:executar',
  'contas:listar',
  'contas:salvar',
  'contas:pagar',
  'contas:excluir',
  'clientes:listar',
  'clientes:salvar',
  'clientes:movimentos',
  'clientes:receber',
  'auditoria:listar',
  'vendas:historico',
  'vendas:detalhe',
  'lojas:listar',
  'lojas:salvar',
  'metas:mes',
  'nuvem:estado',
  'nuvem:sql',
  'nuvem:conectar',
  'nuvem:enviar-agora',
  'nuvem:problemas',
  'nuvem:tentar-de-novo',
  'nuvem:desconectar',
  'produtos:importar',
  'produtos:excluir',
  'produtos:por-codigo',
  'categorias:listar',
  'categorias:salvar',
  'categorias:excluir',
  'caixa:atual',
  'caixa:abrir',
  'caixa:resumo',
  'caixa:fechar',
  'vendas:registrar',
  'estoque:saldos',
  'estoque:movimentar',
  'estoque:validades',
  'estoque:ajustar',
  'estoque:entradaLote',
  'estoque:avisarFalta',
  'estoque:contagemLote',
  'estoque:minimo',
  'estoque:historico',
  'vendas:caixa',
  'vendas:cancelar',
  'caixa:movimento',
  'caixa:conferir',
  'caixa:fiado',
  'caixa:contagem',
  'caixa:movimentos',
  'caixa:desfazerMovimento',
  'caixa:definirContagem',
  'caixa:fecharSemContagem',
  'caixa:definirFiado',
  'caixa:reabrir',
  'impressao:movimento',
  'autorizacao:necessaria',
  'atualizacao:estado',
  'atualizacao:instalar',
]

export interface ApiExposta {
  invoke<K extends Canal>(canal: K, ...args: Canais[K]['args']): Promise<Awaited<Canais[K]['ret']>>
}
