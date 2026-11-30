import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { IPC } from '../shared/api'
import { COMMANDS, type CommandSpec, type MenuCommand, type MenuPlace, type MenuSubmenu } from '../shared/commands'
import { APP_SHORTCUTS, ZOOM_KEYS } from '../shared/shortcuts'
import { zoomWindow } from './zoom'

const isMac = process.platform === 'darwin'

/** The app shortcuts (see APP_SHORTCUTS) with this platform's accelerators. */
const SHORTCUTS = APP_SHORTCUTS.map((s) => ({ ...s, accelerator: isMac ? (s.mac ?? s.accelerator) : s.accelerator }))

export function sendCommand(command: MenuCommand, arg?: unknown, target?: BrowserWindow | null): void {
  const win = target ?? BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  if (!win || win.isDestroyed()) return
  if (arg === undefined) win.webContents.send(IPC.command, command)
  else win.webContents.send(IPC.command, command, arg)
}

function item(spec: CommandSpec & { menu: NonNullable<CommandSpec['menu']> }): MenuItemConstructorOptions {
  const command = spec.id as MenuCommand
  return {
    label: spec.menu.label,
    accelerator: spec.shortcut && (isMac ? (spec.shortcut.mac ?? spec.shortcut.accelerator) : spec.shortcut.accelerator),
    // Elsewhere the accelerator is display-only; attachShortcuts() does the work.
    registerAccelerator: isMac,
    click: (_item, win) => sendCommand(command, undefined, win instanceof BrowserWindow ? win : null)
  }
}

/** An item of a menu at its place: the hundreds of `order` are groups, with a separator between two. */
interface Placed {
  order: number
  item: MenuItemConstructorOptions
}

/** Where a command sits in the menu bar on this platform, if anywhere. */
function placeOf(spec: CommandSpec): MenuPlace | null {
  if (!spec.menu) return null
  return isMac && spec.menu.mac ? spec.menu.mac : spec.menu
}

/**
 * Zoom In, Zoom Out and Actual Size: kept per device (zoom.ts) where the roles would forget it.
 * Each has hidden twins for the other keys that mean it (Ctrl+= where Ctrl+Plus takes Shift).
 */
function zoomItems(order: number, label: string, keys: readonly { accelerator: string }[], direction: -1 | 0 | 1): Placed[] {
  return keys.map((key, index) => ({
    order: order + index,
    item: {
      label,
      accelerator: key.accelerator,
      visible: index === 0,
      acceleratorWorksWhenHidden: true,
      click: (_item, win) => zoomWindow(win instanceof BrowserWindow ? win : BrowserWindow.getFocusedWindow(), direction)
    }
  }))
}

/** A menu: its own items (roles) and the commands that name it, in order, separated by group. */
function submenu(id: MenuSubmenu, own: readonly Placed[], commands: readonly CommandSpec[]): MenuItemConstructorOptions[] {
  const placed: Placed[] = [...own]
  for (const spec of commands) {
    const place = placeOf(spec)
    if (place?.submenu === id && spec.menu) placed.push({ order: place.order, item: item({ ...spec, menu: spec.menu }) })
  }
  placed.sort((a, b) => a.order - b.order)
  const out: MenuItemConstructorOptions[] = []
  placed.forEach((entry, index) => {
    if (index > 0 && Math.floor(entry.order / 100) !== Math.floor(placed[index - 1].order / 100)) out.push({ type: 'separator' })
    out.push(entry.item)
  })
  return out
}

/** Builds the menu bar from the commands (a test passes others: see fake/fake.test.ts). */
export function buildMenu(commands: readonly CommandSpec[] = COMMANDS): void {
  const template: MenuItemConstructorOptions[] = []
  if (isMac) {
    template.push({
      label: app.name,
      submenu: submenu(
        'app',
        [
          { order: 100, item: { role: 'about', label: 'Sobre o sel' } },
          { order: 300, item: { role: 'services', label: 'Serviços' } },
          { order: 400, item: { role: 'hide', label: 'Ocultar o sel' } },
          { order: 410, item: { role: 'hideOthers', label: 'Ocultar outros' } },
          { order: 420, item: { role: 'unhide', label: 'Mostrar tudo' } },
          { order: 500, item: { role: 'quit', label: 'Sair do sel' } }
        ],
        commands
      )
    })
  }
  template.push(
    {
      label: 'Arquivo',
      submenu: submenu(
        'file',
        isMac
          ? [{ order: 310, item: { role: 'close', label: 'Fechar janela', accelerator: 'Cmd+Shift+W' } }]
          : [{ order: 500, item: { role: 'quit', label: 'Sair' } }],
        commands
      )
    },
    {
      label: 'Editar',
      submenu: submenu(
        'edit',
        [
          { order: 100, item: { role: 'undo', label: 'Desfazer' } },
          { order: 110, item: { role: 'redo', label: 'Refazer' } },
          { order: 200, item: { role: 'cut', label: 'Recortar' } },
          { order: 210, item: { role: 'copy', label: 'Copiar' } },
          { order: 220, item: { role: 'paste', label: 'Colar' } },
          { order: 230, item: { role: 'pasteAndMatchStyle', label: 'Colar sem formatação' } },
          { order: 240, item: { role: 'delete', label: 'Apagar' } },
          { order: 300, item: { role: 'selectAll', label: 'Selecionar tudo' } }
        ],
        commands
      )
    },
    {
      label: 'Exibir',
      submenu: submenu(
        'view',
        [
          { order: 600, item: { role: 'reload', label: 'Recarregar' } },
          { order: 610, item: { role: 'forceReload', label: 'Forçar recarregamento' } },
          // Developer tools (and their Ctrl+Shift+I accelerator) exist only in unpackaged builds.
          ...(app.isPackaged ? [] : [{ order: 620, item: { role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' } } as Placed]),
          ...zoomItems(700, 'Tamanho real', ZOOM_KEYS.reset, 0),
          ...zoomItems(710, 'Aumentar', ZOOM_KEYS.in, 1),
          ...zoomItems(720, 'Diminuir', ZOOM_KEYS.out, -1),
          { order: 800, item: { role: 'togglefullscreen', label: 'Tela cheia' } }
        ],
        commands
      )
    },
    {
      label: 'Janela',
      role: 'window',
      submenu: isMac
        ? [
            { role: 'minimize', label: 'Minimizar' },
            { role: 'zoom', label: 'Zoom' },
            { type: 'separator' },
            { role: 'front', label: 'Trazer tudo para a frente' }
          ]
        : [{ role: 'minimize', label: 'Minimizar' }]
    },
    { label: 'Ajuda', role: 'help', submenu: submenu('help', [], commands) }
  )
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/** Windows/Linux: deliver the app shortcuts for this window (see APP_SHORTCUTS). */
export function attachShortcuts(win: BrowserWindow): void {
  if (isMac) return
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.meta) return
    const key = input.key.toLowerCase()
    // Ctrl+1..8 select a tab by position, Ctrl+9 the last one.
    if (input.control && !input.shift && !input.alt && /^[1-9]$/.test(key)) {
      event.preventDefault()
      sendCommand('select-tab', Number(key), win)
      return
    }
    // A `page` shortcut is left to the page, which may give the key to the editor instead.
    const match = SHORTCUTS.find(
      (s) => !s.page && s.key === key && !!s.ctrl === input.control && !!s.shift === input.shift && !!s.alt === input.alt
    )
    if (!match) return
    event.preventDefault()
    // Holding the keys down must not open a tab per repeat.
    if (!input.isAutoRepeat || match.repeat) {
      sendCommand(match.command, undefined, win)
    }
  })
}
