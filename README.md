# sel

Um bloco de notas que fica no seu computador.

O sel é um app de notas para o desktop. Tudo é nota: uma nota pode ter texto, listas, tabelas e
outras notas dentro. O que tem data e uma caixinha para marcar aparece em **Hoje** e no
**Calendário**. Tudo fica num arquivo no seu computador.

**[erik-sc.github.io/sel](https://erik-sc.github.io/sel/)** · [Baixar para Windows](https://github.com/erik-sc/sel/releases/latest)

![Uma nota no sel: texto, um título e uma lista de tarefas com datas, a árvore de notas à esquerda](docs/screens/nota.webp)

## Vindo da 0.15

> **Antes de sincronizar.** Atualize todos os dispositivos para a 1.0.0 antes de sincronizar: uma versão 0.15 não entende o banco de Tarefas dentro da nota 'Tarefas' e pode recusar edições ou apagá-lo ao esvaziar a lixeira.
>
> **MCP.** As ferramentas `finance_*` e `split_*` saíram. O orçamento é um banco de dados comum,
> "Orçamento mensal" (colunas Nome, Grupo, Valor mensal), que se lê e muda com `read_database`,
> `add_database_row` e `update_database_row`. Os dados antigos ficam na nota "Finanças (antigo)".
>
> **Divisão de contas.** Quem divide as contas com você e a parte de cada um ficavam no ajuste
> local `finance.household`, que continua no banco de dados mas não aparece mais em lugar nenhum.
> As despesas divididas continuam como linhas do livro-caixa antigo, em "Finanças (antigo)".

## O que ele faz

- **Tudo é nota.** As notas ficam numa árvore na barra lateral, como no Notes: uma nota dentro de
  outra é uma subpágina, mostrada como um link na nota de cima, com o caminho (Notas / Casa /
  Mudança) no alto. Cada nota tem um ícone gerado a partir dela, a data no topo e um título grande.
- **Tabelas são blocos.** Uma lista de tarefas, uma tabela ou um quadro é um bloco dentro de uma
  nota, com as visualizações Lista, Tabela, Quadro e Calendário, filtros, ordenação, fórmulas,
  relações e agregações. A tabela soma, tira a média, o mínimo, o máximo ou conta cada coluna no
  rodapé: é só clicar embaixo da coluna.
- **Hoje.** Junta as linhas de todos os bancos de dados que têm uma caixa de seleção e uma data, de
  hoje ou de antes, ainda não marcadas: as atrasadas primeiro, depois as de hoje. Uma linha que se
  repete pode ser pulada.
- **Calendário.** Dia, Semana e Mês, como o Calendário da Apple: as linhas com data do sel (com um
  círculo para marcar) e, se você conectar uma conta Google, os eventos de todas as agendas dela,
  só para leitura.
- **Orçamento.** A nota "Finanças" traz a tabela "Orçamento mensal" (Nome, Grupo, Valor mensal),
  com a soma no rodapé: renda positiva, despesas negativas.
- **Digitar.** `/` numa linha vazia abre o menu de blocos: Texto, Título, Lista de tarefas, Tabela,
  Subpágina, Data de hoje, listas, imagem, código, divisor e visualização vinculada. `# ` vira
  título e `[] ` vira lista de tarefas. Enter cria um bloco; Backspace numa linha vazia apaga.
- **Arrastar.** Linhas de listas e tabelas (na ordem que você der), cartões entre colunas de um
  quadro (muda o valor do grupo) e notas na barra lateral (soltar no meio de uma nota a torna
  subpágina). Cada arrasto diz o que fez e oferece **Desfazer**.
- **Nova tarefa de qualquer lugar.** `Ctrl+Alt+A` abre uma linha onde se escreve "pagar a luz
  amanhã 10h #casa todo mês": a data, a hora, o projeto e a repetição são lidos do texto.
- **Busca, comandos e lixeira.** `Ctrl+P` busca em todas as notas, `Ctrl+K` lista todos os
  comandos, `Ctrl+/` todos os atalhos. O que é apagado vai para a lixeira.

| | |
|---|---|
| ![Hoje: as tarefas atrasadas e as de hoje, de todos os bancos de dados](docs/screens/hoje.webp) | ![O Calendário na semana: eventos do Google e as tarefas com data](docs/screens/calendario.webp) |
| ![A nota Finanças com o Orçamento mensal e a soma no rodapé](docs/screens/orcamento.webp) | ![Um quadro: os cartões agrupados por quem faz](docs/screens/quadro.webp) |
| ![O Calendário no mês](docs/screens/calendario-mes.webp) | ![Uma nota no tema escuro](docs/screens/nota-escuro.webp) |

![Ajustes → Geral: tema, sons e atualizações](docs/screens/ajustes.webp)

## Princípios

- **Seu.** As notas são um arquivo SQLite no seu disco. Sem conta, sem servidor.
- **Quieto.** O app não faz requisições de rede por conta própria, a não ser para carregar imagens
  que você linkou, ler a sua agenda do Google se você conectar uma, sincronizar com o repositório
  que você configurou e perguntar ao GitHub por uma versão nova, se você ligar isso.
- **Leve.** Uma janela pequena e poucas dependências.
- **Cuidadoso.** A interface roda isolada, e nada que você cola ou importa é tratado como confiável.

## Instalar

Baixe o instalador para Windows em [Releases](https://github.com/erik-sc/sel/releases). Ele não
tem assinatura de código, então o Windows pergunta antes de abrir pela primeira vez.

Para saber de versões novas, ligue **Ajustes → Geral → Procurar atualizações**. O sel pergunta ao
GitHub uma vez por dia e avisa quando há uma; baixa só quando você manda e instala ao reiniciar ou
sair.

## Dados, sincronização e MCP

- **Onde ficam.** Num arquivo SQLite na pasta de dados do app. Antes de abrir pela primeira vez
  como 1.0.0, o sel guarda uma cópia do banco de dados, `sel-before-1.0.0.db`, na mesma pasta.
- **Sincronizar.** Em **Ajustes → Sincronização**, o sel mantém as notas iguais em todos os seus
  dispositivos através de um repositório git privado seu (no GitHub, por exemplo), com
  criptografia opcional por frase secreta. Mudanças feitas em dois dispositivos são mescladas;
  quando os dois mudaram o mesmo bloco, a versão que não ficou vai para a Lixeira, como uma nota
  "Conflito: …", de onde pode ser restaurada. Atualize todos os dispositivos para a 1.0.0 antes de
  sincronizar.
- **Importar e exportar.** Markdown de uma nota (menu da nota) e importação do Notion ou do
  Obsidian.
- **MCP.** Em **Ajustes → MCP**, o Claude Desktop, o Claude Code e outros apps MCP deste computador
  podem ler e mudar suas notas, bancos de dados e tarefas; com **Claude no celular** ligado, o
  Claude do celular alcança o sel por um túnel do Tailscale (veja `docs/remote-mcp.md`). O que eles
  apagam vai para a lixeira. Para o celular alcançar o sel, ele continua rodando na área de
  notificação e abre com o computador. O que você marca como **Esconder do assistente (MCP)** fica
  de fora.

### Conectar o Google Agenda

O sel lê as agendas de uma conta Google com OAuth 2.0 (só leitura, `calendar.readonly`). O
cliente OAuth é seu: crie uma vez no [Google Cloud Console](https://console.cloud.google.com), com
a conta cujas agendas o sel vai ler.

1. **Crie um projeto.** No seletor de projetos, "New project", nome `sel`, Create; selecione-o.
2. **Ative a Google Calendar API.** "APIs & Services" → "Library" → "Google Calendar API" → Enable.
3. **Tela de consentimento.** "APIs & Services" → "OAuth consent screen" (ou "Google Auth Platform"
   → "Branding"/"Audience"): tipo **External**, nome `sel`, seu e-mail como suporte e contato →
   Save. Em **Data access / Scopes**, adicione `https://www.googleapis.com/auth/calendar.readonly`
   (opcional). Deixe em **Testing** e, em **Test users / Audience**, adicione a sua conta. Em
   Testing o Google mantém o acesso por 7 dias; depois o sel avisa e "Conectar com o Google" entra
   de novo.
4. **Crie o cliente.** "APIs & Services" → "Credentials" → "Create credentials" → "OAuth client
   ID" → tipo **Desktop app** → nome `sel desktop` → Create. Copie o **Client ID** e o **Client
   secret**. Não precisa de URI de redirecionamento.
5. **No sel.** **Ajustes → Calendário → Avançado → Cliente OAuth do Google**: cole o ID e o
   segredo (ficam só neste computador; não sincronizam e nunca vão para o repositório). Depois,
   **Conectar com o Google** no alto da seção: o navegador abre, escolha a conta, permita "See your
   calendars" (o Google avisa que o app não é verificado enquanto está em Testing: "Continue") e
   volte ao sel. O e-mail e as agendas aparecem; ligue as que quiser ver. Cada computador se
   conecta por conta própria.

O mesmo passo a passo está em `docs/superpowers/plans/2026-11-30-sel-1.0-stage-5-tables-calendar.md`.

### Sons

O sel pode tocar sons curtos ao concluir, apagar, adicionar, soltar, sincronizar e em erros
(**Ajustes → Geral → Sons**, desligado por padrão). Os arquivos de som **não estão no
repositório**: cada máquina que compila o sel coloca os seus em `src/renderer/src/sound/files/`
(`done-1.mp3`, `delete-1.mp3`…; veja `src/renderer/src/sound/README.md`). Sem arquivos, o sel fica
em silêncio.

## O que saiu no 1.0.0

O 1.0.0 deixou o sel menor, em volta do bloco de notas. Saíram: o Herman e a IA embutida, o Céu,
as Meditações, o pomodoro, o LaTeX, os modelos, o feedback dentro do app, os temas e a aparência
personalizável, o Flows e o histórico de atividade, a gravação de reuniões, lembretes e alarmes,
rotinas, a frase da manhã, os blocos Finanças e Divisão de contas (os dados ficam na nota
"Finanças (antigo)"), backups e o histórico de versões das notas, as visualizações de gráfico,
galeria e cálculos, o modo foco, colunas lado a lado e a tela especial de Tarefas (agora uma nota
comum, "Tarefas"). Nenhuma nota, linha ou valor foi apagado. Detalhes em
`docs/plans/release-1.0.0.md`.

## Desenvolver

Precisa do [Node.js](https://nodejs.org) 24 ou mais novo.

```bash
npm install
npm run dev          # o app em modo de desenvolvimento
npm test             # os testes (vitest)
npm run typecheck    # TypeScript, main e interface
npm run lint         # Biome
npm run build        # compila main, preload e interface em out/
npm run pack         # um app desempacotado em release/
npm run dist         # o instalador em release/, sem publicar nada
```

O CI roda typecheck, lint e testes em cada pull request, e audita o que vai no app.

O código fica em `src/`:

- `main/` — o processo principal do Electron: armazenamento, arquivos, sincronização, MCP, Google,
  Hoje e Calendário, tarefas, atualizações.
- `preload/` — a ponte estreita que a interface pode usar.
- `renderer/` — a interface: editor, bancos de dados, a janela, e uma pasta por tela.
- `shared/` — tipos e lógica pura que os dois lados compartilham.

Cores, fontes, sombras e raios ficam em `src/renderer/src/styles/tokens.css`. Uma funcionalidade
vive na sua própria pasta e acrescenta uma linha em cada lista de funcionalidades; "Adicionar uma
feature" em `docs/codebase-knowledge/50-conventions.md` explica. O conhecimento do código começa
em `docs/codebase-knowledge/INDEX.md`.

Quando algo falha, o sel avisa e escreve em `logs/sel.log` na pasta de dados; o registro guarda a
forma da falha, nunca o seu texto.

O site fica em `site/`: uma página estática, sem build. O workflow de Pages
(`.github/workflows/pages.yml`) publica a página com as imagens de `docs/screens/` quando uma das
duas muda na `main`.

Para testar as atualizações em desenvolvimento, sirva uma pasta com um `latest.yml` em
`http://127.0.0.1:<porta>/` e abra o app com `SEL_UPDATE_FEED` apontando para lá. O app instalado
ignora a variável.

## Publicar uma versão

Uma tag publica uma versão. Para a `1.0.0`:

1. Suba `version` no `package.json` para `1.0.0`, escreva as notas em `docs/plans/release-1.0.0.md`,
   faça o commit e o merge.
2. Marque esse commit com `v1.0.0` e envie a tag: `git tag v1.0.0 && git push origin v1.0.0`.

O workflow Release (`.github/workflows/release.yml`) confere a tag com a versão, roda typecheck e
testes, compila o instalador e publica a versão com `sel-1.0.0-setup.exe`,
`sel-1.0.0-setup.exe.blockmap` e `latest.yml`.

Cada envio para um branch `release/*` gera uma versão de teste `<versão>-rc.<n>` (workflow
Preview), anexada à pré-versão `preview`. Um computador com **Ajustes → Geral → Versões de teste
neste computador** ligado procura uma a cada meia hora e instala ao reiniciar.

## Atalhos

| | |
|---|---|
| `/` | Inserir um bloco |
| `Ctrl+K` | Comandos (com texto selecionado: um link) |
| `Ctrl+/` | Todos os atalhos |
| `Ctrl+P` | Buscar |
| `Ctrl+F` | Buscar nesta nota |
| `Ctrl+N` | Nova nota |
| `Ctrl+T` / `Ctrl+W` | Nova aba / fechar aba |
| `Ctrl+\` | Mostrar ou ocultar a barra lateral |
| `Ctrl+Alt+H` | Início |
| `Ctrl+Alt+T` | Hoje |
| `Ctrl+Alt+C` | Calendário |
| `Ctrl+Alt+K` | Tarefas |
| `Ctrl+Alt+A` | Nova tarefa |
| `Ctrl+Shift+L` | Claro / escuro |

## Licença

[MIT](LICENSE)

---

*sel* vem de *selida*, "página" em grego.
