-- Saint Luiger PDV: catálogo (produtos), caixa, vendas, estoque, movimentos de caixa e financeiro.
-- Espelha as migrações 2 a 6 do banco local. Nunca edite depois de aplicado.
--
-- Regras de acesso:
--  * Catálogo (categorias, produtos, códigos, histórico de preço): é da rede toda. Qualquer terminal lê e grava.
--  * Dados de operação (caixa, vendas, estoque, financeiro): cada terminal só lê e grava os da PRÓPRIA loja.
--  * Vendas e movimentos só se acrescentam; a única alteração permitida é cancelar uma venda.
--  * O administrador (dono) lê tudo, mas não altera vendas.

-- ===== Catálogo =====
CREATE TABLE categorias (
  id uuid PRIMARY KEY,
  nome text NOT NULL,
  preco_padrao_centavos integer CHECK (preco_padrao_centavos IS NULL OR preco_padrao_centavos >= 0),
  ordem integer NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  excluido_em timestamptz
);
CREATE UNIQUE INDEX ux_categorias_nome ON categorias (lower(nome)) WHERE excluido_em IS NULL;

CREATE TABLE produtos (
  id uuid PRIMARY KEY,
  nome text NOT NULL,
  categoria_id uuid REFERENCES categorias(id),
  unidade text NOT NULL DEFAULT 'UN' CHECK (unidade IN ('UN', 'KG')),
  preco_centavos integer NOT NULL CHECK (preco_centavos >= 0),
  custo_centavos integer NOT NULL DEFAULT 0 CHECK (custo_centavos >= 0),
  fornecedor text NOT NULL DEFAULT '',
  foto text,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  excluido_em timestamptz
);
CREATE INDEX idx_produtos_categoria ON produtos(categoria_id);

CREATE TABLE produto_codigos_barras (
  codigo text PRIMARY KEY,
  produto_id uuid NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  criado_em timestamptz NOT NULL
);
CREATE INDEX idx_codigos_produto ON produto_codigos_barras(produto_id);

CREATE TABLE produto_precos_historico (
  id uuid PRIMARY KEY,
  produto_id uuid NOT NULL REFERENCES produtos(id),
  preco_antigo_centavos integer,
  preco_novo_centavos integer NOT NULL,
  usuario_id uuid,
  data timestamptz NOT NULL
);
CREATE INDEX idx_historico_produto ON produto_precos_historico(produto_id);

CREATE TRIGGER t_versao BEFORE UPDATE ON categorias FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON produtos   FOR EACH ROW EXECUTE FUNCTION app.checar_versao();

-- ===== Caixa e vendas (por loja) =====
CREATE TABLE caixa_sessoes (
  id uuid PRIMARY KEY,
  numero integer NOT NULL,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  terminal_id uuid NOT NULL REFERENCES terminais(id),
  operador_id uuid NOT NULL REFERENCES usuarios(id),
  aberta_em timestamptz NOT NULL,
  valor_inicial_centavos integer NOT NULL CHECK (valor_inicial_centavos >= 0),
  fechada_em timestamptz,
  fechada_por uuid REFERENCES usuarios(id),
  contado_centavos integer,
  esperado_centavos integer,
  diferenca_centavos integer,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  UNIQUE (terminal_id, numero)
);
CREATE INDEX idx_caixa_loja ON caixa_sessoes(loja_id, aberta_em);

CREATE TABLE vendas (
  id uuid PRIMARY KEY,
  numero integer NOT NULL,
  caixa_sessao_id uuid NOT NULL REFERENCES caixa_sessoes(id),
  loja_id uuid NOT NULL REFERENCES lojas(id),
  terminal_id uuid NOT NULL REFERENCES terminais(id),
  operador_id uuid NOT NULL REFERENCES usuarios(id),
  criada_em timestamptz NOT NULL,
  subtotal_centavos integer NOT NULL,
  desconto_centavos integer NOT NULL DEFAULT 0,
  total_centavos integer NOT NULL CHECK (total_centavos >= 0),
  troco_centavos integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'concluida' CHECK (status IN ('concluida', 'cancelada')),
  cancelada_em timestamptz,
  cancelada_por uuid REFERENCES usuarios(id),
  motivo_cancelamento text,
  desconto_autorizado_por uuid REFERENCES usuarios(id),
  desconto_motivo text NOT NULL DEFAULT '',
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  UNIQUE (terminal_id, numero)
);
CREATE INDEX idx_vendas_loja_data ON vendas(loja_id, criada_em);

CREATE TABLE venda_itens (
  id uuid PRIMARY KEY,
  venda_id uuid NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES produtos(id),
  nome text NOT NULL,
  unidade text NOT NULL,
  qtd_milli integer NOT NULL CHECK (qtd_milli > 0),
  preco_unit_centavos integer NOT NULL,
  custo_unit_centavos integer NOT NULL DEFAULT 0,
  total_centavos integer NOT NULL
);
CREATE INDEX idx_itens_venda ON venda_itens(venda_id);

CREATE TABLE venda_pagamentos (
  id uuid PRIMARY KEY,
  venda_id uuid NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  forma text NOT NULL CHECK (forma IN ('dinheiro', 'pix', 'cartao_debito', 'cartao_credito')),
  valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
  recebido_centavos integer NOT NULL CHECK (recebido_centavos > 0)
);
CREATE INDEX idx_pagamentos_venda ON venda_pagamentos(venda_id);

CREATE TABLE caixa_movimentos (
  id uuid PRIMARY KEY,
  caixa_sessao_id uuid NOT NULL REFERENCES caixa_sessoes(id),
  loja_id uuid NOT NULL REFERENCES lojas(id),
  tipo text NOT NULL CHECK (tipo IN ('sangria', 'suprimento', 'despesa')),
  valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
  motivo text NOT NULL,
  usuario_id uuid NOT NULL REFERENCES usuarios(id),
  autorizado_por uuid REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL
);
CREATE INDEX idx_movcaixa_loja ON caixa_movimentos(loja_id, criado_em);

-- ===== Estoque (o saldo é a soma dos movimentos) =====
CREATE TABLE estoque_movimentos (
  id uuid PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  produto_id uuid NOT NULL REFERENCES produtos(id),
  tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida', 'venda', 'perda', 'ajuste', 'transferencia_saida', 'transferencia_entrada', 'estorno')),
  qtd_milli integer NOT NULL CHECK (qtd_milli <> 0),
  motivo text NOT NULL DEFAULT '',
  usuario_id uuid REFERENCES usuarios(id),
  referencia_id text,
  criado_em timestamptz NOT NULL
);
CREATE INDEX idx_estoque_loja_produto ON estoque_movimentos(loja_id, produto_id);

CREATE TABLE produto_loja (
  produto_id uuid NOT NULL REFERENCES produtos(id),
  loja_id uuid NOT NULL REFERENCES lojas(id),
  estoque_minimo_milli integer NOT NULL DEFAULT 0 CHECK (estoque_minimo_milli >= 0),
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  PRIMARY KEY (produto_id, loja_id)
);

-- ===== Financeiro =====
CREATE TABLE lancamentos (
  id uuid PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  tipo text NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  categoria text NOT NULL,
  descricao text NOT NULL DEFAULT '',
  valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
  data date NOT NULL,
  usuario_id uuid NOT NULL REFERENCES usuarios(id),
  excluido_em timestamptz,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1
);
CREATE INDEX idx_lancamentos_data ON lancamentos(loja_id, data);

CREATE TRIGGER t_versao BEFORE UPDATE ON caixa_sessoes FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON vendas        FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON produto_loja  FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON lancamentos   FOR EACH ROW EXECUTE FUNCTION app.checar_versao();

-- Venda só pode mudar para cancelada; nada além do cancelamento pode ser alterado.
CREATE FUNCTION app.so_cancelar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'cancelada' THEN RAISE EXCEPTION 'venda_ja_cancelada' USING ERRCODE = 'P0001'; END IF;
  IF NEW.status <> 'cancelada'
     OR NEW.total_centavos <> OLD.total_centavos OR NEW.subtotal_centavos <> OLD.subtotal_centavos
     OR NEW.desconto_centavos <> OLD.desconto_centavos OR NEW.loja_id <> OLD.loja_id
     OR NEW.operador_id <> OLD.operador_id OR NEW.criada_em <> OLD.criada_em THEN
    RAISE EXCEPTION 'venda_so_pode_ser_cancelada' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_so_cancelar BEFORE UPDATE ON vendas FOR EACH ROW EXECUTE FUNCTION app.so_cancelar();

-- ========== Segurança por linha (RLS) ==========
ALTER TABLE categorias              ENABLE ROW LEVEL SECURITY;
ALTER TABLE produtos                ENABLE ROW LEVEL SECURITY;
ALTER TABLE produto_codigos_barras  ENABLE ROW LEVEL SECURITY;
ALTER TABLE produto_precos_historico ENABLE ROW LEVEL SECURITY;
ALTER TABLE caixa_sessoes           ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendas                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE venda_itens             ENABLE ROW LEVEL SECURITY;
ALTER TABLE venda_pagamentos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE caixa_movimentos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE estoque_movimentos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE produto_loja            ENABLE ROW LEVEL SECURITY;
ALTER TABLE lancamentos             ENABLE ROW LEVEL SECURITY;

-- Catálogo: toda a rede lê e grava (terminal ou admin).
CREATE POLICY cat_cat ON categorias FOR ALL TO authenticated USING (app.papel() IN ('terminal','admin')) WITH CHECK (app.papel() IN ('terminal','admin'));
CREATE POLICY cat_prod ON produtos FOR ALL TO authenticated USING (app.papel() IN ('terminal','admin')) WITH CHECK (app.papel() IN ('terminal','admin'));
CREATE POLICY cat_cod ON produto_codigos_barras FOR ALL TO authenticated USING (app.papel() IN ('terminal','admin')) WITH CHECK (app.papel() IN ('terminal','admin'));
CREATE POLICY cat_hist_ler ON produto_precos_historico FOR SELECT TO authenticated USING (app.papel() IN ('terminal','admin'));
CREATE POLICY cat_hist_ins ON produto_precos_historico FOR INSERT TO authenticated WITH CHECK (app.papel() IN ('terminal','admin'));

-- Operação: o terminal só mexe na própria loja; o admin só lê.
CREATE POLICY cx_ler ON caixa_sessoes FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY cx_ins ON caixa_sessoes FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());
CREATE POLICY cx_upd ON caixa_sessoes FOR UPDATE TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());

CREATE POLICY vd_ler ON vendas FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY vd_ins ON vendas FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());
CREATE POLICY vd_upd ON vendas FOR UPDATE TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());

CREATE POLICY vi_ler ON venda_itens FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM vendas v WHERE v.id = venda_id AND (app.eh_admin() OR v.loja_id = app.loja_id())));
CREATE POLICY vi_ins ON venda_itens FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND EXISTS (SELECT 1 FROM vendas v WHERE v.id = venda_id AND v.loja_id = app.loja_id()));
CREATE POLICY vp_ler ON venda_pagamentos FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM vendas v WHERE v.id = venda_id AND (app.eh_admin() OR v.loja_id = app.loja_id())));
CREATE POLICY vp_ins ON venda_pagamentos FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND EXISTS (SELECT 1 FROM vendas v WHERE v.id = venda_id AND v.loja_id = app.loja_id()));

CREATE POLICY mc_ler ON caixa_movimentos FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY mc_ins ON caixa_movimentos FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());

CREATE POLICY em_ler ON estoque_movimentos FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY em_ins ON estoque_movimentos FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());

CREATE POLICY pl_ler ON produto_loja FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY pl_esc ON produto_loja FOR ALL TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());

CREATE POLICY lc_ler ON lancamentos FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY lc_esc ON lancamentos FOR ALL TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
