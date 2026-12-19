-- Contas a pagar (espelho da migração 10 do programa).
CREATE TABLE contas_pagar (
  id uuid PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  descricao text NOT NULL,
  fornecedor text NOT NULL DEFAULT '',
  valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
  vencimento date NOT NULL,
  pago_em timestamptz,
  lancamento_id uuid,
  excluido_em timestamptz,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1
);
CREATE INDEX idx_contas_pagar_loja ON contas_pagar(loja_id, vencimento);
CREATE TRIGGER t_versao BEFORE UPDATE ON contas_pagar FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
ALTER TABLE contas_pagar ENABLE ROW LEVEL SECURITY;
CREATE POLICY cp_ler ON contas_pagar FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY cp_esc ON contas_pagar FOR ALL TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON contas_pagar TO authenticated;
GRANT ALL ON contas_pagar TO service_role;
