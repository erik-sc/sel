# Versão 1.0.0 — o bloco de notas

Status: **proposta** · 2026-11-30 · branch `release/1.0.0` (sobre a `main` da 0.15.0)

Desenho: `docs/superpowers/specs/2026-11-30-sel-1.0-notepad-design.md`. Plano e decisões de cada
etapa: `docs/superpowers/plans/2026-11-30-sel-1.0-stage-1-removal.md` a
`…-stage-6-docs-release.md` (cada um termina com as suas decisões, "Rulings").

> **Antes de sincronizar.** Atualize todos os dispositivos para a 1.0.0 antes de sincronizar: uma versão 0.15 não entende o banco de Tarefas dentro da nota 'Tarefas' e pode recusar edições ou apagá-lo ao esvaziar a lixeira.
>
> **MCP.** As ferramentas `finance_*` e `split_*` saíram. O orçamento é um banco de dados comum,
> "Orçamento mensal" (colunas Nome, Grupo, Valor mensal), que se lê e muda com `read_database`,
> `add_database_row` e `update_database_row`. Os dados antigos ficam na nota "Finanças (antigo)".
>
> **Divisão de contas.** Quem divide as contas com você e a parte de cada um ficavam no ajuste
> local `finance.household`, que continua no banco de dados mas não aparece mais em lugar nenhum.
> As despesas divididas continuam como linhas do livro-caixa antigo, em "Finanças (antigo)".

O sel 1.0.0 é um bloco de notas: tudo é nota, listas e tabelas são blocos dentro das notas, e o
que tem data aparece em Hoje e no Calendário. O app inteiro fala português.

## 1. Tudo é nota

- As notas ficam numa árvore na barra lateral, como no Notes: uma nota dentro de outra é uma
  subpágina, mostrada como link na nota de cima ("3 subpáginas", ou o começo do texto), e o
  caminho (Notas / Casa / Mudança) aparece no alto.
- **Tarefas** virou uma nota comum que guarda o banco de dados de tarefas. Não existe mais a tela
  especial de Tarefas. O banco de dados continua o mesmo (mesmo id, mesmas propriedades), então o
  MCP e o assistente seguem funcionando.
- **Finanças** é uma nota com a tabela **Orçamento mensal** (Nome; Grupo: Renda, Fixo, Variável,
  Reserva; Valor mensal), preenchida uma vez a partir do orçamento antigo, com a soma no rodapé.
  Renda é positiva, despesa é negativa. Os dados antigos de Finanças continuam inteiros na nota
  **Finanças (antigo)**.

## 2. Hoje e Calendário

- **Hoje** junta as linhas de todos os bancos de dados que têm uma caixa de seleção e uma data,
  de hoje ou de antes, ainda não marcadas: atrasadas primeiro, depois as de hoje. Uma linha que se
  repete pode ser marcada (vai para a próxima data, com Desfazer) ou pulada ("Pular"). Os eventos
  do dia da conta Google aparecem embaixo, em "Agenda".
- **Calendário** como o da Apple: Dia, Semana e Mês, o dia de hoje num círculo verde, a linha do
  agora, as linhas com data do sel no topo do dia com um círculo para marcar, e os eventos de todas
  as agendas de uma conta Google, só para leitura, com um botão por agenda para mostrar ou
  esconder. Sem conta conectada, só as linhas do sel.
- **Conectar o Google**: Ajustes → Calendário. O cliente OAuth é seu (tipo "Desktop app", criado
  no Google Cloud Console; o passo a passo está no README) e fica só neste computador. O acesso é
  `calendar.readonly`, com PKCE, e os tokens ficam lacrados pelo sistema. Os calendários por
  endereço iCal continuam, em Ajustes → Calendário → Avançado.

## 3. Escrever, tabelas e arrastar

- `/` numa linha vazia: Texto, Título, Lista de tarefas, Tabela, Subpágina, Data de hoje, e ainda
  listas, imagem, código, divisor e visualização vinculada. `# ` vira título, `[] ` vira lista de
  tarefas. Backspace numa linha vazia apaga a linha e volta para o texto de cima.
- Uma barra no alto de cada nota insere texto, título, lista de tarefas, tabela e subpágina.
- Qualquer banco de dados com caixa de seleção e data ganha "Novo item", que entende datas,
  horários, `#projeto` e repetições ("pagar a luz amanhã 10h todo mês").
- Rodapé de cálculo em cada coluna da tabela: soma, média, mínimo, máximo e contagem para números;
  contagem, vazios e preenchidos para o resto. Basta clicar embaixo da coluna.
- Arrastar: linhas de lista e tabela (na ordem que você der), cartões entre colunas de um quadro
  (muda o valor do grupo) e notas na barra lateral (soltar no meio de uma nota a torna subpágina).
  Cada arrasto diz o que fez e oferece **Desfazer**.

## 4. A cara nova

- Pastel e no jeito da Apple (Notes, Lembretes, Calendário): fundo cinza agrupado, folhas
  brancas, verde-musgo de destaque, coral suave para o que está atrasado, a fonte do sistema e
  títulos grandes. O tema escuro é o mesmo à noite.
- Cada nota tem um ícone gerado a partir dela (uma grade 5×5 espelhada, em tom pastel).
- Linhas como nos Lembretes: o título e uma linha cinza com data, projeto e repetição; ações só
  ao passar o mouse.
- Janela estreita: lista agrupada como no iPhone, e a nota abre com botão de voltar.
- **Sons** opcionais (Ajustes → Geral → Sons, desligado por padrão) ao concluir, apagar,
  adicionar, soltar, sincronizar e em erros. Os arquivos de som não vão para o repositório; cada
  máquina que compila coloca os seus em `src/renderer/src/sound/files/`.

## 5. Em português

Menus, paleta de comandos (as palavras em inglês continuam encontrando os comandos), barra
lateral, Ajustes, menus do editor e dos bancos de dados, avisos, diálogos, a folha de atalhos, as
páginas de entrada do Claude no celular e a nota de boas-vindas ("Primeiros passos"). Datas e
números seguem o formato brasileiro (`R$ 1.390,00`, `2 de dez.`), qualquer que seja o idioma do
sistema. Continuam em inglês, de propósito: as ferramentas do MCP (são lidas pelo Claude), os
nomes das propriedades do banco de dados de Tarefas e a linguagem das fórmulas.

## 6. O que saiu

Para o sel ficar só o bloco de notas, saíram: o Herman e a IA embutida (conversa, conselho,
Aplicar), o Céu, as Meditações, o pomodoro, o documento LaTeX, os modelos, o feedback dentro do
app, os temas e a aparência personalizável, o Flows e o histórico de atividade, a revisão da
semana, a gravação e transcrição de reuniões, lembretes e alarmes, rotinas, a frase da manhã, os
blocos Finanças e Divisão de contas, backups e restauração, a tela de histórico de versões, as
visualizações de gráfico, galeria e cálculos (abrem como tabela), o modo foco, colunas lado a
lado e a tela de Tarefas.

**Nenhuma nota, linha ou valor foi apagado.** Antes de abrir pela primeira vez como 1.0.0, o sel
guarda uma cópia do banco de dados, `sel-before-1.0.0.db`, na pasta de dados. Páginas antigas
de Meditações e do Céu viram notas comuns; os ajustes das funções removidas são descartados.

Ficam: notas e blocos, bancos de dados (lista, tabela, quadro, calendário), fórmulas, relações e
agregações, imagens e código, busca e paleta de comandos, lixeira e arquivo, sincronização por
git, MCP (com "Claude no celular", que mantém o sel na área de notificação e abrindo com o
computador), importação do Notion e do Obsidian, exportação, e as atualizações (opcionais).

## Verificação

`npm run typecheck`, `npm run lint`, `npx vitest run --dir src` e `npm run build` no fim da etapa
6 (os números exatos estão no plano da etapa 6). Antes do pull request, a versão é instalada no
computador do Érik para ele experimentar.
