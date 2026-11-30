import { constants, copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type { SqlDriver } from '../db/driver'

/**
 * The one copy of the notes kept before 1.0.0 (docs/superpowers/specs/2026-11-30-sel-1.0-notepad-design.md):
 * 1.0.0 removes the daily backups along with many features, so the database as it was is copied
 * once, next to it, before the first start of the new version touches anything. It is never
 * overwritten; the damaged-file message points to it (./startup.ts).
 *
 * Only a workspace 1.0.0 has not started on yet is copied: one that has the marks of the 1.0.0
 * changes (the `notepad.*` settings, ./notepad.ts) is not "before 1.0.0" any more, so a fresh
 * 1.0.0 workspace, or one whose copy the user deleted, is not copied later as if it were.
 */
export const BEFORE_ONE_FILE = 'sel-before-1.0.0.db'

/** The settings prefix of the marks 1.0.0 leaves on the first start (./notepad.ts). */
const ONE_MARK_PREFIX = 'notepad.'

export type BeforeOne = { kind: 'copied'; path: string } | { kind: 'skipped' } | { kind: 'failed'; error: unknown }

/** Opens a database file read-only, without creating it (better-sqlite3 in the app). */
const openReadOnly = (file: string): SqlDriver => new Database(file, { readonly: true, fileMustExist: true }) as unknown as SqlDriver

/**
 * True when the file at `file` already has a mark of the 1.0.0 changes. A file whose settings
 * cannot be read counts as untouched: copying it is the safe side.
 */
export function touchedByOne(file: string, open: (file: string) => SqlDriver = openReadOnly): boolean {
  let db: SqlDriver | null = null
  try {
    db = open(file)
    const row = db.prepare('SELECT 1 AS x FROM settings WHERE key >= ? AND key < ? LIMIT 1').get(ONE_MARK_PREFIX, `${ONE_MARK_PREFIX}￿`)
    return row !== undefined
  } catch {
    return false
  } finally {
    try {
      db?.close()
    } catch {
      // Closing a read-only handle cannot lose anything.
    }
  }
}

/**
 * Copies `<userData>/<dbFile>` to `<userData>/sel-before-1.0.0.db` once, when the workspace is
 * from before 1.0.0. Never throws: a copy that failed is `failed`, for the caller to tell the user.
 */
export function copyBeforeOne(
  userData: string,
  dbFile: string,
  open: (file: string) => SqlDriver = openReadOnly,
  copy: (source: string, target: string) => void = (source, target) => copyFileSync(source, target, constants.COPYFILE_EXCL)
): BeforeOne {
  const source = join(userData, dbFile)
  const target = join(userData, BEFORE_ONE_FILE)
  try {
    if (!existsSync(source) || existsSync(target) || touchedByOne(source, open)) return { kind: 'skipped' }
    copy(source, target)
    return { kind: 'copied', path: target }
  } catch (err) {
    console.error('[data] could not keep the copy before 1.0.0', err)
    return { kind: 'failed', error: err }
  }
}

/**
 * At start, before the database opens (../index.ts): keeps the copy, and when a workspace from
 * before 1.0.0 could not be copied, asks the windows to say so (`notify`, the main notices) instead
 * of leaving it to the log. True when a copy was made.
 */
export function keepBeforeOne(
  userData: string,
  dbFile: string,
  notify: (notice: 'before-one-copy-failed') => void,
  open?: (file: string) => SqlDriver,
  copy?: (source: string, target: string) => void
): boolean {
  const result = copyBeforeOne(userData, dbFile, open, copy)
  if (result.kind === 'failed') notify('before-one-copy-failed')
  return result.kind === 'copied'
}
