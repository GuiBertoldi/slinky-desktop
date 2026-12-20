# Slinky Desktop

Uma interface de desktop para o **[Claude Code](https://code.claude.com/docs)**: várias sessões em abas, várias janelas, e um painel que mostra o modelo, o uso do contexto e o uso do seu plano, sem sair do terminal.

> **Projeto independente.** Não é afiliado, patrocinado nem aprovado pela Anthropic. "Claude" e "Claude Code" são marcas da Anthropic. O Slinky Desktop não substitui o Claude Code: ele abre o seu Claude Code instalado dentro de uma janela própria.

*English summary: a Windows and Linux desktop app (Electron) that runs your installed Claude Code inside tabbed and multi-window terminals, with a side panel for model, context and plan usage. You need Claude Code installed and logged in. See "Requisitos".*

## Como ele é

![Sessão com o painel de detalhes, tema escuro](docs/screenshots/02-sessao-escuro.png)

O painel da direita mostra o contexto usado, a franquia que a sessão consumiu, tokens e custo, e as skills (as que estão em uso aparecem marcadas).

| Tela inicial (claro) | Tela inicial (escuro) |
|---|---|
| ![Tela inicial, tema claro](docs/screenshots/01-inicio-claro.png) | ![Tela inicial, tema escuro](docs/screenshots/01-inicio-escuro.png) |

| Sessão (claro) | Busca de skills, `Ctrl+K` (escuro) |
|---|---|
| ![Sessão, tema claro](docs/screenshots/03-sessao-claro.png) | ![Busca de skills](docs/screenshots/04-skills-escuro.png) |

> As imagens usam **dados fictícios**: projetos de demonstração, números inventados e o texto do terminal é ilustrativo. Para gerá-las de novo, rode `npm run screenshots`.

## Por que "Slinky"?

O nome é uma homenagem ao meu cachorro salsicha, que também inspirou o ícone. O projeto foi criado por [GuiBertoldi](https://github.com/GuiBertoldi).

## O que ele faz

- **Sessões em abas** na barra lateral, cada uma com o terminal completo do Claude Code.
- **Várias janelas no mesmo programa.** Clique com o botão direito em uma sessão para movê-la para uma nova janela, outra tela ou outra janela já aberta. A conversa continua a mesma, sem reiniciar.
- **Painel de detalhes:** contexto usado, modelo e advisor, quanto da sua franquia a sessão consumiu, tokens e custo equivalente de API.
- **Uso total do plano** (janela de 5 horas e semanal) na barra lateral.
- **Skills:** busca com `Ctrl+K` e lista com caixas de seleção. Marcar executa a skill, e a lista mostra as que estão em uso na sessão.
- **Sessão avulsa** a partir da tela inicial (escreva a mensagem e aperte Enter) ou **projetos** fixados na barra lateral.
- Tema claro e escuro, painel e barra lateral recolhíveis, apenas uma instância do programa.

## Requisitos

1. **Windows 10 ou 11 (x64) ou Linux (x64).** Testado no Windows 10 e no Debian 12. O Mac não é suportado.
2. **Claude Code instalado e com login feito.** O Slinky Desktop não faz login nem guarda credenciais: ele usa a sua instalação. Siga a [documentação oficial](https://code.claude.com/docs) para instalar e abra `claude` uma vez num terminal para entrar na sua conta.
3. Para **rodar do código-fonte**: [Node.js](https://nodejs.org) 20 ou mais novo e o Git. Para só usar um instalador, não precisa de nenhum dos dois.

O app procura o Claude Code no `PATH` e nos locais de instalação comuns (inclusive a instalação via npm). Se não achar, a tela inicial mostra o botão **Localizar o Claude…** para você indicar o arquivo.

## Instalação

Troque `GuiBertoldi` pelo dono do repositório no GitHub.

### Windows

No Prompt de Comando (CMD):

```cmd
curl -L -o Slinky-Desktop-Setup.exe https://github.com/GuiBertoldi/slinky-desktop/releases/latest/download/Slinky-Desktop-Setup.exe && Slinky-Desktop-Setup.exe
```

Ou baixe o `.exe` mais recente em *Releases* e execute.

> O instalador **não é assinado digitalmente**, então o Windows pode mostrar o aviso do SmartScreen. Clique em *Mais informações* e depois em *Executar assim mesmo*. Se preferir, compile você mesmo, como em "Do código-fonte".

### Linux

**Debian, Ubuntu e derivados (pacote `.deb`):**

```bash
curl -L -o slinky-desktop.deb https://github.com/GuiBertoldi/slinky-desktop/releases/latest/download/Slinky-Desktop-amd64.deb && sudo apt install ./slinky-desktop.deb
```

Depois, abra **Slinky Desktop** pelo menu de aplicativos ou rode `slinky-desktop`.

**Qualquer distribuição (AppImage):**

```bash
curl -L -o Slinky-Desktop.AppImage https://github.com/GuiBertoldi/slinky-desktop/releases/latest/download/Slinky-Desktop-x86_64.AppImage && chmod +x Slinky-Desktop.AppImage && ./Slinky-Desktop.AppImage
```

- O AppImage precisa do FUSE 2. No Ubuntu 22.04 ou mais novo: `sudo apt install libfuse2`. Sem ele, rode `./Slinky-Desktop.AppImage --appimage-extract-and-run`.
- Só há versão para processadores x64 (não há para ARM).

### Do código-fonte (Windows e Linux)

```bash
git clone https://github.com/GuiBertoldi/slinky-desktop.git && cd slinky-desktop && npm install && npm start
```

No Linux, o Electron também precisa das bibliotecas gráficas do sistema. No Debian ou Ubuntu: `sudo apt install libgtk-3-0 libnss3 libasound2 libxss1 libxtst6 libgbm1`.

Para gerar os instaladores: `npm run dist` (Windows) ou `npm run dist:linux` (Linux). Os arquivos saem em `dist/`.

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

**Como adicionar um projeto.** A lista de projetos começa vazia, e você mesmo monta a sua:

1. Na tela inicial, clique em **Abrir projeto…** e escolha a pasta (ou arraste a pasta para a tela). Uma sessão do Claude abre nela.
2. A pasta passa a aparecer em **Recentes**, com os botões **Nova**, **Retomar**, **Fixar** e **Esquecer**.
3. Clique em **Fixar** para ela virar um bloco em **Projetos fixados**, sempre à mão. **Desafixar** a tira de lá.

Para uma conversa fora de qualquer projeto, use **Nova sessão** (`Ctrl+T`) ou escreva a mensagem na tela inicial.

A lista fica salva só no seu computador (`%APPDATA%\Slinky Desktop` no Windows, `~/.config/Slinky Desktop` no Linux).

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
- O seletor de pasta é o do sistema e não segue o tema do app. No Linux a janela usa a barra de título do seu ambiente.

## Problemas comuns

- **"O Claude Code não foi encontrado":** instale-o ou use **Localizar o Claude…**.
- **A sessão abre pedindo login:** é o Claude Code pedindo a sua conta. Entre uma vez e as próximas sessões já abrem logadas.
- **No Linux, o app não abre e a mensagem fala de `sandbox`** (comum no Ubuntu 24.04 com o AppImage ou com `npm start`): abra com `--no-sandbox`, por exemplo `./Slinky-Desktop.AppImage --no-sandbox` ou `npm start -- --no-sandbox`. O pacote `.deb` configura isso sozinho.
- **O painel fica vazio:** confira se o Claude Code está atualizado e abra uma nova sessão. O terminal funciona mesmo sem o painel.

## Desenvolvimento

```bash
npm start      # abre o app
npm test       # testes unitários
```

Os arquivos em `test/` que não terminam em `.test.js` são testes de integração que abrem janelas de verdade. Rode-os com `node_modules/.bin/electron test/<arquivo>.js`. Eles usam o PowerShell (no Linux, defina `SLINKY_TEST_EXE=/bin/bash`) no lugar do Claude, então não gastam o seu plano. Exceção: `test/packaged-check.js` abre o Claude real parado, sem enviar mensagens.

**Testar como um usuário novo:** no Windows, execute `Primeiro uso.cmd`; em qualquer sistema, defina `SLINKY_FRESH=1` antes de abrir o app (no Linux: `SLINKY_FRESH=1 slinky-desktop`). O app abre com os dados zerados e com uma pasta de configuração vazia do Claude Code, então ele aparece deslogado e você percorre o primeiro acesso do início. A sua conta e a sua pasta `~/.claude` não são alteradas, e tudo desse modo é apagado a cada abertura.

Estrutura: `src/main.js` (janelas, sessões e terminais), `src/preload.js` (ponte segura), `src/renderer/` (interface), `src/lib/` (leitura de conversas, skills, detecção do Claude e métricas).

## Licença

[MIT](LICENSE).
