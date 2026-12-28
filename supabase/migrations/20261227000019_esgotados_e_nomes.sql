-- Passo 19:
-- 1) Nomes das lojas: Loja Praia Grande (código 01) e Loja Cubatão (código 02).
UPDATE lojas SET nome = 'Loja Praia Grande', atualizado_em = now(), versao = versao + 1 WHERE codigo = '01';
UPDATE lojas SET nome = 'Loja Cubatão',      atualizado_em = now(), versao = versao + 1 WHERE codigo = '02';

-- 2) Situação dos avisos de "produto esgotado" no app dos donos: quantidade a pedir e avisos excluídos (testes).
--    Fica na nuvem para todos os donos verem igual. Só os donos leem e gravam.
CREATE TABLE IF NOT EXISTS esgotados_status (
  chave text PRIMARY KEY CHECK (length(chave) BETWEEN 3 AND 200),
  oculto_ate timestamptz,
  qtd numeric CHECK (qtd IS NULL OR (qtd > 0 AND qtd <= 99999)),
  unidade text CHECK (unidade IS NULL OR unidade IN ('cx', 'un')),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE esgotados_status ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS esg_adm ON esgotados_status;
CREATE POLICY esg_adm ON esgotados_status FOR ALL TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());
REVOKE ALL ON esgotados_status FROM anon;
GRANT SELECT, INSERT, UPDATE ON esgotados_status TO authenticated;
