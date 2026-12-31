-- Passo 21: os donos podem ver se o computador de cada loja está conectado à nuvem.
-- Esta tabela só tem o "sinal de vida" do computador (hora do último contato, versão). Nenhum valor de venda.
DROP POLICY IF EXISTS ts_admin ON terminal_status;
CREATE POLICY ts_admin ON terminal_status FOR SELECT TO authenticated USING (app.eh_admin());
