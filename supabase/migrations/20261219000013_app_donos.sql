-- App do dono: convites para mais donos, despesas lançadas pelo celular e custo dos produtos.

-- 1) Convites: só a função "convites" (servidor) lê e grava. Nenhum usuário do app acessa esta tabela.
CREATE TABLE IF NOT EXISTS app_convites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  nome text NOT NULL,
  codigo_hash text NOT NULL,
  criado_por uuid,
  criado_em timestamptz NOT NULL DEFAULT now(),
  expira_em timestamptz NOT NULL,
  usado_em timestamptz,
  tentativas integer NOT NULL DEFAULT 0
);
ALTER TABLE app_convites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_convites FROM anon, authenticated;
GRANT ALL ON app_convites TO service_role;

-- 2) Despesas pelo celular: o dono pode lançar e corrigir (excluir) lançamentos de qualquer loja.
DROP POLICY IF EXISTS lc_adm ON lancamentos;
CREATE POLICY lc_adm ON lancamentos FOR ALL TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());

-- 3) Contas a pagar: o dono pode ler (já podia) — nada a mudar.
-- 4) Produtos: o dono já pode alterar (política cat_prod). O custo é escondido das funcionárias no programa da loja.
