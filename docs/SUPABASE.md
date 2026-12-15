# Supabase: criar e configurar (passo a passo)

O Supabase é o banco **central** da rede: junta as lojas, guarda o histórico e permite ver tudo de qualquer lugar.
Cada computador continua com o banco **local** e vende mesmo sem internet; quando a internet volta, ele sincroniza.

## 1. Criar o projeto
1. Entre em https://supabase.com e crie uma conta (use um e-mail da empresa, não pessoal).
2. **New project** → nome `saint-luiger` → região **South America (São Paulo)**.
3. Crie uma **senha forte do banco** e guarde num gerenciador de senhas. Ela não vai para o app nem para o GitHub.
4. Plano: o gratuito pausa o projeto após cerca de uma semana sem uso e não tem backup diário. Para uma operação real, use o plano pago (confira o preço atual no site).

## 2. Aplicar o esquema do banco
1. No painel: **SQL Editor** → **New query**.
2. Cole o conteúdo de `supabase/migrations/20261214000001_base.sql` e clique em **Run**.
3. Em **Table Editor** devem aparecer: `empresa`, `lojas`, `terminais`, `perfis`, `perfil_permissoes`, `usuarios`, `usuario_permissoes`, `auditoria`, `config_remota`.

## 3. Fechar o cadastro público
**Authentication → Sign In / Providers**: desligue **Allow new users to sign up**. Só você cria as contas dos computadores.

## 4. O que me enviar
No painel, **Project Settings → API**:
- **Project URL** (`https://xxxx.supabase.co`)
- **anon public key**

Pode me enviar essas duas. **NUNCA envie nem coloque no app a `service_role` key nem a senha do banco**: elas ignoram toda a segurança.
A chave `anon` é pública por natureza; quem protege os dados são as regras de segurança por linha (RLS) do esquema, que já foram testadas.

## Como a segurança funciona
- Cada computador entra com uma conta própria, marcada com a loja a que pertence. O banco só mostra e só aceita dados daquela loja.
- Um computador da Loja 01 não lê funcionários, vendas nem auditoria da Loja 02.
- A auditoria só aceita novos registros: ninguém altera nem apaga o histórico.
- O PIN nunca sobe: só o hash (scrypt).
- Se dois computadores mudarem o mesmo registro, o segundo envio é recusado (`conflito_versao`) e o app resolve com a versão mais nova.

## Mudar o banco depois (sem reinstalar nada)
1. Crie um arquivo novo em `supabase/migrations/` com data/hora maior (ex.: `20261220000002_produtos.sql`). Nunca edite um já aplicado.
2. Aplique no SQL Editor (ou com `supabase db push`, se instalar a CLI).
3. Se mudar também o que o app grava, publique uma nova versão do app (veja `ATUALIZACOES.md`).

## Teste das regras de segurança
`supabase/testes/rls.mjs` roda 18 verificações num Postgres de verdade (isolamento entre lojas, auditoria só de acrescentar, conflito de versão, etc.).

## Segunda parte do esquema (catálogo, caixa, vendas, estoque, financeiro)
Aplique `supabase/migrations/20261215000002_catalogo_e_vendas.sql` no SQL Editor (depois da primeira). Teste das regras: `supabase/testes/rls-vendas.mjs` (19 verificações: isolamento entre lojas, venda que só pode ser cancelada, estoque e auditoria que só se acrescentam).
