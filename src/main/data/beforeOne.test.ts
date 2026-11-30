import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlDriver } from '../db/driver'
import { BEFORE_ONE_FILE, copyBeforeOne, keepBeforeOne, touchedByOne } from './beforeOne'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sel-before-one-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Opens read-only with Node's driver (tests; the app uses better-sqlite3). */
const open = (file: string): SqlDriver => new DatabaseSync(file, { readOnly: true }) as unknown as SqlDriver

/** A workspace file with the given settings keys. */
function workspace(keys: string[]): void {
  const db = new DatabaseSync(join(dir, 'sel.db'))
  db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID')
  for (const key of keys) db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(key, '1')
  db.close()
}

describe('the copy kept before 1.0.0', () => {
  it('copies a workspace 1.0.0 has not touched, the first time', () => {
    workspace(['theme'])
    const result = copyBeforeOne(dir, 'sel.db', open)
    expect(result).toEqual({ kind: 'copied', path: join(dir, BEFORE_ONE_FILE) })
    expect(existsSync(join(dir, BEFORE_ONE_FILE))).toBe(true)
  })

  it('does nothing the second time', () => {
    workspace(['theme'])
    copyBeforeOne(dir, 'sel.db', open)
    const first = readFileSync(join(dir, BEFORE_ONE_FILE))
    expect(copyBeforeOne(dir, 'sel.db', open)).toEqual({ kind: 'skipped' })
    expect(readFileSync(join(dir, BEFORE_ONE_FILE))).toEqual(first)
  })

  it('does nothing without a database', () => {
    expect(copyBeforeOne(dir, 'sel.db', open)).toEqual({ kind: 'skipped' })
    expect(existsSync(join(dir, BEFORE_ONE_FILE))).toBe(false)
  })

  it('does not copy a workspace 1.0.0 already started on (its marks are there)', () => {
    workspace(['notepad.tasksNoteAt'])
    expect(touchedByOne(join(dir, 'sel.db'), open)).toBe(true)
    expect(copyBeforeOne(dir, 'sel.db', open)).toEqual({ kind: 'skipped' })
    expect(existsSync(join(dir, BEFORE_ONE_FILE))).toBe(false)
  })

  it('says so when a workspace from before 1.0.0 cannot be copied', () => {
    workspace(['theme'])
    const blocked = join(dir, BEFORE_ONE_FILE)
    // The copy itself fails (a full disk, a locked file).
    const result = copyBeforeOne(dir, 'sel.db', open, () => {
      throw new Error('EACCES')
    })
    expect(result.kind).toBe('failed')
    expect(existsSync(blocked)).toBe(false)
  })

  it('copies a file it cannot read the marks of (the safe side)', () => {
    writeFileSync(join(dir, 'sel.db'), 'not a database')
    expect(touchedByOne(join(dir, 'sel.db'), open)).toBe(false)
    expect(copyBeforeOne(dir, 'sel.db', open).kind).toBe('copied')
  })

  it('tells the user, once, when the copy of a workspace from before 1.0.0 failed', () => {
    workspace(['theme'])
    const told: string[] = []
    const fail = (): never => {
      throw new Error('EACCES')
    }
    expect(keepBeforeOne(dir, 'sel.db', (notice) => told.push(notice), open, fail)).toBe(false)
    expect(told).toEqual(['before-one-copy-failed'])
    expect(keepBeforeOne(dir, 'sel.db', (notice) => told.push(notice), open)).toBe(true)
    expect(keepBeforeOne(dir, 'sel.db', (notice) => told.push(notice), open)).toBe(false)
    expect(told).toEqual(['before-one-copy-failed'])
  })
})
