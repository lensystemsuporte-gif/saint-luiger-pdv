# Saint Luiger PDV · como rodar no Windows

## Uma vez só, no computador de quem vai instalar
1. Instale o **Node.js 22 LTS** (nodejs.org, botão "LTS"). Marque a opção de adicionar ao PATH.
2. Descompacte este pacote, por exemplo em `C:\saint-luiger`.
3. Abra o **Prompt de Comando** (ou PowerShell) dentro da pasta e rode:

```
npm install
```

Demora alguns minutos e baixa o necessário (precisa de internet nessa hora). Não precisa instalar Visual Studio nem compilar nada.

## Para abrir o programa (modo teste)
```
npm run dev
```
Na **primeira vez** aparece a tela "Vamos configurar": confira os dados da empresa (já vêm do cupom), dê nome à Loja 01 e crie o PIN do administrador (6 a 8 números). Guarde esse PIN: ele não pode ser recuperado, só trocado.

## Para gerar o instalador (.exe)
```
npm run dist
```
O instalador sai em `dist\Saint Luiger PDV Setup 0.2.0.exe`. Instale no computador do caixa como qualquer programa.

## Onde ficam os dados
`%APPDATA%\saint-luiger-pdv\dados\saint-luiger.db`
Antes de qualquer atualização que mude o banco, o programa copia o arquivo para a pasta `backups` ao lado dele.
**Para os dados não se perderem, copie essa pasta para um pendrive ou nuvem toda semana até o backup automático ficar pronto.**

## Para rodar os testes
```
npm test
```
Devem aparecer 45 testes passando.
