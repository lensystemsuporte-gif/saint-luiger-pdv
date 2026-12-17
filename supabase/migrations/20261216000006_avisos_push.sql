-- Avisos no celular do dono (mesmo com o app fechado).
-- Guarda: os celulares inscritos, as preferências de avisos e quais avisos já foram enviados.
CREATE TABLE IF NOT EXISTS push_assinaturas (
  id uuid PRIMARY KEY,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS push_config (
  id integer PRIMARY KEY CHECK (id = 1),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS push_enviados (
  chave text PRIMARY KEY,
  em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE push_assinaturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_enviados ENABLE ROW LEVEL SECURITY;
-- Só o administrador (dono) mexe nas inscrições e nas preferências. A função de avisos usa a chave interna do Supabase.
CREATE POLICY push_ass_adm ON push_assinaturas FOR ALL TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());
CREATE POLICY push_cfg_adm ON push_config FOR ALL TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON push_assinaturas, push_config TO authenticated;
REVOKE ALL ON push_assinaturas, push_config, push_enviados FROM anon;
