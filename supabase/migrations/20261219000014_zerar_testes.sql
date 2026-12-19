-- ZERAR DADOS DE TESTE na nuvem (rodar UMA vez, antes de começar a vender de verdade).
-- Apaga: vendas, caixas, sangrias/suprimentos, estoque, despesas, contas a pagar, fiado, chat e auditoria.
-- Mantém: lojas, terminais, produtos, preços, fotos, custos, promoções, funcionários, permissões, clientes e os avisos do celular.
BEGIN;
DELETE FROM venda_pagamentos;
DELETE FROM venda_itens;
DELETE FROM cliente_lancamentos;
DELETE FROM vendas;
DELETE FROM caixa_movimentos;
DELETE FROM caixa_sessoes;
DELETE FROM estoque_movimentos;
DELETE FROM lancamentos;
DELETE FROM contas_pagar;
DELETE FROM chat_mensagens;
DELETE FROM auditoria;
COMMIT;
