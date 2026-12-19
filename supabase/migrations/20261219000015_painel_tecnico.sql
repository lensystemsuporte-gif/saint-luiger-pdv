-- Painel técnico da LenCode: cada computador de loja manda um "sinal de vida" (versão, fila, erros, hora da última venda).
-- Nenhum valor de venda vai para esta tabela. Só a conta com papel "dev" (LenCode) lê.
CREATE TABLE IF NOT EXISTS terminal_status (
  terminal_id uuid PRIMARY KEY,
  loja_id uuid NOT NULL,
  versao text NOT NULL DEFAULT '',
  ultimo_contato timestamptz NOT NULL,
  pendentes integer NOT NULL DEFAULT 0,
  com_problema integer NOT NULL DEFAULT 0,
  ultimo_erro text,
  ultima_venda timestamptz,
  vendas_hoje integer NOT NULL DEFAULT 0,
  sistema text NOT NULL DEFAULT ''
);
ALTER TABLE terminal_status ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ts_terminal ON terminal_status;
DROP POLICY IF EXISTS ts_dev ON terminal_status;
CREATE POLICY ts_terminal ON terminal_status FOR ALL TO authenticated USING (app.papel() = 'terminal' AND loja_id = app.loja_id()) WITH CHECK (app.papel() = 'terminal' AND loja_id = app.loja_id());
CREATE POLICY ts_dev ON terminal_status FOR SELECT TO authenticated USING (app.papel() = 'dev');
GRANT SELECT, INSERT, UPDATE ON terminal_status TO authenticated;
GRANT ALL ON terminal_status TO service_role;

-- A LenCode também vê os nomes das lojas e dos computadores (para montar o painel).
DROP POLICY IF EXISTS lojas_dev ON lojas;
DROP POLICY IF EXISTS term_dev ON terminais;
CREATE POLICY lojas_dev ON lojas FOR SELECT TO authenticated USING (app.papel() = 'dev');
CREATE POLICY term_dev ON terminais FOR SELECT TO authenticated USING (app.papel() = 'dev');

-- SUA CONTA DE DESENVOLVEDORA:
-- 1) Em Authentication > Users > Add user, crie a sua conta (marque "Auto Confirm User").
-- 2) Troque o e-mail abaixo pelo seu e rode só esta linha:
-- UPDATE auth.users SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"papel":"dev"}'::jsonb WHERE lower(email) = lower('SEU-EMAIL-AQUI@gmail.com');
