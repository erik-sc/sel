// Catalogue of block types: labels, slash-menu entries, defaults. Pure.
import type { BlockProps, BlockType, ViewType } from '@shared/types'

/** Blocks whose `props.title` is rich text edited in a contenteditable. */
export const TEXT_TYPES: readonly BlockType[] = [
  'text',
  'heading_1',
  'heading_2',
  'heading_3',
  'bulleted_list',
  'numbered_list',
  'to_do',
  'toggle',
  'quote',
  'callout'
]

export const ALL_TYPES: readonly BlockType[] = [...TEXT_TYPES, 'code', 'equation', 'divider', 'image', 'bookmark', 'page', 'database']

export function isTextType(type: BlockType): boolean {
  return TEXT_TYPES.includes(type)
}

/** Blocks whose `props.title` is plain text edited in a textarea: code. (An equation from before 1.0.0 is shown, not edited.) */
export function isPlainTextType(type: BlockType): boolean {
  return type === 'code'
}

/** Types that Enter continues on the next line. */
export function continuesOnEnter(type: BlockType): boolean {
  return type === 'bulleted_list' || type === 'numbered_list' || type === 'to_do' || type === 'toggle'
}

export const PLACEHOLDERS: Partial<Record<BlockType, string>> = {
  text: 'Escreva, ou digite / para inserir',
  heading_1: 'Título 1',
  heading_2: 'Título',
  heading_3: 'Título 3',
  bulleted_list: 'Lista',
  numbered_list: 'Lista',
  to_do: 'Tarefa',
  toggle: 'Alternância',
  quote: 'Citação',
  callout: 'Destaque'
}

export const DEFAULT_CALLOUT_ICON = '\u{1F4A1}'

export interface SlashItem {
  id: string
  label: string
  hint: string
  /** Text shown in the icon tile when no drawn icon is known for `id` (editor/menus.tsx). */
  glyph: string
  /** Words that find the item, English and Portuguese. */
  keywords: string
  /**
   * `turn` converts the current block when it is an empty paragraph (and in "Turn into");
   * `insert` adds a new block. Either way, a block with text keeps it and the new one goes after.
   */
  kind: 'turn' | 'insert'
  type: BlockType
  view?: ViewType
  /** Opens the picker of source databases and inserts a linked view of the chosen one (showing it as `view`). */
  linked?: boolean
  /** Not a plain block: a task list database (`taskListDatabaseProps`), or today's date written as text. */
  make?: 'tasks' | 'today'
}

/** The slash menu's list, opened from the block `blockId` (one menu at a time, one block per id). */
export function slashListId(blockId: string): string {
  return `pe-slash-${blockId}`
}

/** The menu's `index`th option (as filterSlashItems lists them). */
export function slashOptionId(blockId: string, index: number): string {
  return `pe-slash-${blockId}-${index}`
}

/**
 * The `/` menu: the POC's six first (Texto, Título, Lista de tarefas, Tabela, Subpágina, Data de
 * hoje), then the block types 1.0.0 keeps. Toggle, quote, callout, to-do, bookmark and the other
 * headings are no longer offered; notes that have them still show them.
 */
export const SLASH_ITEMS: SlashItem[] = [
  {
    id: 'text',
    label: 'Texto',
    hint: 'Parágrafo',
    glyph: 'Aa',
    keywords: 'text paragraph plain texto paragrafo simples',
    kind: 'turn',
    type: 'text'
  },
  {
    id: 'title',
    label: 'Título',
    hint: 'Cabeçalho de seção',
    glyph: 'H',
    keywords: 'heading title h1 h2 # titulo cabecalho secao',
    kind: 'turn',
    type: 'heading_2'
  },
  {
    id: 'tasks',
    label: 'Lista de tarefas',
    hint: 'Caixinha e data, entra no Hoje',
    glyph: '☑',
    keywords: 'todo to-do tasks checklist checkbox tarefa tarefas afazer caixa marcar',
    kind: 'insert',
    type: 'database',
    view: 'list',
    make: 'tasks'
  },
  {
    id: 'table',
    label: 'Tabela',
    hint: 'Colunas com cálculo no rodapé',
    glyph: '▦',
    keywords: 'table database grid tabela planilha banco de dados',
    kind: 'insert',
    type: 'database',
    view: 'table'
  },
  {
    id: 'subpage',
    label: 'Subpágina',
    hint: 'Uma nota dentro desta',
    glyph: '□',
    keywords: 'page subpage note pagina nota documento',
    kind: 'insert',
    type: 'page'
  },
  {
    id: 'today',
    label: 'Data de hoje',
    hint: 'Insere a data no texto',
    glyph: '📅',
    keywords: 'date today data hoje dia',
    kind: 'insert',
    type: 'text',
    make: 'today'
  },
  {
    id: 'bullet',
    label: 'Lista com marcadores',
    hint: 'Itens com marcadores',
    glyph: '•',
    keywords: 'bulleted list unordered ul marcadores topicos',
    kind: 'turn',
    type: 'bulleted_list'
  },
  {
    id: 'number',
    label: 'Lista numerada',
    hint: 'Itens numerados',
    glyph: '1.',
    keywords: 'numbered list ordered ol numerada ordenada numeros',
    kind: 'turn',
    type: 'numbered_list'
  },
  {
    id: 'image',
    label: 'Imagem',
    hint: 'Uma imagem do computador',
    glyph: '▣',
    keywords: 'image picture photo img foto figura',
    kind: 'insert',
    type: 'image'
  },
  {
    id: 'code',
    label: 'Código',
    hint: 'Trecho de código',
    glyph: '</>',
    keywords: 'code snippet pre trecho programa',
    kind: 'turn',
    type: 'code'
  },
  {
    id: 'divider',
    label: 'Divisor',
    hint: 'Uma linha entre blocos',
    glyph: '—',
    keywords: 'divider line hr separator --- linha separador',
    kind: 'insert',
    type: 'divider'
  },
  {
    id: 'db-linked',
    label: 'Visualização vinculada',
    hint: 'Mostra aqui uma tabela que já existe',
    glyph: '↗',
    keywords: 'linked view source database vinculado vinculada fonte banco de dados',
    kind: 'insert',
    type: 'database',
    linked: true
  }
]

/** Entries offered by "Turn into". */
export const TURN_INTO: SlashItem[] = SLASH_ITEMS.filter((i) => i.kind === 'turn')

/** Lower case without accents: `Citação` and `citacao` are the same query. */
export function foldSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * The items for a query, in English or Portuguese, accents and case aside: those whose
 * label starts with it, then those with a search word that does, then those that merely contain it.
 */
export function filterSlashItems(query: string): SlashItem[] {
  const all = SLASH_ITEMS
  const q = foldSearch(query.trim())
  if (!q) return all
  const label: SlashItem[] = []
  const word: SlashItem[] = []
  const contains: SlashItem[] = []
  for (const item of all) {
    const name = foldSearch(item.label)
    const keywords = foldSearch(item.keywords)
    if (name.startsWith(q)) label.push(item)
    else if (keywords.split(' ').some((k) => k.startsWith(q))) word.push(item)
    else if (name.includes(q) || keywords.includes(q)) contains.push(item)
  }
  return [...label, ...word, ...contains]
}

/** "30 de novembro de 2026": what "Data de hoje" writes. */
export function todayInWords(date: Date = new Date()): string {
  return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export const CODE_LANGUAGES = [
  'plain text',
  'bash',
  'c',
  'c++',
  'c#',
  'css',
  'go',
  'html',
  'java',
  'javascript',
  'json',
  'kotlin',
  'markdown',
  'php',
  'python',
  'ruby',
  'rust',
  'sql',
  'swift',
  'typescript',
  'yaml'
]

/** Default schema for a database created from the slash menu. */
export function defaultDatabaseProps(view: ViewType, newId: () => string): BlockProps {
  const statusId = newId()
  const label = view === 'board' ? 'Quadro' : view === 'list' ? 'Lista' : 'Tabela'
  return {
    title: [],
    schema: {
      title: { id: 'title', name: 'Nome', type: 'title' },
      [statusId]: {
        id: statusId,
        name: 'Status',
        type: 'select',
        options: [
          { id: newId(), name: 'A fazer', color: 'gray' },
          { id: newId(), name: 'Fazendo', color: 'blue' },
          { id: newId(), name: 'Feito', color: 'green' }
        ]
      }
    },
    views: [
      {
        id: newId(),
        name: label,
        type: view,
        visibleProperties: ['title', statusId],
        filters: [],
        sorts: [],
        ...(view === 'board' ? { groupBy: statusId } : {})
      }
    ]
  }
}

/**
 * A task list (the note toolbar's "Lista de tarefas"): a database in the list view whose rows have
 * a box to tick and a date, so that they show in Today.
 */
export function taskListDatabaseProps(newId: () => string): BlockProps {
  const doneId = newId()
  const dateId = newId()
  return {
    title: [['Tarefas']],
    schema: {
      title: { id: 'title', name: 'Nome', type: 'title' },
      [doneId]: { id: doneId, name: 'Feito', type: 'checkbox' },
      [dateId]: { id: dateId, name: 'Data', type: 'date' }
    },
    views: [
      {
        id: newId(),
        name: 'Lista',
        type: 'list',
        visibleProperties: ['title', doneId, dateId],
        filters: [],
        sorts: []
      }
    ]
  }
}

/** What the note toolbar inserts (editor/NoteToolbar.tsx). */
export type ToolbarInsert = 'text' | 'heading' | 'tasks' | 'table' | 'subpage'

/** Cover presets, built only from design tokens. */
export const COVER_PRESETS: string[] = [
  'var(--c-gray-bg)',
  'var(--c-brown-bg)',
  'var(--c-orange-bg)',
  'var(--c-yellow-bg)',
  'var(--c-green-bg)',
  'var(--c-blue-bg)',
  'var(--c-purple-bg)',
  'var(--c-pink-bg)',
  'var(--c-red-bg)',
  'linear-gradient(135deg, var(--c-blue-bg), var(--c-purple-bg))',
  'linear-gradient(135deg, var(--c-yellow-bg), var(--c-orange-bg))',
  'linear-gradient(135deg, var(--c-green-bg), var(--c-blue-bg))',
  'linear-gradient(135deg, var(--c-pink-bg), var(--c-yellow-bg))',
  'linear-gradient(135deg, var(--c-blue), var(--c-purple))',
  'linear-gradient(135deg, var(--c-orange), var(--c-pink))',
  'linear-gradient(135deg, var(--c-green), var(--c-blue))'
]

/** True when a stored cover value is a token-based colour/gradient rather than an image url. */
export function isCssCover(cover: string): boolean {
  return /^(var\(--c-[a-z-]+\)|linear-gradient\((\d+deg, )?var\(--c-[a-z-]+\)(, var\(--c-[a-z-]+\))+\))$/.test(cover)
}
