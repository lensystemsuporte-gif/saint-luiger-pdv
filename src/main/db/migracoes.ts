import { ID_AVULSO } from '../../shared/ids'
import type { DatabaseSync } from 'node:sqlite'

/**
 * Migrações do banco. REGRAS:
 *  - Nunca editar uma migração já publicada: criar uma nova com versão maior.
 *  - Todas as tabelas têm id (UUID), criado_em/atualizado_em em UTC (ISO 8601),
 *    versao (controle de conflito na sincronização) e, quando faz sentido, excluido_em
 *    (exclusão lógica: o histórico nunca some).
 */
export interface Migracao {
  versao: number
  nome: string
  sql: string
}

const BASE = `
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  versao        INTEGER NOT NULL DEFAULT 1`

import { sqlSincronizacao, TABELAS_SYNC_V8, TABELAS_SYNC_V9, TABELAS_SYNC_V10, TABELAS_SYNC_V11 } from './sync-tabelas'

export const MIGRACOES: Migracao[] = [
  {
    versao: 1,
    nome: 'base: empresa, lojas, terminais, perfis, usuários, sessões, auditoria e sincronização',
    sql: `
CREATE TABLE config (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE empresa (
  id TEXT PRIMARY KEY,
  razao TEXT NOT NULL,
  fantasia TEXT NOT NULL,
  cnpj TEXT NOT NULL,
  ie TEXT NOT NULL DEFAULT '',
  endereco TEXT NOT NULL DEFAULT '',
  cidade TEXT NOT NULL DEFAULT '',
  uf TEXT NOT NULL DEFAULT '',
  cep TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL DEFAULT '',${BASE}
);

CREATE TABLE lojas (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  endereco TEXT NOT NULL DEFAULT '',
  cidade TEXT NOT NULL DEFAULT '',
  uf TEXT NOT NULL DEFAULT '',
  cep TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL DEFAULT '',
  meta_mensal_centavos INTEGER NOT NULL DEFAULT 0,
  ativa INTEGER NOT NULL DEFAULT 1,${BASE},
  excluido_em TEXT
);

CREATE TABLE terminais (
  id TEXT PRIMARY KEY,
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  numero INTEGER NOT NULL,
  nome TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1,${BASE},
  UNIQUE (loja_id, numero)
);

CREATE TABLE perfis (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  sistema INTEGER NOT NULL DEFAULT 0,${BASE}
);

CREATE TABLE perfil_permissoes (
  perfil_id TEXT NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  permissao TEXT NOT NULL,
  PRIMARY KEY (perfil_id, permissao)
);

CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  codigo INTEGER NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  perfil_id TEXT NOT NULL REFERENCES perfis(id),
  loja_id TEXT REFERENCES lojas(id),
  pin_hash TEXT NOT NULL,
  cor TEXT NOT NULL DEFAULT '#1E2A6E',
  ativo INTEGER NOT NULL DEFAULT 1,
  falhas INTEGER NOT NULL DEFAULT 0,
  bloqueado_ate TEXT,
  ultimo_acesso TEXT,${BASE},
  excluido_em TEXT
);
CREATE INDEX idx_usuarios_loja ON usuarios(loja_id);

-- Permissões personalizadas por funcionário: concedida=1 libera além do perfil, concedida=0 retira.
CREATE TABLE usuario_permissoes (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  permissao TEXT NOT NULL,
  concedida INTEGER NOT NULL,
  PRIMARY KEY (usuario_id, permissao)
);

-- Guarda só o hash (SHA-256) do token: quem copiar o banco não consegue se passar por ninguém.
CREATE TABLE sessoes (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  terminal_id TEXT,
  criada_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  ultimo_uso TEXT NOT NULL,
  encerrada_em TEXT
);
CREATE INDEX idx_sessoes_usuario ON sessoes(usuario_id);

CREATE TABLE auditoria (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  usuario_id TEXT,
  loja_id TEXT,
  terminal_id TEXT,
  acao TEXT NOT NULL,
  detalhe TEXT NOT NULL DEFAULT '',
  autorizado_por TEXT
);
CREATE INDEX idx_auditoria_data ON auditoria(data);

-- Fila de alterações a enviar para o servidor central quando houver internet.
CREATE TABLE sync_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entidade TEXT NOT NULL,
  entidade_id TEXT NOT NULL,
  operacao TEXT NOT NULL,
  payload TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  enviado_em TEXT
);
CREATE INDEX idx_outbox_pendente ON sync_outbox(enviado_em) WHERE enviado_em IS NULL;

CREATE TABLE sync_estado (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
`,
  },
  {
    versao: 2,
    nome: 'produtos: categorias, produtos, códigos de barras e histórico de preços',
    sql: `
CREATE TABLE categorias (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  preco_padrao_centavos INTEGER CHECK (preco_padrao_centavos IS NULL OR preco_padrao_centavos >= 0),
  ordem INTEGER NOT NULL DEFAULT 0,${BASE},
  excluido_em TEXT
);
CREATE UNIQUE INDEX ux_categorias_nome ON categorias(lower(nome)) WHERE excluido_em IS NULL;

CREATE TABLE produtos (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  categoria_id TEXT REFERENCES categorias(id),
  unidade TEXT NOT NULL DEFAULT 'UN' CHECK (unidade IN ('UN', 'KG')),
  preco_centavos INTEGER NOT NULL CHECK (preco_centavos >= 0),
  custo_centavos INTEGER NOT NULL DEFAULT 0 CHECK (custo_centavos >= 0),
  fornecedor TEXT NOT NULL DEFAULT '',
  foto TEXT,
  ativo INTEGER NOT NULL DEFAULT 1,${BASE},
  excluido_em TEXT
);
CREATE INDEX idx_produtos_categoria ON produtos(categoria_id);

-- Um produto pode ter vários códigos de barras; um código nunca aponta para dois produtos.
CREATE TABLE produto_codigos_barras (
  codigo TEXT PRIMARY KEY,
  produto_id TEXT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  criado_em TEXT NOT NULL
);
CREATE INDEX idx_codigos_produto ON produto_codigos_barras(produto_id);

CREATE TABLE produto_precos_historico (
  id TEXT PRIMARY KEY,
  produto_id TEXT NOT NULL REFERENCES produtos(id),
  preco_antigo_centavos INTEGER,
  preco_novo_centavos INTEGER NOT NULL,
  usuario_id TEXT,
  data TEXT NOT NULL
);
CREATE INDEX idx_historico_produto ON produto_precos_historico(produto_id);
`,
  },
  {
    versao: 3,
    nome: 'caixa e vendas: sessões de caixa, vendas, itens e pagamentos',
    sql: `
CREATE TABLE caixa_sessoes (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL UNIQUE,
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  terminal_id TEXT NOT NULL REFERENCES terminais(id),
  operador_id TEXT NOT NULL REFERENCES usuarios(id),
  aberta_em TEXT NOT NULL,
  valor_inicial_centavos INTEGER NOT NULL CHECK (valor_inicial_centavos >= 0),
  fechada_em TEXT,
  fechada_por TEXT REFERENCES usuarios(id),
  contado_centavos INTEGER,
  esperado_centavos INTEGER,
  diferenca_centavos INTEGER,${BASE}
);
-- Um caixa aberto por computador, garantido pelo próprio banco.
CREATE UNIQUE INDEX ux_caixa_aberto ON caixa_sessoes(terminal_id) WHERE fechada_em IS NULL;

CREATE TABLE vendas (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL,
  caixa_sessao_id TEXT NOT NULL REFERENCES caixa_sessoes(id),
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  terminal_id TEXT NOT NULL REFERENCES terminais(id),
  operador_id TEXT NOT NULL REFERENCES usuarios(id),
  criada_em TEXT NOT NULL,
  subtotal_centavos INTEGER NOT NULL,
  desconto_centavos INTEGER NOT NULL DEFAULT 0,
  total_centavos INTEGER NOT NULL CHECK (total_centavos >= 0),
  troco_centavos INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'concluida' CHECK (status IN ('concluida', 'cancelada')),
  cancelada_em TEXT,
  cancelada_por TEXT REFERENCES usuarios(id),
  motivo_cancelamento TEXT,${BASE},
  UNIQUE (terminal_id, numero)
);
CREATE INDEX idx_vendas_caixa ON vendas(caixa_sessao_id);
CREATE INDEX idx_vendas_data ON vendas(criada_em);

CREATE TABLE venda_itens (
  id TEXT PRIMARY KEY,
  venda_id TEXT NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  produto_id TEXT NOT NULL REFERENCES produtos(id),
  nome TEXT NOT NULL,
  unidade TEXT NOT NULL,
  qtd_milli INTEGER NOT NULL CHECK (qtd_milli > 0),
  preco_unit_centavos INTEGER NOT NULL,
  custo_unit_centavos INTEGER NOT NULL DEFAULT 0,
  total_centavos INTEGER NOT NULL
);
CREATE INDEX idx_itens_venda ON venda_itens(venda_id);
CREATE INDEX idx_itens_produto ON venda_itens(produto_id);

CREATE TABLE venda_pagamentos (
  id TEXT PRIMARY KEY,
  venda_id TEXT NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  forma TEXT NOT NULL CHECK (forma IN ('dinheiro', 'pix', 'cartao_debito', 'cartao_credito')),
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  recebido_centavos INTEGER NOT NULL CHECK (recebido_centavos > 0)
);
CREATE INDEX idx_pagamentos_venda ON venda_pagamentos(venda_id);
`,
  },
  {
    versao: 4,
    nome: 'estoque: movimentos por loja e estoque mínimo',
    sql: `
-- O saldo é a SOMA dos movimentos (nunca um número editado à mão): cada entrada, venda e perda deixa rastro.
CREATE TABLE estoque_movimentos (
  id TEXT PRIMARY KEY,
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  produto_id TEXT NOT NULL REFERENCES produtos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida', 'venda', 'perda', 'ajuste', 'transferencia_saida', 'transferencia_entrada', 'estorno')),
  qtd_milli INTEGER NOT NULL CHECK (qtd_milli <> 0),   -- positivo entra, negativo sai
  motivo TEXT NOT NULL DEFAULT '',
  usuario_id TEXT REFERENCES usuarios(id),
  referencia_id TEXT,                                  -- ex.: id da venda
  criado_em TEXT NOT NULL
);
CREATE INDEX idx_estoque_loja_produto ON estoque_movimentos(loja_id, produto_id);
CREATE INDEX idx_estoque_data ON estoque_movimentos(criado_em);

CREATE TABLE produto_loja (
  produto_id TEXT NOT NULL REFERENCES produtos(id),
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  estoque_minimo_milli INTEGER NOT NULL DEFAULT 0 CHECK (estoque_minimo_milli >= 0),
  atualizado_em TEXT NOT NULL,
  versao INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (produto_id, loja_id)
);
`,
  },
  {
    versao: 5,
    nome: 'caixa: desconto autorizado e movimentos de caixa (sangria, suprimento, despesa)',
    sql: `
ALTER TABLE vendas ADD COLUMN desconto_autorizado_por TEXT REFERENCES usuarios(id);
ALTER TABLE vendas ADD COLUMN desconto_motivo TEXT NOT NULL DEFAULT '';

CREATE TABLE caixa_movimentos (
  id TEXT PRIMARY KEY,
  caixa_sessao_id TEXT NOT NULL REFERENCES caixa_sessoes(id),
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('sangria', 'suprimento', 'despesa')),
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  motivo TEXT NOT NULL,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  autorizado_por TEXT REFERENCES usuarios(id),
  criado_em TEXT NOT NULL
);
CREATE INDEX idx_movcaixa_sessao ON caixa_movimentos(caixa_sessao_id);
`,
  },
  {
    versao: 6,
    nome: 'financeiro: lançamentos de receitas e despesas da loja',
    sql: `
CREATE TABLE lancamentos (
  id TEXT PRIMARY KEY,
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  categoria TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  data TEXT NOT NULL,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  excluido_em TEXT,${BASE}
);
CREATE INDEX idx_lancamentos_data ON lancamentos(loja_id, data);
`,
  },
  {
    versao: 7,
    nome: 'sincronização: fila de envio com gatilhos e controle de tentativas',
    sql: sqlSincronizacao(),
  },
  {
    versao: 8,
    nome: 'clientes e fiado: cadastro, limite e lançamentos (fiado e pagamentos)',
    sql: `
CREATE TABLE clientes (
  id TEXT PRIMARY KEY,
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  nome TEXT NOT NULL,
  telefone TEXT NOT NULL DEFAULT '',
  cpf TEXT NOT NULL DEFAULT '',
  limite_centavos INTEGER NOT NULL DEFAULT 0 CHECK (limite_centavos >= 0),
  ativo INTEGER NOT NULL DEFAULT 1,
  excluido_em TEXT,${BASE}
);
CREATE INDEX idx_clientes_loja ON clientes(loja_id, nome);

-- Fiado e pagamentos do cliente. O saldo devedor é SEMPRE a conta: fiados de vendas não canceladas − pagamentos.
CREATE TABLE cliente_lancamentos (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES clientes(id),
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('fiado', 'pagamento')),
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  forma TEXT NOT NULL DEFAULT '',
  venda_id TEXT REFERENCES vendas(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  criado_em TEXT NOT NULL
);
CREATE INDEX idx_cliente_lanc ON cliente_lancamentos(cliente_id, criado_em);
${sqlSincronizacao(TABELAS_SYNC_V8, false)}
`,
  },
  {
    versao: 9,
    nome: 'promoções: preço promocional por produto e período',
    sql: `
CREATE TABLE promocoes (
  id TEXT PRIMARY KEY,
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  produto_id TEXT NOT NULL REFERENCES produtos(id),
  preco_centavos INTEGER NOT NULL CHECK (preco_centavos > 0),
  inicio TEXT NOT NULL,
  fim TEXT NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 1,
  excluido_em TEXT,${BASE}
);
CREATE INDEX idx_promocoes_loja ON promocoes(loja_id, produto_id);
${sqlSincronizacao(TABELAS_SYNC_V9, false)}
`,
  },
  {
    versao: 10,
    nome: 'contas a pagar: fornecedores, vencimentos e pagamento',
    sql: `
CREATE TABLE contas_pagar (
  id TEXT PRIMARY KEY,
  loja_id TEXT NOT NULL REFERENCES lojas(id),
  descricao TEXT NOT NULL,
  fornecedor TEXT NOT NULL DEFAULT '',
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  vencimento TEXT NOT NULL,
  pago_em TEXT,
  lancamento_id TEXT,
  excluido_em TEXT,${BASE}
);
CREATE INDEX idx_contas_pagar_loja ON contas_pagar(loja_id, vencimento);
${sqlSincronizacao(TABELAS_SYNC_V10, false)}
`,
  },
  {
    versao: 11,
    nome: 'chat entre lojas: mensagens',
    sql: `
CREATE TABLE chat_mensagens (
  id TEXT PRIMARY KEY,
  loja_id TEXT NOT NULL,
  loja_nome TEXT NOT NULL,
  usuario_id TEXT NOT NULL,
  autor_nome TEXT NOT NULL,
  texto TEXT NOT NULL,
  criado_em TEXT NOT NULL
);
CREATE INDEX idx_chat_criado ON chat_mensagens(criado_em);
${sqlSincronizacao(TABELAS_SYNC_V11, false)}
`,
  },
  {
    versao: 12,
    nome: 'operador de caixa passa a poder cadastrar produtos e criar categorias',
    sql: `
INSERT OR IGNORE INTO perfil_permissoes (perfil_id, permissao)
  SELECT 'operador', 'produtos.editar' WHERE EXISTS (SELECT 1 FROM perfis WHERE id = 'operador');
`,
  },
  {
    versao: 13,
    nome: 'balança (PLU), lote e validade, item avulso e produtos do balcão/doces',
    sql: `
ALTER TABLE estoque_movimentos ADD COLUMN lote TEXT;
ALTER TABLE estoque_movimentos ADD COLUMN validade TEXT;
ALTER TABLE produtos ADD COLUMN plu INTEGER;
CREATE INDEX idx_produtos_plu ON produtos(plu) WHERE plu IS NOT NULL;
INSERT INTO categorias (id, nome, ordem, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-0000000c0001', 'Balcão', 90, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM categorias WHERE id = '5a1e0000-0000-4000-8000-0000000c0001');
INSERT INTO categorias (id, nome, ordem, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-0000000c0002', 'Doces e outros', 91, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM categorias WHERE id = '5a1e0000-0000-4000-8000-0000000c0002');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '${ID_AVULSO}', 'Item avulso', NULL, 'UN', 0, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE id = '${ID_AVULSO}');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010001', 'Bola de sorvete - 1 bola', (SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL), 'UN', 600, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Bola de sorvete - 1 bola') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010001');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010002', 'Bola de sorvete - 2 bolas', (SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL), 'UN', 900, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Bola de sorvete - 2 bolas') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010002');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010003', 'Bola de sorvete - 3 bolas', (SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL), 'UN', 1500, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Bola de sorvete - 3 bolas') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010003');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010004', 'Adicional na bola', (SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL), 'UN', 100, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Adicional na bola') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010004');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010005', 'Açaí pequeno', (SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL), 'UN', 1200, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Açaí pequeno') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010005');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010006', 'Açaí médio', (SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL), 'UN', 1800, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Açaí médio') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010006');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010007', 'Açaí grande', (SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL), 'UN', 3000, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Açaí grande') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010007');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010008', 'Delicinho', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 199, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Delicinho') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010008');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010009', 'Pacote de casquinha', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 1090, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Pacote de casquinha') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010009');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010010', 'Pacote de cascão', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 1000, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Pacote de cascão') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010010');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010011', 'Pacote de cestinha', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 500, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Pacote de cestinha') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010011');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010012', 'Creme de amendoim com cobertura de chocolate', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 250, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Creme de amendoim com cobertura de chocolate') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010012');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010013', 'Pão de mel', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 500, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Pão de mel') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010013');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010014', 'Pé de moça', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 250, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Pé de moça') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010014');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010015', 'Cocada pingada', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 250, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Cocada pingada') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010015');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010016', 'Pé de moleque', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 250, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Pé de moleque') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010016');
INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) SELECT '5a1e0000-0000-4000-8000-000000010017', 'Doce de abóbora', (SELECT id FROM categorias WHERE nome = 'Doces e outros' AND excluido_em IS NULL), 'UN', 250, 0, '', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE lower(nome) = lower('Doce de abóbora') AND excluido_em IS NULL) AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = '5a1e0000-0000-4000-8000-000000010017');
`,
  },
]

export function versaoAtual(db: DatabaseSync): number {
  const existe = db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name='schema_migracoes'").get()
  if (!existe) return 0
  const r = db.prepare('SELECT MAX(versao) AS v FROM schema_migracoes').get() as { v: number | null }
  return r.v ?? 0
}

/** Aplica, em ordem, as migrações que faltam. Cada uma roda numa transação: ou entra inteira ou não entra. */
export function migrar(db: DatabaseSync, agora: () => Date = () => new Date()): number {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migracoes (
    versao INTEGER PRIMARY KEY, nome TEXT NOT NULL, aplicada_em TEXT NOT NULL)`)
  const feitas = new Set(
    (db.prepare('SELECT versao FROM schema_migracoes').all() as { versao: number }[]).map((r) => r.versao),
  )
  let aplicadas = 0
  for (const m of [...MIGRACOES].sort((a, b) => a.versao - b.versao)) {
    if (feitas.has(m.versao)) continue
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(m.sql)
      db.prepare('INSERT INTO schema_migracoes (versao, nome, aplicada_em) VALUES (?, ?, ?)').run(
        m.versao,
        m.nome,
        agora().toISOString(),
      )
      db.exec('COMMIT')
      aplicadas++
    } catch (e) {
      db.exec('ROLLBACK')
      throw new Error(`Falha na migração ${m.versao} (${m.nome}): ${(e as Error).message}`)
    }
  }
  return aplicadas
}
