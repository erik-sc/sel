// Every keyboard shortcut the app has, as the shortcuts screen (Ctrl+/) lists them. Pure: data and
// a filter, free of React, the DOM and the store.
//
// App shortcuts are their commands' lines (`catalog` in src/shared/commands.ts) and take the keys
// from APP_SHORTCUTS, so the menu, the palette and this list cannot disagree. The keys pages and tables handle themselves are
// written here; catalog.test.ts checks the editor's against editor/keyboard.ts and editor/markdown.ts.
import { COMMANDS, type CommandSpec, type MenuCommand } from '../../../shared/commands'
import { acceleratorOf, formatAccelerator } from '../../../shared/shortcuts'
import { fold, foldQuery } from '../shell/findInPage'

export interface ShortcutEntry {
  /** Unique across the list. */
  id: string
  /** What the keys do, in sentence case. */
  label: string
  /** An app shortcut: its keys are the menu command's (see APP_SHORTCUTS). */
  command?: MenuCommand
  /** Electron-style accelerators ('CmdOrCtrl+B'); several are alternatives. */
  keys?: readonly string[]
  /** Text typed to trigger it (Markdown), shown as written; a trailing space is shown as Space. */
  typed?: string
  /** Other words it is found by. */
  keywords?: readonly string[]
  /** Not on macOS (main delivers it only on Windows and Linux). */
  notMac?: boolean
  /** Its place in a group that also lists commands (their `catalog.order`); ten apart. */
  order?: number
}

export interface ShortcutGroup {
  id: string
  title: string
  entries: readonly ShortcutEntry[]
}

/**
 * The lines written here: keys that pages and tables handle themselves. In a group that
 * also lists commands (their `catalog` in src/shared/commands.ts), each has an `order` to sit among them.
 */
const OWN_GROUPS: readonly ShortcutGroup[] = [
  {
    id: 'general',
    title: 'Geral',
    entries: [
      { id: 'find-next', order: 50, label: 'Próximo resultado, na barra de busca', keys: ['Enter', 'F3'], keywords: ['search', 'buscar'] },
      {
        id: 'find-previous',
        order: 60,
        label: 'Resultado anterior, na barra de busca',
        keys: ['Shift+Enter', 'Shift+F3'],
        keywords: ['search', 'buscar']
      },
      {
        id: 'item-menu',
        order: 130,
        label: 'Abrir o menu da nota, aba, cartão ou linha em foco',
        keys: ['Shift+F10'],
        keywords: ['menu key', 'context', 'right click', 'contexto']
      },
      { id: 'zoom-in', order: 140, label: 'Aumentar o zoom', keys: ['CmdOrCtrl+Plus', 'CmdOrCtrl+='], keywords: ['zoom in', 'maior'] },
      { id: 'zoom-out', order: 150, label: 'Diminuir o zoom', keys: ['CmdOrCtrl+-'], keywords: ['zoom out', 'menor'] },
      { id: 'zoom-reset', order: 160, label: 'Tamanho real', keys: ['CmdOrCtrl+0'], keywords: ['zoom', 'reset', 'actual size'] }
    ]
  },
  {
    id: 'navigation',
    title: 'Navegação',
    entries: [
      {
        id: 'tab-move',
        order: 75,
        label: 'Mover a aba para a esquerda ou a direita, na faixa de abas',
        keys: ['Control+Shift+PageUp', 'Control+Shift+PageDown'],
        keywords: ['reorder', 'reordenar']
      },
      { id: 'tab-position', order: 80, label: 'Ir para a aba 1 a 8', keys: ['CmdOrCtrl+1…8'], notMac: true },
      { id: 'tab-last', order: 90, label: 'Ir para a última aba', keys: ['CmdOrCtrl+9'], notMac: true },
      {
        id: 'open-in-tab',
        order: 100,
        label: 'Abrir uma nota em nova aba, na barra lateral',
        keys: ['CmdOrCtrl+Click', 'CmdOrCtrl+Enter']
      },
      { id: 'calendar-day', order: 190, label: 'Um dia antes ou depois, no Calendário', keys: ['Left', 'Right'] },
      { id: 'calendar-week', order: 200, label: 'Uma semana antes ou depois, no Calendário', keys: ['Up', 'Down'] }
    ]
  },
  {
    id: 'pages',
    title: 'Notas',
    entries: [
      { id: 'undo', order: 20, label: 'Desfazer', keys: ['CmdOrCtrl+Z'], keywords: ['undo'] },
      { id: 'redo', order: 30, label: 'Refazer', keys: ['CmdOrCtrl+Shift+Z', 'CmdOrCtrl+Y'], keywords: ['redo'] },
      { id: 'rename-page', order: 50, label: 'Renomear uma nota, na barra lateral', keys: ['F2'], keywords: ['rename'] },
      {
        id: 'move-page',
        order: 52,
        label: 'Mover uma nota para cima ou para baixo, na barra lateral',
        keys: ['Alt+Shift+Up', 'Alt+Shift+Down'],
        keywords: ['reorder', 'reordenar']
      },
      {
        id: 'nest-page',
        order: 54,
        label: 'Pôr uma nota dentro da de cima, ou tirá-la de onde está',
        keys: ['Alt+Shift+Right', 'Alt+Shift+Left'],
        keywords: ['indent', 'parent', 'move', 'subpágina']
      }
    ]
  },
  {
    id: 'editor',
    title: 'Editor',
    entries: [
      { id: 'insert-block', label: 'Inserir um bloco', typed: '/', keywords: ['slash', 'menu', 'turn into', 'transformar'] },
      { id: 'new-block', label: 'Novo bloco', keys: ['Enter'] },
      { id: 'line-break', label: 'Quebra de linha no bloco', keys: ['Shift+Enter'], keywords: ['new line', 'nova linha'] },
      { id: 'bold', label: 'Negrito', keys: ['CmdOrCtrl+B'], keywords: ['bold'] },
      { id: 'italic', label: 'Itálico', keys: ['CmdOrCtrl+I'], keywords: ['italic'] },
      { id: 'underline', label: 'Sublinhado', keys: ['CmdOrCtrl+U'], keywords: ['underline'] },
      { id: 'strikethrough', label: 'Tachado', keys: ['CmdOrCtrl+Shift+S'], keywords: ['strikethrough', 'riscado'] },
      { id: 'inline-code', label: 'Código na linha', keys: ['CmdOrCtrl+E'], keywords: ['inline code'] },
      { id: 'link', label: 'Pôr um link no texto selecionado', keys: ['CmdOrCtrl+K'], keywords: ['link'] },
      { id: 'indent', label: 'Recuar', keys: ['Tab'], keywords: ['indent', 'nest'] },
      { id: 'outdent', label: 'Desfazer o recuo', keys: ['Shift+Tab'], keywords: ['outdent', 'unnest'] },
      { id: 'move-block', label: 'Mover o bloco para cima ou para baixo', keys: ['CmdOrCtrl+Shift+Up', 'CmdOrCtrl+Shift+Down'] },
      { id: 'duplicate-block', label: 'Duplicar o bloco', keys: ['CmdOrCtrl+D'], keywords: ['duplicate', 'copy', 'copiar'] },
      { id: 'select-block', label: 'Selecionar o bloco', keys: ['Escape'] },
      { id: 'select-all', label: 'Selecionar todos os blocos (aperte duas vezes)', keys: ['CmdOrCtrl+A'], keywords: ['select all'] },
      { id: 'leave-code', label: 'Sair de um bloco de código', keys: ['CmdOrCtrl+Enter', 'Shift+Enter'] },
      { id: 'toolbar', label: 'Ir para a barra de formatação, com texto selecionado', keys: ['Alt+F10'], keywords: ['format', 'toolbar'] }
    ]
  },
  {
    id: 'blocks',
    title: 'Blocos selecionados',
    entries: [
      { id: 'blocks-move-selection', label: 'Selecionar o bloco de cima ou de baixo', keys: ['Up', 'Down'] },
      { id: 'blocks-extend', label: 'Selecionar mais blocos', keys: ['Shift+Up', 'Shift+Down'] },
      { id: 'blocks-edit', label: 'Editar o bloco', keys: ['Enter'] },
      { id: 'blocks-delete', label: 'Apagar os blocos', keys: ['Backspace', 'Delete'], keywords: ['delete', 'remove', 'excluir'] },
      { id: 'blocks-indent', label: 'Recuar ou desfazer o recuo', keys: ['Tab', 'Shift+Tab'], keywords: ['indent'] },
      { id: 'blocks-move', label: 'Mover os blocos para cima ou para baixo', keys: ['CmdOrCtrl+Shift+Up', 'CmdOrCtrl+Shift+Down'] },
      { id: 'blocks-duplicate', label: 'Duplicar os blocos', keys: ['CmdOrCtrl+D'], keywords: ['duplicate', 'copy'] },
      { id: 'blocks-clear', label: 'Voltar a digitar', keys: ['Escape'], keywords: ['deselect', 'desmarcar'] },
      { id: 'blocks-menu', label: 'Abrir o menu dos blocos selecionados', keys: ['Shift+F10'], keywords: ['menu key', 'options', 'opções'] }
    ]
  },
  {
    id: 'markdown',
    title: 'Atalhos ao digitar',
    entries: [
      { id: 'md-heading-1', label: 'Título', typed: '# ', keywords: ['heading', 'titulo', 'markdown'] },
      { id: 'md-heading-3', label: 'Subtítulo', typed: '### ', keywords: ['heading 3'] },
      { id: 'md-bulleted', label: 'Lista com marcadores', typed: '- ', keywords: ['bulleted list'] },
      { id: 'md-numbered', label: 'Lista numerada', typed: '1. ', keywords: ['numbered list'] },
      { id: 'md-todo', label: 'Lista de tarefas', typed: '[] ', keywords: ['checkbox', 'task', 'to-do', 'tarefas'] },
      { id: 'md-code', label: 'Bloco de código', typed: '```', keywords: ['code block'] },
      { id: 'md-divider', label: 'Divisor', typed: '---', keywords: ['divider', 'line', 'rule', 'linha'] },
      { id: 'md-bold', label: 'Negrito', typed: '**negrito**', keywords: ['bold'] },
      { id: 'md-italic', label: 'Itálico', typed: '*itálico*', keywords: ['italic'] },
      { id: 'md-code-inline', label: 'Código na linha', typed: '`código`', keywords: ['inline code'] },
      { id: 'md-strike', label: 'Tachado', typed: '~~tachado~~', keywords: ['strikethrough'] }
    ]
  },
  {
    id: 'databases',
    title: 'Tabelas e listas',
    entries: [
      { id: 'db-move', label: 'Andar entre as células', keys: ['Up', 'Down', 'Left', 'Right'], keywords: ['table', 'tabela'] },
      { id: 'db-next-cell', label: 'Próxima célula ou a anterior', keys: ['Tab', 'Shift+Tab'] },
      { id: 'db-edge', label: 'Primeira ou última linha', keys: ['CmdOrCtrl+Up', 'CmdOrCtrl+Down'] },
      { id: 'db-row-edge', label: 'Primeira ou última célula da linha', keys: ['Home', 'End'] },
      { id: 'db-page', label: 'Uma tela acima ou abaixo', keys: ['PageUp', 'PageDown'] },
      { id: 'db-edit', label: 'Editar a célula', keys: ['Enter', 'F2'] },
      {
        id: 'db-header',
        label: 'Da primeira linha até os cabeçalhos das colunas; Esquerda, Direita, Home e End andam por eles',
        keys: ['Up'],
        keywords: ['column', 'property', 'coluna', 'propriedade']
      },
      {
        id: 'db-header-menu',
        label: 'Abrir o menu do cabeçalho de uma coluna: renomear, inserir à esquerda ou à direita',
        keys: ['Enter', 'Space', 'F2', 'Shift+F10'],
        keywords: ['column', 'property', 'rename', 'coluna', 'renomear']
      },
      { id: 'db-open', label: 'Abrir a linha como nota', keys: ['CmdOrCtrl+Enter'] },
      { id: 'db-check', label: 'Marcar ou desmarcar uma caixa', keys: ['Space'], keywords: ['checkbox'] },
      { id: 'db-clear', label: 'Limpar a célula', keys: ['Delete', 'Backspace'] },
      { id: 'db-deselect', label: 'Limpar a seleção', keys: ['Escape'] },
      {
        id: 'db-card-move',
        label: 'Mover um cartão para o grupo ao lado, num quadro',
        keys: ['Control+Alt+Left', 'Control+Alt+Right'],
        keywords: ['kanban', 'board']
      },
      {
        id: 'db-card-order',
        label: 'Mover um cartão para cima ou para baixo no grupo, num quadro',
        keys: ['Control+Alt+Up', 'Control+Alt+Down']
      },
      {
        id: 'db-event-day',
        label: 'Mover um item um dia antes ou depois, num calendário',
        keys: ['Control+Alt+Left', 'Control+Alt+Right']
      },
      {
        id: 'db-event-week',
        label: 'Mover um item uma semana antes ou depois, num calendário',
        keys: ['Control+Alt+Up', 'Control+Alt+Down']
      }
    ]
  }
]

/** `groups` with the commands' lines put in, each where its `order` says. */
export function withCommands(groups: readonly ShortcutGroup[], commands: readonly CommandSpec[]): ShortcutGroup[] {
  return groups.map((group) => {
    const own = commands.flatMap((spec): ShortcutEntry[] => {
      if (spec.catalog?.group !== group.id) return []
      const { label, keywords, order } = spec.catalog
      return [{ id: spec.id, label, command: spec.id as MenuCommand, keywords, order }]
    })
    if (!own.length) return group
    return { ...group, entries: [...group.entries, ...own].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) }
  })
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = withCommands(OWN_GROUPS, COMMANDS)

export interface ShownEntry {
  id: string
  label: string
  /** In the platform's notation; alternatives. */
  keys: string[]
  /** Text to type, without its trailing space. */
  typed?: string
  /** The typed text ends with a space. */
  thenSpace?: boolean
}

export interface ShownGroup {
  id: string
  title: string
  entries: ShownEntry[]
}

export interface ShowOptions {
  mac: boolean
  /** Filter: every word must be in the label, the group title, the keys or the keywords; case and accents are ignored. */
  query?: string
}

function show(entry: ShortcutEntry, mac: boolean): ShownEntry {
  const accelerators = [...(entry.command ? [acceleratorOf(entry.command, mac)] : []), ...(entry.keys ?? [])]
  const keys = accelerators.filter((a): a is string => !!a).map((a) => formatAccelerator(a, mac))
  const typed = entry.typed
  if (typed === undefined) return { id: entry.id, label: entry.label, keys }
  const thenSpace = typed.endsWith(' ')
  return { id: entry.id, label: entry.label, keys, typed: thenSpace ? typed.trimEnd() : typed, thenSpace }
}

/** The groups and entries to list on this platform, filtered by `query`. Groups left empty are dropped. */
export function shownShortcuts({ mac, query = '' }: ShowOptions): ShownGroup[] {
  const words = foldQuery(query).split(' ').filter(Boolean)
  const out: ShownGroup[] = []
  for (const group of SHORTCUT_GROUPS) {
    const entries: ShownEntry[] = []
    for (const entry of group.entries) {
      if (entry.notMac && mac) continue
      const shown = show(entry, mac)
      if (words.length) {
        const hay = fold([group.title, entry.label, ...shown.keys, entry.typed ?? '', ...(entry.keywords ?? [])].join(' ')).text
        if (!words.every((word) => hay.includes(word))) continue
      }
      entries.push(shown)
    }
    if (entries.length) out.push({ id: group.id, title: group.title, entries })
  }
  return out
}
