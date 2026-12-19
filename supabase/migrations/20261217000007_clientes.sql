-- Clientes e fiado (espelho da migração 8 do programa).
CREATE TABLE clientes (
  id uuid PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  nome text NOT NULL,
  telefone text NOT NULL DEFAULT '',
  cpf text NOT NULL DEFAULT '',
  limite_centavos integer NOT NULL DEFAULT 0 CHECK (limite_centavos >= 0),
  ativo boolean NOT NULL DEFAULT true,
  excluido_em timestamptz,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1
);
CREATE INDEX idx_clientes_loja ON clientes(loja_id, nome);

CREATE TABLE cliente_lancamentos (
  id uuid PRIMARY KEY,
  cliente_id uuid NOT NULL REFERENCES clientes(id),
  loja_id uuid NOT NULL REFERENCES lojas(id),
  tipo text NOT NULL CHECK (tipo IN ('fiado', 'pagamento')),
  valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
  forma text NOT NULL DEFAULT '',
  venda_id uuid REFERENCES vendas(id),
  usuario_id uuid NOT NULL REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL
);
CREATE INDEX idx_cliente_lanc ON cliente_lancamentos(cliente_id, criado_em);

CREATE TRIGGER t_versao BEFORE UPDATE ON clientes FOR EACH ROW EXECUTE FUNCTION app.checar_versao();

ALTER TABLE clientes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE cliente_lancamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY cl_ler ON clientes FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY cl_esc ON clientes FOR ALL TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());
CREATE POLICY cll_ler ON cliente_lancamentos FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY cll_ins ON cliente_lancamentos FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON clientes, cliente_lancamentos TO authenticated;
GRANT ALL ON clientes, cliente_lancamentos TO service_role;
