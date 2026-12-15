# Cronograma até 15/01/2026 (proposta)

| Semana | Entrega | Depende de |
|---|---|---|
| 1 · até 20/12 | **Base e login (pronto)** + produtos: cadastro, categorias, códigos de barras, importar planilha | — |
| 2 · 21 a 27/12 | **PDV**: venda, leitor, atalhos (F1…F12), pagamento dividido, troco, venda por peso, promoções | modelo do leitor |
| 3 · 28/12 a 03/01 | **Caixa** (abertura, sangria, fechamento) + **estoque** (entrada, perda, inventário) + alertas + **impressão térmica** | modelo da impressora |
| 4 · 04 a 10/01 | **Funcionários e permissões** (telas), financeiro, relatórios, backup automático, **NFC-e** | provedor, certificado A1 e CSC |
| 5 · 11 a 15/01 | Teste dentro da loja, treinamento da equipe, correções, instalador | — |

## Riscos (precisam de decisão)
- **NFC-e** só sai a tempo se o provedor, o certificado digital A1 e o CSC chegarem **até 20/12**. Sem isso, a primeira versão vende com comprovante não fiscal, e a loja continua emitindo a nota pelo sistema atual.
- **Sincronização entre lojas** (servidor central) é a parte mais pesada. Proposta: começar a Loja 01 sozinha em 15/01, com o chat e o painel central logo depois.
- Trocar o caixa de uma loja que já vende é arriscado. Sugestão: nos primeiros dias, rodar o sistema novo **ao lado** do atual.


## Atualização de 14/12: Supabase e atualização automática
- Pronto: esquema central (`supabase/migrations`), segurança por loja testada, serviço de atualização automática, fluxo de publicação no GitHub.
- Próximo (junto da Semana 1-2): registrar o computador no Supabase, sincronizar produtos e usuários, depois vendas e caixa (fila local com reenvio e controle de conflito).
- Depende de vocês: projeto Supabase criado e URL + chave anon enviadas; conta e repositório no GitHub; certificado de assinatura (recomendado).
