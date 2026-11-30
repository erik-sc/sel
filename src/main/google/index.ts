import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app, BrowserWindow, safeStorage, shell } from 'electron'
import { GOOGLE_CHANGED } from '../../shared/google'
import type { Repository } from '../db/repository'
import { listenForCode } from './oauth'
import { GoogleService, type Saved, type TokenStore } from './service'

/**
 * The Google account wired to the app: the key store of the operating system, the system browser
 * and the windows. Loaded the first time a window asks (see ./register.ts); nothing here runs, and
 * no request is made, until then.
 *
 * File: `<userData>/google/token.bin`, the sign-in (refresh and access tokens, the account's
 * e-mail) encrypted with `safeStorage`. A credential: never synced, exported or logged, and never
 * sent to a window. Refused where the system would only pretend to encrypt (Linux without a keyring).
 */

function encryptionAvailable(): boolean {
  try {
    if (!safeStorage.isEncryptionAvailable()) return false
    return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'
  } catch {
    return false
  }
}

function isSaved(value: unknown): value is Saved {
  if (!value || typeof value !== 'object') return false
  const saved = value as Record<string, unknown>
  return (
    typeof saved['clientId'] === 'string' &&
    typeof saved['accessToken'] === 'string' &&
    typeof saved['refreshToken'] === 'string' &&
    typeof saved['expiresAt'] === 'number' &&
    (saved['email'] === undefined || typeof saved['email'] === 'string')
  )
}

export function fileTokenStore(file: string): TokenStore {
  return {
    available: encryptionAvailable,
    read() {
      let data: Buffer
      try {
        data = readFileSync(file)
      } catch {
        return null
      }
      if (!encryptionAvailable()) return null
      try {
        const parsed: unknown = JSON.parse(safeStorage.decryptString(data))
        return isSaved(parsed) ? parsed : null
      } catch {
        console.error('[google] the saved sign-in could not be decrypted')
        return null
      }
    },
    write(saved) {
      if (!encryptionAvailable()) throw new Error('Este computador não tem onde guardar o acesso ao Google com segurança.')
      mkdirSync(dirname(file), { recursive: true })
      const temp = `${file}.tmp`
      writeFileSync(temp, safeStorage.encryptString(JSON.stringify(saved)), { mode: 0o600 })
      renameSync(temp, file)
    },
    clear() {
      rmSync(file, { force: true })
    }
  }
}

export class GoogleBridge {
  readonly service: GoogleService

  constructor(repo: Repository) {
    this.service = new GoogleService({
      fetch: (input, init) => globalThis.fetch(input, init),
      store: fileTokenStore(join(app.getPath('userData'), 'google', 'token.bin')),
      setting: (key) => repo.getSetting<unknown>(key),
      // Google's sign-in, in the browser the user trusts: never in a window of sel.
      openExternal: (url) => shell.openExternal(url),
      listen: (state) => listenForCode(state),
      onChange: () => this.changed()
    })
  }

  /** Tells every window that the account, its calendars or their events changed. Carries no data. */
  changed(): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(GOOGLE_CHANGED)
    }
  }
}
