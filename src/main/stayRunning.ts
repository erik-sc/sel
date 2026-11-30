import { app, BrowserWindow, Menu, Tray, type NativeImage } from 'electron'
import { MCP_STAY_KEY } from '../shared/mcp'

/**
 * Staying running for the phone connector (agreed for 1.0.0, plan of stage 1): what the alarms did
 * for MCP, without any alarm. With `mcp.stayRunning` on, sel keeps an icon in the notification
 * area, stays running when its windows close, and starts with the computer, hidden. Turning on
 * "Claude on your phone" turns it on (external/RemoteSettings.tsx); Settings → MCP turns it off.
 */

/** The argument sel is started with at login (the same as 0.x, so the old login item is this one). */
export const HIDDEN_FLAG = '--sel-hidden'

/** Whether the setting is on. */
export function staysRunning(get: (key: string) => unknown): boolean {
  return get(MCP_STAY_KEY) === true
}

/** Started at login with the setting still on: no window, only the icon. */
export function startsHidden(argv: readonly string[], on: boolean): boolean {
  return on && argv.includes(HIDDEN_FLAG)
}

/** The login item to register, or null where none is: a development build would register Electron, and Linux has none. */
export function loginItemFor(on: boolean, where: { packaged: boolean; platform: string }): { openAtLogin: boolean; args: string[] } | null {
  if (!where.packaged || where.platform === 'linux') return null
  return { openAtLogin: on, args: [HIDDEN_FLAG] }
}

let current: StayRunning | null = null

/** Starts following the setting (../index.ts, once the app is ready). */
export function startStayRunning(get: (key: string) => unknown, openWindow: () => void): StayRunning {
  current = new StayRunning(get, openWindow)
  void current.apply()
  return current
}

/** The setting changed (Settings → MCP, or the phone turned on): the icon and the login item follow. */
export function stayRunningChanged(): void {
  void current?.apply()
}

/** The icon, the login item and whether closing the last window quits, following the setting. */
export class StayRunning {
  private tray: Tray | null = null
  private icon: NativeImage | null = null

  constructor(
    private readonly get: (key: string) => unknown,
    private readonly openWindow: () => void
  ) {}

  on(): boolean {
    return staysRunning(this.get)
  }

  /** Puts the icon and the login item in line with the setting. Never throws. */
  async apply(): Promise<void> {
    const on = this.on()
    try {
      if (on && !this.tray) await this.showTray()
      else if (!on && this.tray) {
        this.tray.destroy()
        this.tray = null
      }
    } catch (err) {
      console.error('[main] could not show the notification-area icon', err)
    }
    const item = loginItemFor(on, { packaged: app.isPackaged, platform: process.platform })
    if (!item) return
    try {
      if (app.getLoginItemSettings({ args: item.args }).openAtLogin !== item.openAtLogin) app.setLoginItemSettings(item)
    } catch (err) {
      console.error('[main] could not change the login item', err)
    }
  }

  private async showTray(): Promise<void> {
    this.icon ??= await app.getFileIcon(process.execPath, { size: 'small' })
    if (this.tray || !this.on()) return
    const portuguese = /^pt\b/i.test(app.getLocale())
    const tray = new Tray(this.icon)
    tray.setToolTip('sel')
    const open = (): void => {
      const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed())
      if (!win) return this.openWindow()
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    }
    tray.on('click', open)
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: portuguese ? 'Abrir o sel' : 'Open sel', click: open },
        { type: 'separator' },
        { label: portuguese ? 'Sair' : 'Quit', click: () => app.quit() }
      ])
    )
    this.tray = tray
  }
}
