-- Saint Luiger PDV: esquema central (Supabase / Postgres).
-- Espelha a migração 1 do banco local (SQLite). Nunca edite este arquivo depois de aplicado:
-- crie um novo em supabase/migrations com data/hora maior.
--
-- Identidade e segurança:
--  * Cada computador (terminal) entra no Supabase com uma conta própria (Supabase Auth).
--    O token dessa conta carrega, em app_metadata: { "papel": "terminal"|"admin", "loja_id": "<uuid>", "terminal_id": "<uuid>" }.
--  * O PIN do funcionário NUNCA vai para o Supabase em texto: só o hash scrypt (igual ao do banco local).
--  * Row Level Security: um terminal só enxerga e grava dados da própria loja.

CREATE SCHEMA IF NOT EXISTS app;

CREATE FUNCTION app.papel() RETURNS text LANGUAGE sql STABLE AS
$$ SELECT coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') $$;

CREATE FUNCTION app.loja_id() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(auth.jwt() -> 'app_metadata' ->> 'loja_id', '')::uuid $$;

CREATE FUNCTION app.eh_admin() RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT app.papel() = 'admin' $$;

-- Controle de conflito: quem atualiza precisa mandar a versão seguinte (versao + 1).
-- Se outro computador gravou antes, a versão não bate e o envio é recusado (o app trata o conflito).
CREATE FUNCTION app.checar_versao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.versao IS DISTINCT FROM OLD.versao + 1 THEN
    RAISE EXCEPTION 'conflito_versao: esperado % mas veio %', OLD.versao + 1, NEW.versao
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TABLE empresa (
  id uuid PRIMARY KEY,
  razao text NOT NULL,
  fantasia text NOT NULL,
  cnpj text NOT NULL,
  ie text NOT NULL DEFAULT '',
  endereco text NOT NULL DEFAULT '',
  cidade text NOT NULL DEFAULT '',
  uf text NOT NULL DEFAULT '',
  cep text NOT NULL DEFAULT '',
  telefone text NOT NULL DEFAULT '',
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1
);

CREATE TABLE lojas (
  id uuid PRIMARY KEY,
  codigo text NOT NULL UNIQUE,
  nome text NOT NULL,
  endereco text NOT NULL DEFAULT '',
  cidade text NOT NULL DEFAULT '',
  uf text NOT NULL DEFAULT '',
  cep text NOT NULL DEFAULT '',
  telefone text NOT NULL DEFAULT '',
  meta_mensal_centavos integer NOT NULL DEFAULT 0,
  ativa boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  excluido_em timestamptz
);

CREATE TABLE terminais (
  id uuid PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id),
  numero integer NOT NULL,
  nome text NOT NULL DEFAULT '',
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  UNIQUE (loja_id, numero)
);

CREATE TABLE perfis (
  id text PRIMARY KEY,
  nome text NOT NULL,
  sistema boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1
);

CREATE TABLE perfil_permissoes (
  perfil_id text NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  permissao text NOT NULL,
  PRIMARY KEY (perfil_id, permissao)
);

CREATE TABLE usuarios (
  id uuid PRIMARY KEY,
  codigo integer NOT NULL UNIQUE,
  nome text NOT NULL,
  perfil_id text NOT NULL REFERENCES perfis(id),
  loja_id uuid REFERENCES lojas(id),          -- NULL = administração (entra em qualquer loja)
  pin_hash text NOT NULL,                      -- scrypt$N$r$p$salt$hash — nunca o PIN
  cor text NOT NULL DEFAULT '#1E2A6E',
  ativo boolean NOT NULL DEFAULT true,
  falhas integer NOT NULL DEFAULT 0,
  bloqueado_ate timestamptz,
  ultimo_acesso timestamptz,
  criado_em timestamptz NOT NULL,
  atualizado_em timestamptz NOT NULL,
  versao integer NOT NULL DEFAULT 1,
  excluido_em timestamptz
);
CREATE INDEX idx_usuarios_loja ON usuarios(loja_id);

CREATE TABLE usuario_permissoes (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  permissao text NOT NULL,
  concedida boolean NOT NULL,
  PRIMARY KEY (usuario_id, permissao)
);

-- Só se acrescenta: não há update nem delete.
CREATE TABLE auditoria (
  id uuid PRIMARY KEY,
  data timestamptz NOT NULL,
  usuario_id uuid,
  loja_id uuid,
  terminal_id uuid,
  acao text NOT NULL,
  detalhe text NOT NULL DEFAULT '',
  autorizado_por uuid
);
CREATE INDEX idx_auditoria_data ON auditoria(data);
CREATE INDEX idx_auditoria_loja ON auditoria(loja_id);

-- Configuração remota: o dono muda aqui, sem reinstalar o app (ex.: versao_minima_app, avisos).
CREATE TABLE config_remota (
  chave text PRIMARY KEY,
  valor text NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
INSERT INTO config_remota (chave, valor) VALUES ('versao_minima_app', '0.0.0'), ('aviso_geral', '');

-- Controle de versão nas tabelas com `versao`
CREATE TRIGGER t_versao BEFORE UPDATE ON empresa   FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON lojas     FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON terminais FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON perfis    FOR EACH ROW EXECUTE FUNCTION app.checar_versao();
CREATE TRIGGER t_versao BEFORE UPDATE ON usuarios  FOR EACH ROW EXECUTE FUNCTION app.checar_versao();

-- ========== Segurança por linha (RLS) ==========
ALTER TABLE empresa            ENABLE ROW LEVEL SECURITY;
ALTER TABLE lojas              ENABLE ROW LEVEL SECURITY;
ALTER TABLE terminais          ENABLE ROW LEVEL SECURITY;
ALTER TABLE perfis             ENABLE ROW LEVEL SECURITY;
ALTER TABLE perfil_permissoes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuarios           ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuario_permissoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria          ENABLE ROW LEVEL SECURITY;
ALTER TABLE config_remota      ENABLE ROW LEVEL SECURITY;

-- Dados comuns a toda a rede: qualquer terminal autenticado lê; só o admin grava.
CREATE POLICY empresa_ler  ON empresa  FOR SELECT TO authenticated USING (app.papel() IN ('terminal','admin'));
CREATE POLICY empresa_adm  ON empresa  FOR ALL    TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());
CREATE POLICY perfis_ler   ON perfis   FOR SELECT TO authenticated USING (app.papel() IN ('terminal','admin'));
CREATE POLICY perfis_adm   ON perfis   FOR ALL    TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());
CREATE POLICY perfperm_ler ON perfil_permissoes FOR SELECT TO authenticated USING (app.papel() IN ('terminal','admin'));
CREATE POLICY perfperm_adm ON perfil_permissoes FOR ALL TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());
CREATE POLICY cfgrem_ler   ON config_remota FOR SELECT TO authenticated USING (app.papel() IN ('terminal','admin'));
CREATE POLICY cfgrem_adm   ON config_remota FOR ALL TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());

-- Lojas e terminais: o terminal vê só a própria loja; admin vê e altera tudo.
CREATE POLICY lojas_ler ON lojas FOR SELECT TO authenticated USING (app.eh_admin() OR id = app.loja_id());
CREATE POLICY lojas_adm ON lojas FOR ALL    TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());
CREATE POLICY term_ler  ON terminais FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY term_adm  ON terminais FOR ALL    TO authenticated USING (app.eh_admin()) WITH CHECK (app.eh_admin());

-- Funcionários: o terminal lê a equipe da própria loja + a administração (loja_id nulo),
-- e grava só funcionários da própria loja (nunca cria nem altera administração).
CREATE POLICY usu_ler ON usuarios FOR SELECT TO authenticated
  USING (app.eh_admin() OR (app.papel() = 'terminal' AND (loja_id = app.loja_id() OR loja_id IS NULL)));
CREATE POLICY usu_ins ON usuarios FOR INSERT TO authenticated
  WITH CHECK (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY usu_upd ON usuarios FOR UPDATE TO authenticated
  USING (app.eh_admin() OR loja_id = app.loja_id())
  WITH CHECK (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY usuperm_ler ON usuario_permissoes FOR SELECT TO authenticated
  USING (app.eh_admin() OR EXISTS (SELECT 1 FROM usuarios u WHERE u.id = usuario_id AND (app.papel() = 'terminal' AND (u.loja_id = app.loja_id() OR u.loja_id IS NULL))));
CREATE POLICY usuperm_esc ON usuario_permissoes FOR ALL TO authenticated
  USING (app.eh_admin() OR EXISTS (SELECT 1 FROM usuarios u WHERE u.id = usuario_id AND u.loja_id = app.loja_id()))
  WITH CHECK (app.eh_admin() OR EXISTS (SELECT 1 FROM usuarios u WHERE u.id = usuario_id AND u.loja_id = app.loja_id()));

-- Auditoria: só acrescenta e só da própria loja; lê a própria loja (admin lê tudo).
CREATE POLICY aud_ler ON auditoria FOR SELECT TO authenticated USING (app.eh_admin() OR loja_id = app.loja_id());
CREATE POLICY aud_ins ON auditoria FOR INSERT TO authenticated WITH CHECK (app.eh_admin() OR loja_id = app.loja_id());

-- Sem login (anon) não se acessa nada. Funções do esquema app ficam fora da API pública.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
