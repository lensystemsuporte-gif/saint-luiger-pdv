-- Passo 16 · Reforço de segurança (revisão de 19/12/2026)
-- Rode no Supabase em SQL Editor > New query > Run. Pode rodar mais de uma vez.

-- 1) Chat entre lojas: só os computadores das lojas e os donos leem.
--    (antes qualquer conta logada lia, inclusive uma conta criada por fora)
DROP POLICY IF EXISTS chat_ler ON chat_mensagens;
CREATE POLICY chat_ler ON chat_mensagens FOR SELECT TO authenticated
  USING (app.papel() IN ('terminal','admin'));

-- 2) Funcionários: só o computador da própria loja ou os donos cadastram/alteram.
DROP POLICY IF EXISTS usu_ins ON usuarios;
DROP POLICY IF EXISTS usu_upd ON usuarios;
CREATE POLICY usu_ins ON usuarios FOR INSERT TO authenticated
  WITH CHECK (app.eh_admin() OR (app.papel() = 'terminal' AND loja_id = app.loja_id()));
CREATE POLICY usu_upd ON usuarios FOR UPDATE TO authenticated
  USING (app.eh_admin() OR (app.papel() = 'terminal' AND loja_id = app.loja_id()))
  WITH CHECK (app.eh_admin() OR (app.papel() = 'terminal' AND loja_id = app.loja_id()));

-- 3) Permissões por funcionário: mesma regra (só terminal da loja ou donos).
DROP POLICY IF EXISTS usuperm_esc ON usuario_permissoes;
CREATE POLICY usuperm_esc ON usuario_permissoes FOR ALL TO authenticated
  USING (app.eh_admin() OR (app.papel() = 'terminal' AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id = usuario_id AND u.loja_id = app.loja_id())))
  WITH CHECK (app.eh_admin() OR (app.papel() = 'terminal' AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id = usuario_id AND u.loja_id = app.loja_id())));

-- 4) Auditoria: só grava quem é da loja (ou dono). Ninguém apaga nem altera.
DROP POLICY IF EXISTS aud_ins ON auditoria;
CREATE POLICY aud_ins ON auditoria FOR INSERT TO authenticated
  WITH CHECK (app.eh_admin() OR (app.papel() = 'terminal' AND loja_id = app.loja_id()));
REVOKE UPDATE, DELETE ON auditoria FROM authenticated;

-- 5) Vendas, pagamentos, itens e movimentos de caixa/estoque nunca são apagados pela API.
REVOKE DELETE ON vendas, venda_itens, venda_pagamentos, caixa_sessoes, caixa_movimentos,
  estoque_movimentos, cliente_lancamentos, produto_precos_historico FROM authenticated;

-- 6) Ninguém sem login lê nada (garantia extra).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- Conferência: deve listar 0 tabelas sem RLS
SELECT tablename AS tabela_sem_rls FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity;
