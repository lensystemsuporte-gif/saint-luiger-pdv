-- Permissões de acesso da conta dos computadores (papel "authenticated") às tabelas e às funções de segurança.
-- Sem isto, o Supabase recusa tudo com "permission denied" (as regras de linha RLS continuam valendo e é nelas
-- que se decide quem vê e grava o quê: vendas, estoque e auditoria seguem sem update/delete).
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA app TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
-- Quem não entrou (anon) continua sem nada.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
