-- ZERAR TUDO para INSTALAR DO ZERO nas lojas (rodar UMA vez, ANTES de instalar o programa na sorveteria).
-- Apaga: todo o movimento de teste E a loja, o computador (terminal), a empresa, os funcionários e os clientes de teste.
-- Mantém: produtos, categorias, preços, fotos, custos e códigos de barras (a loja nova recebe tudo sozinha),
--         os perfis/permissões padrão, as contas dos donos no app e os avisos do celular.
-- A conta do caixa (saintluiger01@gmail.com) continua existindo: ela é religada à loja nova no registro.
BEGIN;
DELETE FROM venda_pagamentos;
DELETE FROM venda_itens;
DELETE FROM cliente_lancamentos;
DELETE FROM vendas;
DELETE FROM caixa_movimentos;
DELETE FROM caixa_sessoes;
DELETE FROM estoque_movimentos;
DELETE FROM produto_precos_historico;
DELETE FROM produto_loja;
DELETE FROM lancamentos;
DELETE FROM contas_pagar;
DELETE FROM chat_mensagens;
DELETE FROM auditoria;
DELETE FROM promocoes;
DELETE FROM clientes;
DELETE FROM usuario_permissoes;
DELETE FROM usuarios;
DELETE FROM terminais;
DELETE FROM lojas;
DELETE FROM empresa;
DELETE FROM push_enviados;
COMMIT;
