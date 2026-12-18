-- Promoções (espelho da migração 9 do programa).
CREATE TABLE promocoes (
  id uuid PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  produto_id uuid NOT NULL REFERENCES produtos(id),
  preco_centavos integer NOT NULL CHECK (preco_centavos > 0),
  inicio date NOT NULL,
  fim date NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  excluido_em timestamptz,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1
);
CREATE INDEX idx_promocoes_loja ON promocoes(loja_id, produto_id);
CREATE TRIGGER t_versao BEFORE UPDATE ON promocoes FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
ALTER TABLE promocoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY pm_ler ON promocoes FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY pm_esc ON promocoes FOR ALL TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON promocoes TO authenticated;
GRANT ALL ON promocoes TO service_role;
