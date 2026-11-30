// The commands the app has out of the box: every command with a palette entry in its spec
// (src/shared/commands.ts), plus what the shell and the page menu offer. A feature's command
// comes with its spec; anything else it offers it registers from its gate (registerCommand).
import { COMMANDS, type CommandSpec, type MenuCommand } from '@shared/commands'
import type { Block, Theme } from '@shared/types'
import { getBlock } from '@/store/blocks'
import { activeTab, tabPage } from '@/store/tabs'
import { setSettingsOpen, setTheme, useUi, type SettingsSection } from '@/store/ui'
import { routeTitle } from '@/screens'
import { IS_MAC } from '@/ui/platform'
import { duplicatePage, exportMarkdown, importMarkdown, reportError, toggleFavorite, toggleFullWidth } from '@/shell/actions'
import type { MenuHandler } from '@/feature'
import { menuHandlers } from '@/shell/menuCommands'
import { archivePage, canArchive, isArchived, unarchivePage } from '@/archive/actions'
import { ARCHIVE_KEYWORDS } from '@/archive/copy'
import { archiveCopy } from '@/archive/locale'
import { customizeSidebar, sidebarCopy } from '@/shell/sidebarLayout'
import { SIDEBAR_KEYWORDS } from '@/shell/sidebarCopy'
import { SETTINGS_SECTIONS } from '@/shell/settingsSections'
import { openSidebarPanel } from '@/shell/sidebarPanels'
import { registerCommands, type Command } from './registry'

/** The page (or database) in the active tab, if it is one and not in the Trash. */
function currentPage(): Block | null {
  const pageId = tabPage(activeTab())
  if (!pageId || routeTitle(pageId)) return null
  const block = getBlock(pageId)
  return block && !block.trashedAt ? block : null
}

/** A command that runs a page action on the current page, and is there only when there is one. */
function onPage(command: Omit<Command, 'run' | 'when'> & { when?: (page: Block) => boolean; run: (page: Block) => void }): Command {
  const { when, run, ...rest } = command
  return {
    ...rest,
    when: () => {
      const page = currentPage()
      return !!page && (!when || when(page))
    },
    run: () => {
      const page = currentPage()
      if (page) run(page)
    }
  }
}

/** The palette's entry for a command with one in its spec: the menu's shortcut, its handler's `when`; and its order. */
export function paletteCommand(
  spec: CommandSpec & { palette: NonNullable<CommandSpec['palette']> },
  handler: MenuHandler
): [number, Command] {
  const command = spec.id as MenuCommand
  const { title, keywords, order } = spec.palette
  const shortcut = spec.shortcut && (IS_MAC ? (spec.shortcut.mac ?? spec.shortcut.accelerator) : spec.shortcut.accelerator)
  return [
    order,
    {
      id: command,
      title,
      keywords,
      shortcut,
      when: handler.when,
      run: () => handler.run()
    }
  ]
}

function openSettings(section: SettingsSection): void {
  useUi.setState({ settingsSection: section })
  setSettingsOpen(true)
}

/** Archive or unarchive the current page; the title is read when the palette lists it, in the archive's language. */
function archiveCommand(id: string, archived: boolean, title: () => string): Command {
  return {
    id,
    get title() {
      return title()
    },
    keywords: ARCHIVE_KEYWORDS,
    when: () => {
      const page = currentPage()
      return canArchive(page) && isArchived(page) === archived
    },
    run: () => {
      const page = currentPage()
      if (page) void (archived ? unarchivePage(page.id) : archivePage(page.id))
    }
  }
}

const THEMES: [Theme, string][] = [
  ['light', 'Usar o tema claro'],
  ['dark', 'Usar o tema escuro'],
  ['system', 'Seguir o tema do sistema']
]

/** Commands numbered from `from`, ten apart: where they sit among the commands' own entries (`palette.order`). */
function numbered(from: number, commands: readonly Command[]): [number, Command][] {
  return commands.map((command, index) => [from + index * 10, command])
}

// The shell's own entries, in runs between the commands' (new-page at 10 … toggle-sidebar at 230).
const OWN: [number, Command][] = [
  ...numbered(240, [
    {
      id: 'customize-sidebar',
      get title() {
        return sidebarCopy().customizeCommand
      },
      keywords: SIDEBAR_KEYWORDS,
      run: customizeSidebar
    },
    // The Trash and the Archive stay at hand when their sidebar buttons are hidden.
    {
      id: 'open-trash',
      get title() {
        return sidebarCopy().openTrash
      },
      keywords: ['trash', 'lixeira', 'deleted', 'restore', 'apagadas'],
      run: () => openSidebarPanel('trash')
    },
    {
      id: 'open-archive',
      get title() {
        return sidebarCopy().openArchive
      },
      keywords: ['archive', 'arquivo', 'archived', 'arquivadas'],
      run: () => openSidebarPanel('archive')
    }
  ]),
  // 310: toggle-theme
  ...numbered(
    320,
    THEMES.map(
      ([theme, title]): Command => ({
        id: `theme-${theme}`,
        title,
        keywords: ['theme', 'tema', 'appearance', 'mode', 'light', 'dark', 'claro', 'escuro'],
        run: () => setTheme(theme)
      })
    )
  ),
  ...numbered(350, [
    onPage({
      id: 'page-export-markdown',
      title: 'Exportar esta nota como Markdown…',
      keywords: ['export this page as markdown', 'save', 'download', 'md', 'file'],
      run: (page) => void exportMarkdown(page.id).catch(reportError('exportar a nota'))
    }),
    {
      id: 'import-markdown',
      title: 'Importar um arquivo Markdown…',
      keywords: ['import a markdown file', 'open', 'md', 'file'],
      run: () => void importMarkdown(null).catch(reportError('importar o arquivo'))
    },
    onPage({
      id: 'page-duplicate',
      title: 'Duplicar esta nota',
      keywords: ['duplicate this page', 'copy', 'copiar'],
      run: (page) => void duplicatePage(page.id, { open: true }).catch(reportError('duplicar a nota'))
    }),
    onPage({
      id: 'page-favorite',
      title: 'Adicionar esta nota aos favoritos',
      keywords: ['add this page to favorites', 'star', 'pin'],
      when: (page) => !page.props.favorite,
      run: (page) => void toggleFavorite(page.id).catch(reportError('atualizar os favoritos'))
    }),
    onPage({
      id: 'page-unfavorite',
      title: 'Tirar esta nota dos favoritos',
      keywords: ['remove this page from favorites', 'star', 'unpin'],
      when: (page) => !!page.props.favorite,
      run: (page) => void toggleFavorite(page.id).catch(reportError('atualizar os favoritos'))
    }),
    archiveCommand('page-archive', false, () => archiveCopy().archiveThisPage),
    archiveCommand('page-unarchive', true, () => archiveCopy().unarchiveThisPage),
    onPage({
      id: 'page-full-width',
      title: 'Largura total',
      keywords: ['full width', 'wide', 'layout'],
      when: (page) => page.type === 'page' && !page.props.fullWidth,
      run: (page) => void toggleFullWidth(page.id).catch(reportError('mudar a largura da nota'))
    }),
    onPage({
      id: 'page-normal-width',
      title: 'Largura normal',
      keywords: ['normal width', 'narrow', 'layout', 'full width'],
      when: (page) => page.type === 'page' && !!page.props.fullWidth,
      run: (page) => void toggleFullWidth(page.id).catch(reportError('mudar a largura da nota'))
    }),
    onPage({
      id: 'page-new-window',
      title: 'Abrir esta nota numa nova janela',
      keywords: ['open this page in a new window'],
      run: (page) => void window.api.app.newWindow(page.id).catch(reportError('abrir uma nova janela'))
    })
  ]),
  // 480: open-settings, then each section of Settings, where its `order` puts it in their list
  ...SETTINGS_SECTIONS.map(({ id, label, keywords, order }): [number, Command] => [
    490 + order,
    {
      id: `settings-${id}`,
      title: `Ajustes: ${label}`,
      keywords: ['settings', 'preferences', 'options', ...keywords],
      run: () => openSettings(id)
    }
  ])
  // 900: keyboard-shortcuts
]

export const BUILTIN_COMMANDS: readonly Command[] = [
  ...(COMMANDS as readonly CommandSpec[]).flatMap((spec) =>
    spec.palette ? [paletteCommand({ ...spec, palette: spec.palette }, menuHandlers()[spec.id as MenuCommand])] : []
  ),
  ...OWN
]
  .sort(([a], [b]) => a - b)
  .map(([, command]) => command)

registerCommands(BUILTIN_COMMANDS)
