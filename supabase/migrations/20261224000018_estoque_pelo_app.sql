-- Passo 18: os donos podem dar ENTRADA de estoque pelo app (ex.: estoque inicial ao cadastrar um produto).
-- O computador da loja recebe essa entrada pela sincronização. Só entrada positiva; nada é apagado nem alterado.
DROP POLICY IF EXISTS em_ins ON estoque_movimentos;
CREATE POLICY em_ins ON estoque_movimentos FOR INSERT TO authenticated
  WITH CHECK (
    (app.papel() = 'terminal' AND loja_id = app.loja_id())
    OR (app.eh_admin() AND tipo = 'entrada' AND qtd_milli > 0)
  );
