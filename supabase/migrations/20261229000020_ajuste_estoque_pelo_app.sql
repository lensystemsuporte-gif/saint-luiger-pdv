-- Passo 20: os donos podem CORRIGIR o estoque pelo app, loja por loja.
-- O app grava só a diferença (tipo 'ajuste', para mais ou para menos). Nada é apagado nem alterado.
-- O horário é sempre o do servidor, para o caixa da loja não perder o ajuste se o relógio do celular estiver atrasado.
DROP POLICY IF EXISTS em_ins ON estoque_movimentos;
CREATE POLICY em_ins ON estoque_movimentos FOR INSERT TO authenticated
  WITH CHECK (
    (app.papel() = 'terminal' AND loja_id = app.loja_id())
    OR (app.eh_admin() AND tipo = 'entrada' AND qtd_milli > 0)
    OR (app.eh_admin() AND tipo = 'ajuste' AND qtd_milli BETWEEN -99999000 AND 99999000)
  );

CREATE OR REPLACE FUNCTION app.estoque_hora_servidor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF app.eh_admin() THEN NEW.criado_em := now(); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tg_estoque_hora ON estoque_movimentos;
CREATE TRIGGER tg_estoque_hora BEFORE INSERT ON estoque_movimentos FOR EACH ROW EXECUTE FUNCTION app.estoque_hora_servidor();
