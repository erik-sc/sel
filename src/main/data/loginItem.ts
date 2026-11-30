/**
 * Until 1.0.0 the alarms could start sel with the computer, hidden in the notification area (and
 * turning on the phone connector turned that on too). 1.0.0 removed the alarms and the tray, and
 * with them the switch: so the login item is taken back here once it is found on. Free of
 * Electron imports so it can be unit-tested; ../index.ts hands in `app`.
 */

/** The argument 0.x started sel with at login. */
export const OLD_HIDDEN_FLAG = '--sel-hidden'

interface LoginItems {
  getLoginItemSettings(options: { args: string[] }): { openAtLogin: boolean }
  setLoginItemSettings(settings: { openAtLogin: boolean; args: string[] }): void
}

/** Turns off the login item 0.x registered. True when it was on. Never throws. */
export function clearOldLoginItem(app: LoginItems): boolean {
  try {
    if (!app.getLoginItemSettings({ args: [OLD_HIDDEN_FLAG] }).openAtLogin) return false
    app.setLoginItemSettings({ openAtLogin: false, args: [OLD_HIDDEN_FLAG] })
    return true
  } catch (err) {
    console.error('[main] could not turn off the old login item', err)
    return false
  }
}
