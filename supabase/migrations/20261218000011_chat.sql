-- Chat entre lojas (espelho da migração 11 do programa). Todas as lojas leem tudo; cada uma só escreve como ela mesma.
CREATE TABLE chat_mensagens (
  id uuid PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  loja_nome text NOT NULL,
  usuario_id uuid NOT NULL,
  autor_nome text NOT NULL,
  texto text NOT NULL CHECK (length(texto) BETWEEN 1 AND 500),
  criado_em timestamptz NOT NULL
);
CREATE INDEX idx_chat_criado ON chat_mensagens(criado_em);
ALTER TABLE chat_mensagens ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_ler ON chat_mensagens FOR SELECT TO authenticated USING (true);
CREATE POLICY chat_ins ON chat_mensagens FOR INSERT TO authenticated WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());
GRANT SELECT, INSERT ON chat_mensagens TO authenticated;
GRANT ALL ON chat_mensagens TO service_role;
