-- Passo 17 · Assistente de IA (contador de uso diário)
-- Rode no Supabase em SQL Editor > New query > Run. Pode rodar mais de uma vez.
-- Só a função "ia" (na nuvem) usa esta tabela. Ninguém do app lê ou escreve nela.

CREATE TABLE IF NOT EXISTS ia_uso (
  usuario uuid NOT NULL,
  dia date NOT NULL,
  qtd integer NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario, dia)
);
ALTER TABLE ia_uso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ia_uso FROM anon, authenticated;
GRANT ALL ON ia_uso TO service_role;

CREATE OR REPLACE FUNCTION public.ia_contar(p_usuario uuid, p_dia date) RETURNS integer
LANGUAGE sql SET search_path = public AS $$
  INSERT INTO ia_uso (usuario, dia, qtd) VALUES (p_usuario, p_dia, 1)
  ON CONFLICT (usuario, dia) DO UPDATE SET qtd = ia_uso.qtd + 1
  RETURNING qtd;
$$;
REVOKE ALL ON FUNCTION public.ia_contar(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ia_contar(uuid, date) TO service_role;
