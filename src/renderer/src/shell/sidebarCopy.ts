// The words of the sidebar and of its settings, in English and in Brazilian Portuguese, chosen
// like the home's and the archive's: the language set for AI answers when it is one of the two,
// else the system's. Pure: no React, no DOM.
import type { SidebarItemId, SidebarZone } from '../../../shared/sidebar'

export type SidebarLocale = 'en' | 'pt-BR'

export interface SidebarCopy {
  /** What each item is called in the sidebar and in its settings. */
  items: Record<SidebarItemId, string>
  /** Read after Tasks while its quiet mark shows: tasks are waiting to be refined. */
  toRefine: string
  /** The MCP light at the foot: whether Claude reaches sel. */
  mcp: Record<'on' | 'local' | 'starting' | 'problem' | 'off', string> & { open: string }
  /** The heading over the page tree. */
  privatePages: string
  addPage: string
  /** The compose button at the top: a new note at the root. */
  newNote: string
  /** On a narrow window, the button that goes back from a note to the list. */
  back: string
  /** Under a note's name on a narrow window: when it was last changed, or what it is. */
  edited: (date: string) => string
  database: string
  closeSidebar: string
  /** The right-click menu of an item. */
  hide: string
  customize: string
  /** When every item is hidden. */
  empty: string
  emptyAction: string
  /** Settings → Sidebar. */
  section: string
  itemsTitle: string
  itemsHelp: (palette: string) => string
  zones: Record<SidebarZone, string>
  middleHelp: string
  show: (item: string) => string
  moved: (item: string, place: number, count: number, zone: string) => string
  restore: string
  restoreHelp: string
  saveFailed: string
  /** Palette entries. */
  customizeCommand: string
  openTrash: string
  openArchive: string
}

export const SIDEBAR_COPY: Record<SidebarLocale, SidebarCopy> = {
  en: {
    items: {
      search: 'Search',
      home: 'Home',
      today: 'Today',
      calendar: 'Calendar',
      tasks: 'Tasks',
      'new-page': 'New page',
      favorites: 'Favorites',
      pages: 'Pages',
      trash: 'Trash',
      archive: 'Archive',
      settings: 'Settings',
      sync: 'Sync'
    },
    toRefine: 'tasks to refine',
    mcp: {
      on: 'MCP on',
      local: 'MCP on, this computer only',
      starting: 'MCP starting…',
      problem: 'MCP needs attention',
      off: 'MCP off',
      open: 'Open the MCP settings'
    },
    privatePages: 'Notes',
    addPage: 'Add a note',
    newNote: 'New note',
    back: 'Notes',
    edited: (date) => `Edited ${date}`,
    database: 'Database',
    closeSidebar: 'Close sidebar',
    hide: 'Hide from the sidebar',
    customize: 'Customize the sidebar…',
    empty: 'Empty sidebar',
    emptyAction: 'Customize',
    section: 'Sidebar',
    itemsTitle: 'Items',
    itemsHelp: (palette) =>
      `Drag to reorder, or use Alt+↑ and Alt+↓. A hidden item is still in the command palette (${palette}) and keeps its shortcut. The same on every synced device.`,
    zones: { top: 'Top', middle: 'Middle', footer: 'Bottom' },
    middleHelp: 'Scrolls with the pages. Its two items change places only with each other.',
    show: (item) => `Show ${item} in the sidebar`,
    moved: (item, place, count, zone) => `${item}, ${place} of ${count}, ${zone}`,
    restore: 'Restore default',
    restoreHelp: 'Every item back, in the original order.',
    saveFailed: 'The sidebar could not be saved.',
    customizeCommand: 'Customize the sidebar…',
    openTrash: 'Open the Trash',
    openArchive: 'Open the Archive'
  },
  'pt-BR': {
    items: {
      search: 'Buscar',
      home: 'Home',
      today: 'Hoje',
      calendar: 'Calendário',
      tasks: 'Tarefas',
      'new-page': 'Nova página',
      favorites: 'Favoritos',
      pages: 'Páginas',
      trash: 'Lixeira',
      archive: 'Arquivo',
      settings: 'Configurações',
      sync: 'Sincronização'
    },
    toRefine: 'tarefas a refinar',
    mcp: {
      on: 'MCP ligado',
      local: 'MCP ligado, só neste computador',
      starting: 'MCP iniciando…',
      problem: 'MCP precisa de atenção',
      off: 'MCP desligado',
      open: 'Abrir as configurações do MCP'
    },
    privatePages: 'Notas',
    addPage: 'Adicionar uma nota',
    newNote: 'Nova nota',
    back: 'Notas',
    edited: (date) => `Editada em ${date}`,
    database: 'Banco de dados',
    closeSidebar: 'Fechar a barra lateral',
    hide: 'Esconder da barra lateral',
    customize: 'Personalizar barra lateral…',
    empty: 'Barra lateral vazia',
    emptyAction: 'Personalizar',
    section: 'Barra lateral',
    itemsTitle: 'Itens',
    itemsHelp: (palette) =>
      `Arraste para reordenar, ou use Alt+↑ e Alt+↓. Um item escondido continua na paleta de comandos (${palette}) e mantém o atalho. A mesma em todos os dispositivos sincronizados.`,
    zones: { top: 'Topo', middle: 'Meio', footer: 'Rodapé' },
    middleHelp: 'Rola junto com as páginas. Seus dois itens só trocam de lugar entre si.',
    show: (item) => `Mostrar ${item} na barra lateral`,
    moved: (item, place, count, zone) => `${item}, ${place} de ${count}, ${zone}`,
    restore: 'Restaurar padrão',
    restoreHelp: 'Todos os itens de volta, na ordem original.',
    saveFailed: 'Não foi possível salvar a barra lateral.',
    customizeCommand: 'Personalizar barra lateral…',
    openTrash: 'Abrir a Lixeira',
    openArchive: 'Abrir o Arquivo'
  }
}

/** Words that find the sidebar's commands in the palette, in both languages. */
export const SIDEBAR_KEYWORDS = [
  'sidebar',
  'barra lateral',
  'reorder',
  'reordenar',
  'hide',
  'esconder',
  'customize',
  'personalizar',
  'menu'
]

export function sidebarLocale(aiLanguage: unknown, systemLocale: string | undefined): SidebarLocale {
  if (aiLanguage === 'pt-BR' || aiLanguage === 'en') return aiLanguage
  return typeof systemLocale === 'string' && /^pt\b/i.test(systemLocale) ? 'pt-BR' : 'en'
}
