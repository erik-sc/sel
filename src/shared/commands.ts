/**
 * The app's commands: what the menu, the keyboard, the command palette and the shortcuts screen
 * offer, each written down once. A command is a spec (below) kept with its feature
 * (src/shared/<feature>); `COMMANDS` lists them, one line each. From it come `MenuCommand`, the
 * app shortcuts (./shortcuts.ts), the menu's items (src/main/menu.ts), the palette's entries for
 * them (src/renderer/src/commands/builtin.ts) and the shortcuts screen's
 * (src/renderer/src/shortcuts/catalog.ts). What a command does in a window is its feature's
 * `menu` handler (src/renderer/src/features.ts), and every command must have one.
 * Pure data: free of Electron and the DOM.
 */
import { BRIEFING_COMMANDS } from './briefing'
import { HOME_COMMANDS } from './home'
import type { AppShortcut } from './shortcuts'
import { TASKS_COMMANDS } from './tasks/api'

/** The menus of the menu bar a command can sit in; `app` is macOS's application menu. */
export type MenuSubmenu = 'app' | 'file' | 'edit' | 'view' | 'help'

/** Where a command's item sits in a menu. The hundreds are groups: a separator goes between two. */
export interface MenuPlace {
  submenu: MenuSubmenu
  order: number
}

/** The groups of the shortcuts screen (see SHORTCUT_GROUPS in src/renderer/src/shortcuts/catalog.ts). */
export type ShortcutGroupId = 'general' | 'navigation' | 'pages' | 'editor' | 'blocks' | 'markdown' | 'databases'

export interface CommandSpec {
  /** Stable: what main sends a window, and the palette's id for it. */
  id: string
  /** Its keys. On Windows and Linux main catches them (src/main/menu.ts); on macOS the menu does. */
  shortcut?: Omit<AppShortcut, 'command'>
  /** Its item in the menu bar, in Title Case; `mac` moves it on macOS. */
  menu?: MenuPlace & { label: string; mac?: MenuPlace }
  /**
   * Its entry in the command palette, in sentence case; `order` places it among the built-in
   * commands when there is no query. Left out, the palette does not list it (or its feature
   * registers its own, with more to say).
   */
  palette?: { title: string; keywords?: readonly string[]; order: number }
  /** Its line on the shortcuts screen; `order` places it among the group's other lines. */
  catalog?: { group: ShortcutGroupId; label: string; keywords?: readonly string[]; order: number }
}

/** The shell's own commands: tabs, finding, the panels, the theme, settings. */
export const CORE_COMMANDS = [
  {
    id: 'new-page',
    shortcut: { accelerator: 'CmdOrCtrl+N', key: 'n', ctrl: true },
    menu: { submenu: 'file', label: 'Nova nota', order: 100 },
    palette: { title: 'Nova nota', keywords: ['new page', 'create', 'add', 'note'], order: 10 },
    catalog: { group: 'pages', label: 'Nova nota', keywords: ['new page', 'create'], order: 10 }
  },
  {
    id: 'new-tab',
    shortcut: { accelerator: 'CmdOrCtrl+T', key: 't', ctrl: true },
    menu: { submenu: 'file', label: 'Nova aba', order: 120 },
    palette: { title: 'Nova aba', keywords: ['new tab'], order: 150 },
    catalog: { group: 'navigation', label: 'Nova aba', keywords: ['new tab'], order: 30 }
  },
  {
    id: 'close-tab',
    shortcut: { accelerator: 'CmdOrCtrl+W', key: 'w', ctrl: true },
    menu: { submenu: 'file', label: 'Fechar aba', order: 300 },
    palette: { title: 'Fechar aba', keywords: ['close tab'], order: 160 },
    catalog: { group: 'navigation', label: 'Fechar a aba', keywords: ['close the tab'], order: 40 }
  },
  {
    id: 'next-tab',
    // Held down, it keeps going: the one shortcut besides prev-tab that repeats.
    shortcut: { accelerator: 'Control+Tab', key: 'tab', ctrl: true, repeat: true },
    menu: { submenu: 'view', label: 'Próxima aba', order: 500 },
    palette: { title: 'Próxima aba', keywords: ['next tab'], order: 180 },
    catalog: { group: 'navigation', label: 'Próxima aba', keywords: ['next tab'], order: 60 }
  },
  {
    id: 'prev-tab',
    shortcut: { accelerator: 'Control+Shift+Tab', key: 'tab', ctrl: true, shift: true, repeat: true },
    menu: { submenu: 'view', label: 'Aba anterior', order: 510 },
    palette: { title: 'Aba anterior', keywords: ['previous tab'], order: 190 },
    catalog: { group: 'navigation', label: 'Aba anterior', keywords: ['previous tab'], order: 70 }
  },
  {
    id: 'quick-find',
    shortcut: { accelerator: 'CmdOrCtrl+P', key: 'p', ctrl: true },
    menu: { submenu: 'file', label: 'Buscar…', order: 200 },
    palette: { title: 'Buscar uma nota…', keywords: ['find a page', 'search', 'open', 'go to', 'jump'], order: 30 },
    catalog: { group: 'general', label: 'Buscar uma nota', keywords: ['find a page', 'search'], order: 30 }
  },
  {
    id: 'find-in-page',
    shortcut: { accelerator: 'CmdOrCtrl+F', key: 'f', ctrl: true },
    menu: { submenu: 'edit', label: 'Buscar na nota…', order: 400 },
    palette: { title: 'Buscar nesta nota…', keywords: ['find in this page', 'search', 'word', 'text'], order: 40 },
    catalog: { group: 'general', label: 'Buscar nesta nota', keywords: ['find in this page', 'search', 'word'], order: 40 }
  },
  {
    id: 'command-palette',
    // The editor may take Ctrl+K first (a link on selected text): the page decides.
    shortcut: { accelerator: 'CmdOrCtrl+K', key: 'k', ctrl: true, page: true },
    menu: { submenu: 'view', label: 'Paleta de comandos…', order: 100 },
    catalog: { group: 'general', label: 'Executar um comando', keywords: ['run a command', 'palette'], order: 10 }
  },
  {
    id: 'toggle-sidebar',
    shortcut: { accelerator: 'CmdOrCtrl+\\', key: '\\', ctrl: true },
    menu: { submenu: 'view', label: 'Mostrar/ocultar barra lateral', order: 300 },
    palette: {
      title: 'Mostrar ou ocultar a barra lateral',
      keywords: ['show or hide the sidebar', 'collapse', 'expand', 'panel'],
      order: 230
    },
    catalog: { group: 'general', label: 'Mostrar ou ocultar a barra lateral', keywords: ['show or hide the sidebar'], order: 90 }
  },
  {
    id: 'toggle-theme',
    shortcut: { accelerator: 'CmdOrCtrl+Shift+L', key: 'l', ctrl: true, shift: true },
    menu: { submenu: 'view', label: 'Alternar tema claro/escuro', order: 320 },
    palette: {
      title: 'Alternar entre claro e escuro',
      keywords: ['switch between light and dark', 'theme', 'dark mode', 'night'],
      order: 310
    },
    catalog: { group: 'general', label: 'Tema claro ou escuro', keywords: ['light or dark theme', 'dark mode'], order: 80 }
  },
  {
    id: 'go-back',
    shortcut: { accelerator: 'Alt+Left', mac: 'Cmd+[', key: 'arrowleft', alt: true },
    menu: { submenu: 'view', label: 'Voltar', order: 400 },
    palette: { title: 'Voltar', keywords: ['back', 'history', 'navigate'], order: 200 },
    catalog: { group: 'navigation', label: 'Voltar', keywords: ['back', 'history'], order: 10 }
  },
  {
    id: 'go-forward',
    shortcut: { accelerator: 'Alt+Right', mac: 'Cmd+]', key: 'arrowright', alt: true },
    menu: { submenu: 'view', label: 'Avançar', order: 410 },
    palette: { title: 'Avançar', keywords: ['forward', 'history', 'navigate'], order: 210 },
    catalog: { group: 'navigation', label: 'Avançar', keywords: ['forward', 'history'], order: 20 }
  },
  {
    id: 'open-settings',
    shortcut: { accelerator: 'CmdOrCtrl+,', key: ',', ctrl: true },
    // On macOS, Settings is in the application menu.
    menu: { submenu: 'file', label: 'Ajustes…', order: 400, mac: { submenu: 'app', order: 200 } },
    palette: { title: 'Ajustes', keywords: ['settings', 'preferences', 'options'], order: 480 },
    catalog: { group: 'general', label: 'Ajustes', keywords: ['settings', 'preferences'], order: 70 }
  },
  {
    id: 'reopen-tab',
    shortcut: { accelerator: 'CmdOrCtrl+Shift+T', key: 't', ctrl: true, shift: true },
    palette: { title: 'Reabrir aba fechada', keywords: ['reopen closed tab', 'undo close', 'restore'], order: 170 },
    catalog: { group: 'navigation', label: 'Reabrir uma aba fechada', keywords: ['reopen a closed tab', 'restore'], order: 50 }
  },
  {
    id: 'new-window',
    shortcut: { accelerator: 'CmdOrCtrl+Shift+N', key: 'n', ctrl: true, shift: true },
    palette: { title: 'Nova janela', keywords: ['new window'], order: 220 },
    catalog: { group: 'general', label: 'Nova janela', keywords: ['new window'], order: 120 }
  },
  {
    id: 'keyboard-shortcuts',
    shortcut: { accelerator: 'CmdOrCtrl+/', key: '/', ctrl: true },
    menu: { submenu: 'help', label: 'Atalhos de teclado', order: 100 },
    palette: { title: 'Atalhos de teclado', keywords: ['keyboard shortcuts', 'keys', 'hotkeys', 'keybindings', 'help'], order: 900 },
    catalog: { group: 'general', label: 'Atalhos de teclado', keywords: ['keyboard shortcuts', 'keys', 'help'], order: 20 }
  },
  // Sent with an argument, by main and by links: no menu item, palette entry or keys of their own.
  /** Opens a page: arg, its id. */
  { id: 'open-page' },
  /** arg: 1-based tab position; 9 means the last tab. Main sends it for Ctrl+1…9. */
  { id: 'select-tab' }
] as const satisfies readonly CommandSpec[]

/** Every command. A feature adds its specs here, one line. */
export const COMMANDS = [
  ...CORE_COMMANDS,
  ...HOME_COMMANDS,
  ...BRIEFING_COMMANDS,
  ...TASKS_COMMANDS
] as const satisfies readonly CommandSpec[]

/** A command a window runs when main sends it (the menu, a shortcut) or the palette picks it. */
export type MenuCommand = (typeof COMMANDS)[number]['id']

/** The spec of a command, by its id. */
export function commandSpec(id: string, commands: readonly CommandSpec[] = COMMANDS): CommandSpec | undefined {
  return commands.find((command) => command.id === id)
}
