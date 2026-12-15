# Atualizar o programa sem reinstalar nas lojas

## Como funciona
1. Você publica uma versão nova no GitHub.
2. O GitHub monta o instalador do Windows sozinho (`.github/workflows/publicar.yml`) e cria o **Release**.
3. Os computadores das lojas conferem ao abrir o programa e a cada 4 horas, baixam em segundo plano e mostram um aviso na tela inicial.
4. A atualização é instalada **quando o programa for fechado** ou quando alguém tocar em **Reiniciar e atualizar agora**.
   O programa **nunca reinicia sozinho no meio de uma venda**. Se a internet falhar, ele segue na versão atual.

## Preparar uma vez
1. Crie uma conta em https://github.com e um repositório `saint-luiger-pdv`.
   - Recomendado **público**: o instalador não contém senhas nem chaves. Em repositório privado o app precisaria de um token embutido, o que não é seguro.
   - Por isso, nunca coloque no código: chave `service_role`, senha do banco, certificado digital ou CSC.
2. Suba o código deste projeto para o repositório.
3. Instale o programa **uma vez** em cada loja (o `.exe` do primeiro Release). A partir daí, só atualiza sozinho.

## Publicar uma versão nova
1. Aumente `version` no `package.json` (ex.: `0.3.1`) e faça commit.
2. Crie a etiqueta e envie: `git tag v0.3.1` e `git push origin v0.3.1`.
3. Em **Actions** acompanhe: roda a checagem de tipos, os testes e monta o instalador. Se algum teste falhar, **nada é publicado**.
4. Em poucos minutos o Release aparece e as lojas começam a receber.

## Atenção
- **Assinatura do instalador:** sem certificado de assinatura de código, o Windows mostra o aviso do SmartScreen na primeira instalação. Recomendo comprar um certificado (cadastre os segredos `CSC_LINK` e `CSC_KEY_PASSWORD` no GitHub; o workflow já tem o lugar marcado).
- **Voltar uma versão:** apague o Release com problema e publique de novo a versão boa com número maior.
- **O que isto não cobre ainda:** impedir que uma loja use versão muito antiga (a tabela `config_remota` já tem `versao_minima_app`, mas o app ainda não lê) e mudanças de banco que exijam migração local; entram junto com a sincronização.
- **Nunca testado em Windows:** o instalador e a atualização ao vivo só podem ser comprovados com um Release real. Faça o primeiro teste publicando `v0.3.0` e depois `v0.3.1` e conferindo em um computador.
