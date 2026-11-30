import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BEFORE_ONE_FILE, copyBeforeOne } from './beforeOne'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sel-before-one-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('the copy kept before 1.0.0', () => {
  it('copies the database the first time', () => {
    writeFileSync(join(dir, 'sel.db'), 'first')
    const copy = copyBeforeOne(dir, 'sel.db')
    expect(copy).toBe(join(dir, BEFORE_ONE_FILE))
    expect(readFileSync(join(dir, BEFORE_ONE_FILE), 'utf8')).toBe('first')
  })

  it('does nothing the second time', () => {
    writeFileSync(join(dir, 'sel.db'), 'first')
    copyBeforeOne(dir, 'sel.db')
    writeFileSync(join(dir, 'sel.db'), 'second')
    expect(copyBeforeOne(dir, 'sel.db')).toBeNull()
    expect(readFileSync(join(dir, BEFORE_ONE_FILE), 'utf8')).toBe('first')
  })

  it('does nothing without a database', () => {
    expect(copyBeforeOne(dir, 'sel.db')).toBeNull()
    expect(existsSync(join(dir, BEFORE_ONE_FILE))).toBe(false)
  })
})
