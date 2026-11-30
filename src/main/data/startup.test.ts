/**
 * The start-up whose database does not open. 1.0.0 has no backups: a damaged file is reported by
 * its path and kept as it is, and the copy made before 1.0.0 (sel-before-1.0.0.db) is pointed to
 * when it is there. Nothing is deleted or replaced.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const answers: number[] = []
const shown: { message?: string; detail?: string; buttons?: string[] }[] = []
const opened: string[] = []
vi.mock('electron', () => ({
  app: { whenReady: async () => undefined, getLocale: () => 'en-US' },
  dialog: {
    showMessageBox: vi.fn(async (options: { message?: string; detail?: string; buttons?: string[] }) => {
      shown.push(options)
      return { response: answers.shift() ?? 0 }
    }),
    showErrorBox: vi.fn()
  },
  shell: {
    openPath: vi.fn(async (path: string) => {
      opened.push(path)
      return ''
    })
  }
}))

const { recoverDatabase } = await import('./startup')

const ROOT = mkdtempSync(join(tmpdir(), 'sel-startup-'))
afterAll(() => rmSync(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))
let serial = 0

const damage = Object.assign(new Error('file is not a database'), { code: 'SQLITE_NOTADB' })

/** A damaged `sel.db` in a fresh profile folder, and the copy before 1.0.0 when asked for. */
function damagedProfile(withCopy: boolean): string {
  const userData = join(ROOT, `case-${++serial}`)
  mkdirSync(userData, { recursive: true })
  writeFileSync(join(userData, 'sel.db'), 'not a database')
  if (withCopy) writeFileSync(join(userData, 'sel-before-1.0.0.db'), 'the copy')
  return userData
}

beforeEach(() => {
  answers.length = 0
  shown.length = 0
  opened.length = 0
})

describe('a start-up whose database is damaged', () => {
  it('names the damaged file, points to the copy before 1.0.0, and keeps both', async () => {
    const userData = damagedProfile(true)
    answers.push(1)
    expect(await recoverDatabase(damage, userData)).toBeNull()
    expect(shown[0].detail).toContain(join(userData, 'sel.db'))
    expect(shown[0].detail).toContain(join(userData, 'sel-before-1.0.0.db'))
    expect(readFileSync(join(userData, 'sel.db'), 'utf8')).toBe('not a database')
    expect(readFileSync(join(userData, 'sel-before-1.0.0.db'), 'utf8')).toBe('the copy')
  })

  it('without the copy, names the damaged file and keeps it', async () => {
    const userData = damagedProfile(false)
    answers.push(1)
    expect(await recoverDatabase(damage, userData)).toBeNull()
    expect(shown[0].detail).toContain(join(userData, 'sel.db'))
    expect(shown[0].detail).not.toContain('sel-before-1.0.0.db')
    expect(existsSync(join(userData, 'sel.db'))).toBe(true)
  })

  it('shows the folder when asked', async () => {
    const userData = damagedProfile(true)
    answers.push(0)
    expect(await recoverDatabase(damage, userData)).toBeNull()
    expect(opened).toEqual([userData])
  })
})
