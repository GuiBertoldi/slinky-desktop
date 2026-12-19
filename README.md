# Slinky Desktop

Uma interface de desktop para o **[Claude Code](https://code.claude.com/docs)**: várias sessões em abas, várias janelas, e um painel que mostra o modelo, o uso do contexto e o uso do seu plano, sem sair do terminal.

> **Projeto independente.** Não é afiliado, patrocinado nem aprovado pela Anthropic. "Claude" e "Claude Code" são marcas da Anthropic. O Slinky Desktop não substitui o Claude Code: ele abre o seu Claude Code instalado dentro de uma janela própria.

*English summary: a Windows desktop app (Electron) that runs your installed Claude Code inside tabbed and multi-window terminals, with a side panel for model, context and plan usage. You need Claude Code installed and logged in. See "Requisitos".*

## O que ele faz

- **Sessões em abas** na barra lateral, cada uma com o terminal completo do Claude Code.
- **Várias janelas no mesmo programa.** Clique com o botão direito em uma sessão para movê-la para uma nova janela, outra tela ou outra janela já aberta. A conversa continua a mesma, sem reiniciar.
- **Painel de detalhes:** contexto usado, modelo e advisor, quanto da sua franquia a sessão consumiu, tokens e custo equivalente de API.
- **Uso total do plano** (janela de 5 horas e semanal) na barra lateral.
- **Skills:** busca com `Ctrl+K` e lista com caixas de seleção. Marcar executa a skill, e a lista mostra as que estão em uso na sessão.
- **Sessão avulsa** a partir da tela inicial (escreva a mensagem e aperte Enter) ou **projetos** fixados na barra lateral.
- Tema claro e escuro, painel e barra lateral recolhíveis, apenas uma instância do programa.

## Requisitos

1. **Windows 10 ou 11 (x64).** É a única plataforma testada. Mac e Linux podem funcionar rodando do código-fonte, mas não foram testados.
2. **Claude Code instalado e com login feito.** O Slinky Desktop não faz login nem guarda credenciais: ele usa a sua instalação. Siga a [documentação oficial](https://code.claude.com/docs) para instalar e abra `claude` uma vez num terminal para entrar na sua conta.
3. Para **rodar do código-fonte**: [Node.js](https://nodejs.org) 20 ou mais novo. Para só usar o instalador, não precisa de Node.

O app procura o Claude Code no `PATH` e nos locais de instalação comuns (inclusive a instalação via npm). Se não achar, a tela inicial mostra o botão **Localizar o Claude…** para você indicar o arquivo.

## Instalação

**Pelo instalador:** baixe o `.exe` mais recente em *Releases* e execute.

> O instalador **não é assinado digitalmente**, então o Windows mostra o aviso do SmartScreen. Clique em *Mais informações* e depois em *Executar assim mesmo*. Se preferir, compile você mesmo, como abaixo.

**Do código-fonte:**

```bash
git clone <endereço-deste-repositório>
cd slinky-desktop
npm install
npm start
```

Para gerar o instalador: `npm run dist` (o arquivo sai em `dist/`).

## Como usar

| Atalho | Ação |
| --- | --- |
| `Ctrl+T` | Nova sessão avulsa |
| `Ctrl+O` | Tela inicial (abrir projeto) |
| `Ctrl+Shift+N` | Nova janela |
| `Ctrl+K` | Buscar skill e escrever `/skill` na linha do Claude |
| `Ctrl+W` | Fechar a sessão atual |
| `Ctrl+Tab` | Próxima sessão |
| `Ctrl+B` / `Ctrl+J` | Ocultar a barra lateral / o painel |
| `Ctrl+C` | Copia se houver texto selecionado, senão interrompe |
| `Ctrl+V` | Cola |

Para abrir um projeto, use **Abrir projeto…** ou arraste uma pasta para a tela inicial. As pastas recentes aparecem na lista e podem ser fixadas.

## Como os dados do painel são obtidos

- **Barra de status do Claude Code.** Cada sessão aberta pelo app usa uma configuração própria (`--settings`) que registra um pequeno script de barra de status. Ele grava o que o Claude Code informa (modelo, contexto, uso do plano) numa pasta do app. O seu `~/.claude/settings.json` **não é alterado** e as sessões abertas fora do app não são afetadas.
- **Histórico das conversas.** O app **só lê** os arquivos de conversa do Claude Code (`~/.claude/projects`) para contar tokens e detectar as skills usadas. Nada é escrito neles.
- **Skills.** A lista vem das pastas do Claude Code no seu computador (projeto, usuário e plugins).
- Tudo é local. O app não envia nenhum dado para fora do seu computador.
- A barra de status usa o `node` se ele estiver instalado e, senão, o PowerShell que já vem no Windows.

## Limitações conhecidas

- O **uso do plano** nem sempre chega logo ao abrir uma sessão. Enquanto não chega, o painel mostra "indisponível". O comando `/usage` sempre mostra o valor.
- O **uso por sessão** é a diferença no uso da conta desde que a sessão começou, então inclui outras sessões que estiverem rodando ao mesmo tempo.
- **Desmarcar uma skill** não a descarrega: o app pede ao Claude que pare de usá-la, o que gasta uma mensagem.
- Os formatos que o Claude Code expõe podem mudar em atualizações. Quando um dado deixa de existir, o app mostra "indisponível" em vez de um número errado.
- O seletor de pasta é o do Windows e não segue o tema do app.

## Problemas comuns

- **"O Claude Code não foi encontrado":** instale-o ou use **Localizar o Claude…**.
- **A sessão abre pedindo login:** é o Claude Code pedindo a sua conta. Entre uma vez e as próximas sessões já abrem logadas.
- **O painel fica vazio:** confira se o Claude Code está atualizado e abra uma nova sessão. O terminal funciona mesmo sem o painel.

## Desenvolvimento

```bash
npm start      # abre o app
npm test       # testes unitários
```

Os arquivos em `test/` que não terminam em `.test.js` são testes de integração que abrem janelas de verdade. Rode-os com `node_modules/.bin/electron test/<arquivo>.js`. Eles usam o PowerShell no lugar do Claude, então não gastam o seu plano. Exceção: `test/packaged-check.js` abre o Claude real parado, sem enviar mensagens.

**Testar como um usuário novo:** execute `Primeiro uso.cmd` (ou defina `SLINKY_FRESH=1` antes de abrir o app). O app abre com os dados zerados e com uma pasta de configuração vazia do Claude Code, então ele aparece deslogado e você percorre o primeiro acesso do início. A sua conta e a sua pasta `~/.claude` não são alteradas, e tudo desse modo é apagado a cada abertura.

Estrutura: `src/main.js` (janelas, sessões e terminais), `src/preload.js` (ponte segura), `src/renderer/` (interface), `src/lib/` (leitura de conversas, skills, detecção do Claude e métricas).

## Licença

[MIT](LICENSE).
