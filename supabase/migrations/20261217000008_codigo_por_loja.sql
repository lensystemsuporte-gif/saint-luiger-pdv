-- O código do funcionário passa a valer POR LOJA (a Loja 01 e a Loja 02 podem ter, cada uma, o funcionário nº 1).
-- Antes era único na rede toda, o que impedia registrar a segunda loja.
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_codigo_key;
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_loja_codigo ON usuarios (loja_id, codigo);
