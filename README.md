# Slinky Desktop

**Interface gráfica para o [Claude Code](https://code.claude.com/docs) no Windows e no Linux:** várias sessões em abas, várias janelas e um painel com o modelo, o contexto usado e o consumo do seu plano, sem abrir mão do terminal.

[![Licença MIT](https://img.shields.io/github/license/GuiBertoldi/slinky-desktop)](LICENSE)
[![Última versão](https://img.shields.io/github/v/release/GuiBertoldi/slinky-desktop)](https://github.com/GuiBertoldi/slinky-desktop/releases/latest)
![Windows e Linux](https://img.shields.io/badge/plataformas-Windows%20%7C%20Linux-blue)

> **Projeto independente.** Não é afiliado, patrocinado nem aprovado pela Anthropic. "Claude" e "Claude Code" são marcas da Anthropic. O Slinky Desktop não substitui o Claude Code: ele abre o seu Claude Code instalado dentro de uma janela própria.

## Por que ele existe

O Claude Code rende mais no terminal: skills, plugins, subagentes, hooks, servidores MCP, comandos próprios e as suas configurações funcionam do jeito que foram feitos para funcionar. O preço é a rotina de terminal: várias janelas soltas, nenhuma visão de quanto do contexto já foi gasto, nenhum aviso de quanto sobrou do plano.

O Slinky Desktop parte do caminho oposto ao das interfaces que reimplementam o Claude Code. **Ele não troca o terminal por outra coisa: ele coloca o terminal de verdade dentro de uma interface mais amigável.** O que você já faz no terminal continua igual, e o app acrescenta o que faltava:

- **organização:** abas e janelas para várias conversas ao mesmo tempo, em um ou mais monitores;
- **visibilidade:** modelo, advisor, contexto, franquia do plano, tokens e custo sempre à vista;
- **atalhos:** busca e seleção de skills, botões para `/clear`, `/compact`, `/model` e `/usage`, projetos fixados.

Se você usa o Claude Code no PowerShell ou em outro terminal e quer uma interface mais fácil, sem perder nenhum recurso dele, o projeto foi feito para você.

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

## Como funciona

1. **Abre o seu Claude Code.** O app procura o `claude` já instalado (no PATH ou nos locais comuns) e o executa dentro de um terminal embutido (xterm.js com node-pty). É o mesmo programa que você abriria no PowerShell: tudo o que funciona nele funciona aqui, e o seu login, as suas skills, os seus plugins e as suas configurações são os mesmos.
2. **Recebe os números do painel pelo próprio Claude Code.** O app inicia o Claude com um arquivo de configuração extra (`--settings`) que liga a linha de status e alguns hooks, para mostrar quando ele está trabalhando. A cada atualização, o Claude entrega ao app o modelo, o contexto e o uso do plano. Nada é alterado no seu `settings.json`.
3. **Lê o histórico só para contar.** Para somar tokens e detectar as skills em uso, o app lê os arquivos de conversa do Claude Code. Ele só lê e nunca escreve neles.
4. **Tudo fica na sua máquina.** O app não faz login, não guarda credenciais e não envia os seus dados para fora. A única conexão que ele faz por conta própria é a consulta de versão nova nas *Releases* do GitHub (app instalado).

Os detalhes e os limites desse método estão em [Como os dados do painel são obtidos](#como-os-dados-do-painel-são-obtidos) e em [Limitações conhecidas](#limitações-conhecidas).

## Por que "Slinky"?

O nome é uma homenagem ao meu cachorro salsicha, que também inspirou o ícone. O projeto foi criado por [GuiBertoldi](https://github.com/GuiBertoldi).

## O que ele faz

- **Várias sessões em abas**, cada uma com o terminal completo do Claude Code.
- **Várias janelas no mesmo programa.** Clique com o botão direito em uma sessão para movê-la para uma nova janela, outra tela ou outra janela já aberta. A conversa continua a mesma, sem reiniciar.
- **Painel de detalhes** com o contexto usado (com aviso de cor perto do limite), o modelo e o advisor, a parte da franquia que **aquela sessão** consumiu, tokens e custo equivalente de API.
- **Uso total do plano** (janela de 5 horas e semanal) na barra lateral, com o horário de reinício.
- **Skills:** busca com `Ctrl+K` e lista com caixas de seleção. Marcar executa a skill, e a lista mostra as que estão em uso na sessão.
- **Troca de modelo** pelo nome do modelo na barra superior ou pelo painel.
- **Botões de comando** para `/clear`, `/compact`, `/model` e `/usage`.
- **Nova sessão** a partir da tela inicial (escreva a mensagem e aperte Enter) ou **projetos** fixados na barra lateral.
- **Fixar a sessão como projeto** com o botão de alfinete em "Nesta janela".
- **Atualização pelo próprio app:** quando há uma versão nova no GitHub, aparece um aviso na barra superior. Nada é baixado sem você clicar.
- **Tema claro e escuro**, com contraste alto, painel e barra lateral recolhíveis e apenas uma instância do programa.

## In English

**Slinky Desktop is a free, open-source desktop GUI for Claude Code on Windows and Linux.** It keeps the real Claude Code CLI as the engine, so skills, plugins, subagents, hooks, MCP servers and your own settings all work as in a terminal, and adds a friendlier layer on top: tabbed sessions, multiple windows (move a session to another monitor without restarting it), a live side panel with model, context-window usage and plan usage, a skill picker, and project shortcuts.

It is not a reimplementation of Claude Code and not an official Anthropic product. You need Claude Code installed and logged in. See [Requisitos](#requisitos) and [Instalação](#instalação) (the install commands are copy-and-paste for Windows CMD, Debian/Ubuntu and AppImage).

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

## Atualizações

O app instalado consulta as *Releases* do GitHub ao abrir e a cada 4 horas. Havendo versão nova, clique em **Atualizar** na barra superior e depois em **Reiniciar para atualizar**. Quem tem a versão 1.0.0 precisa instalar a 1.1.0 manualmente uma vez. No Linux, a atualização pelo app ainda não foi testada (principalmente no pacote `.deb`); se falhar, baixe o instalador em *Releases*. Rodando do código-fonte, atualize com `git pull && npm install`.

Para publicar uma versão: aumente `version` no `package.json`, faça o commit e envie a tag correspondente (por exemplo `v1.1.0`).

## Como usar

| Atalho | Ação |
| --- | --- |
| `Ctrl+T` | Nova sessão |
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

- **Barra de status do Claude Code.** Cada sessão aberta pelo app usa uma configuração própria (`--settings`) que registra um pequeno script como barra de status e como hook. Ele grava o que o Claude Code informa (modelo, contexto, uso do plano e se está trabalhando) numa pasta do app. O seu `~/.claude/settings.json` **não é alterado** e as sessões abertas fora do app não são afetadas.
- **Indicador de atividade.** Na aba e na barra lateral: anel girando enquanto o Claude trabalha, amarelo quando ele espera a sua permissão, verde quando está parado.
- **Histórico das conversas.** O app **só lê** os arquivos de conversa do Claude Code (`~/.claude/projects`) para contar tokens e detectar as skills usadas. Nada é escrito neles.
- **Skills.** A lista vem das pastas do Claude Code no seu computador (projeto, usuário e plugins).
- Tudo é local. O app não envia os seus dados para fora do seu computador; o app instalado só consulta o GitHub para saber se há versão nova.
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
