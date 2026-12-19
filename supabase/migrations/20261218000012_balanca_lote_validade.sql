-- v13 do programa: código da balança (PLU) no produto; lote e validade na entrada de estoque.
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS plu integer;
ALTER TABLE estoque_movimentos ADD COLUMN IF NOT EXISTS lote text;
ALTER TABLE estoque_movimentos ADD COLUMN IF NOT EXISTS validade date;
CREATE INDEX IF NOT EXISTS idx_produtos_plu ON produtos(plu) WHERE plu IS NOT NULL;
