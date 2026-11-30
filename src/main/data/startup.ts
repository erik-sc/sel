import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app, dialog, shell } from 'electron'
import { DATA_COPY, dataLocale } from '../../shared/dataCopy'
import { DB_FILE } from '../legacy'
import { BEFORE_ONE_FILE } from './beforeOne'

/** True for SQLite's ways of saying a file is not a sound database. */
export function isDamageError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  if (code === 'SQLITE_CORRUPT' || code === 'SQLITE_NOTADB') return true
  const message = err instanceof Error ? err.message : String(err)
  return /not a database|malformed|corrupt/i.test(message)
}

/** True for the error of opening a database a newer sel migrated (see db/schema.ts migrate). */
export function isNewerError(err: unknown): boolean {
  return err instanceof Error && /schema version \d+ is newer/i.test(err.message)
}

/**
 * The database could not be opened at start. Instead of a raw SQLite message and an exit, the
 * person is told what happened in their language and where the file is; a damaged one is kept as
 * it is, and the copy made before 1.0.0 (./beforeOne.ts) is pointed to when it is there. Nothing
 * is deleted or replaced. Resolves with null: sel quits. Loaded only on this path (see ../index.ts).
 */
export async function recoverDatabase(error: unknown, userData: string): Promise<null> {
  await app.whenReady()
  // The settings are in the database that did not open: the system's language decides.
  const words = DATA_COPY[dataLocale(null, app.getLocale())]

  if (isNewerError(error)) {
    await dialog.showMessageBox({
      type: 'error',
      message: words.newerTitle,
      detail: words.newerDetail,
      buttons: [words.quit],
      noLink: true,
      title: 'sel'
    })
    return null
  }

  let detail: string
  if (isDamageError(error)) {
    const file = join(userData, DB_FILE)
    const copy = join(userData, BEFORE_ONE_FILE)
    detail = existsSync(copy) ? words.damagedWithCopy(file, copy) : words.damaged(file)
  } else {
    detail = words.otherDetail(error instanceof Error ? error.message : String(error), userData)
  }
  const answer = await dialog.showMessageBox({
    type: 'error',
    message: words.couldNotOpen,
    detail,
    buttons: [words.showTheFolder, words.quit],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: 'sel'
  })
  if (answer.response === 0) await shell.openPath(userData)
  return null
}
