import { beforeEach, describe, expect, it } from 'vitest'
import type { Block } from '../../shared/types'
import { isSystemBlock, isSystemKind, systemKindOf } from '../../shared/system'
import type { Repository } from './repository'
import { openTestRepository } from './testing'

let repo: Repository

const page = (title: string, parentId: string | null = null): Block => repo.create({ type: 'page', parentId, props: { title: [[title]] } })
const tasks = (): Block => repo.create({ type: 'database', parentId: null, props: { title: [['Tasks']], system: 'tasks' } })

beforeEach(() => {
  repo = openTestRepository()
})

describe('shared helpers', () => {
  it('recognise only known kinds on pages and databases', () => {
    expect(isSystemKind('tasks')).toBe(true)
    expect(isSystemKind('notes')).toBe(false)
    expect(systemKindOf({ type: 'database', props: { system: 'tasks' } })).toBe('tasks')
    expect(systemKindOf({ type: 'text', props: { system: 'tasks' } })).toBeNull()
    expect(systemKindOf({ type: 'database', props: { system: 'other' } })).toBeNull()
    expect(isSystemBlock({ type: 'database', props: null })).toBe(false)
    expect(isSystemBlock(null)).toBe(false)
  })
})

describe('built-in databases', () => {
  it('are created at the root or in a note, as pages or databases, with a known kind', () => {
    const db = tasks()
    expect(db.props.system).toBe('tasks')
    expect(db.props.schema).toBeDefined()
    const parent = page('Inbox')
    const table = repo.create({ type: 'database', parentId: parent.id, props: { title: [['Table']] } })
    const row = repo.create({ type: 'page', parentId: table.id, props: { title: [['Row']] } })
    expect(() => repo.create({ type: 'database', parentId: table.id, props: { system: 'tasks' } })).toThrow(/root or in a page/)
    expect(() => repo.create({ type: 'database', parentId: row.id, props: { system: 'tasks' } })).toThrow(/root or in a page/)
    expect(() => repo.create({ type: 'database', parentId: null, props: { system: 'anything' as never } })).toThrow(/Invalid built-in kind/)
  })

  it('cannot be deleted or trashed for good', () => {
    const db = tasks()
    expect(() => repo.delete(db.id)).toThrow(/cannot be deleted/)
    expect(() => repo.apply([{ op: 'delete', id: db.id }])).toThrow(/cannot be deleted/)
    expect(() => repo.deleteForever(db.id)).toThrow(/cannot be deleted/)
    const after = repo.get(db.id)
    expect(after?.trashedAt).toBeNull()
    expect(after?.parentId).toBeNull()
  })

  it('may move into a note, never into a database or a row', () => {
    const db = tasks()
    const note = page('Tarefas')
    const sub = page('Sub', note.id)
    const table = repo.create({ type: 'database', parentId: note.id, props: { title: [['Table']] } })
    const row = repo.create({ type: 'page', parentId: table.id, props: { title: [['Row']] } })
    expect(() => repo.move(db.id, table.id)).toThrow(/root or in a page/)
    expect(() => repo.move(db.id, row.id)).toThrow(/root or in a page/)
    repo.move(db.id, sub.id)
    expect(repo.get(db.id)?.parentId).toBe(sub.id)
    repo.move(db.id, null)
    expect(repo.get(db.id)?.parentId).toBeNull()
  })

  it('leave the note that holds them for its place when the note goes to the trash', () => {
    const before = page('Before')
    const note = page('Tarefas')
    const inner = page('Inner', note.id)
    const db = tasks()
    repo.move(db.id, inner.id)
    repo.delete(note.id)
    expect(repo.get(note.id)?.trashedAt).not.toBeNull()
    const after = repo.get(db.id)
    expect(after?.trashedAt).toBeNull()
    expect(after?.parentId).toBeNull()
    expect(repo.listRoot().map((b) => b.id)).toEqual([before.id, db.id])
    // Back from the trash, the note is just a note.
    repo.restore(note.id)
    expect(repo.get(db.id)?.parentId).toBeNull()
  })

  it('may be reordered among the root pages', () => {
    const first = page('First')
    const db = tasks()
    repo.move(db.id, null, null)
    expect(repo.get(db.id)?.parentId).toBeNull()
    repo.move(first.id, null, db.id)
    expect(repo.get(first.id)?.parentId).toBeNull()
  })

  it('keep their kind and their type', () => {
    const db = tasks()
    expect(() => repo.update(db.id, { props: { system: null } })).toThrow(/stop being one/)
    expect(() => repo.update(db.id, { type: 'page' })).toThrow(/change its type/)
    expect(() => repo.update(db.id, { type: 'text' })).toThrow()
    expect(repo.get(db.id)?.type).toBe('database')
    expect(repo.get(db.id)?.props.system).toBe('tasks')
    // Ordinary edits go through.
    repo.update(db.id, { props: { title: [['My tasks']], system: 'tasks' } })
    expect(repo.get(db.id)?.props.title).toEqual([['My tasks']])
  })

  it('cannot be made out of an existing block', () => {
    const plain = page('Plain')
    expect(() => repo.update(plain.id, { props: { system: 'tasks' } })).toThrow(/cannot become/)
    expect(repo.get(plain.id)?.props.system).toBeUndefined()
  })

  it('leave a failed batch without a trace', () => {
    const db = tasks()
    const other = page('Other')
    expect(() =>
      repo.apply([
        { op: 'update', id: other.id, patch: { props: { title: [['Renamed']] } } },
        { op: 'delete', id: db.id }
      ])
    ).toThrow()
    expect(repo.get(other.id)?.props.title).toEqual([['Other']])
  })

  it('duplicate into an ordinary database', () => {
    const db = tasks()
    const copy = repo.duplicate(db.id)
    expect(copy.props.system).toBeUndefined()
    expect(() => repo.delete(copy.id)).not.toThrow()
  })

  it('are never planted by a tree (imports, proposals)', () => {
    const made = repo.createTree({ type: 'database', props: { title: [['Imported']], system: 'tasks' } }, null)
    expect(made.props.system).toBeUndefined()
  })

  it('survive a bullet that held their note being deleted and the trash being emptied', () => {
    const outer = page('Outer')
    const bullet = repo.create({ type: 'bulleted_list', parentId: outer.id, props: { title: [['item']] } })
    const note = page('Tarefas', bullet.id)
    const db = tasks()
    const row = repo.create({ type: 'page', parentId: db.id, props: { title: [['Buy milk']] } })
    repo.move(db.id, note.id)
    repo.delete(bullet.id)
    // The note goes to the trash; the built-in database goes out to the nearest live page first.
    expect(repo.get(note.id)?.trashedAt).not.toBeNull()
    expect(repo.get(db.id)?.trashedAt).toBeNull()
    expect(repo.get(db.id)?.parentId).toBe(outer.id)
    repo.deleteForever(note.id)
    expect(repo.get(db.id)).not.toBeNull()
    expect(repo.get(row.id)).not.toBeNull()
  })

  it('survive delete forever of a trashed note that still holds them', () => {
    const note = page('Tarefas')
    const db = tasks()
    repo.move(db.id, note.id)
    // As a 0.15 device or an older bug could leave it: the note in the trash, the database inside.
    repo.applySync({
      put: [{ ...(repo.get(note.id) as Block), trashedAt: 1 }],
      remove: [],
      snapshots: [],
      foreign: [],
      resetPages: [],
      settings: {}
    })
    expect(repo.get(note.id)?.trashedAt).not.toBeNull()
    repo.deleteForever(note.id)
    expect(repo.get(note.id)).toBeNull()
    const after = repo.get(db.id)
    expect(after?.trashedAt).toBeNull()
    expect(after?.parentId).toBeNull()
  })

  it('go to the nearest live page when the note that holds them sits under a bullet', () => {
    const outer = page('Outer')
    const bullet = repo.create({ type: 'bulleted_list', parentId: outer.id, props: { title: [['item']] } })
    const note = page('Tarefas', bullet.id)
    const db = tasks()
    repo.move(db.id, note.id)
    repo.delete(note.id)
    expect(repo.get(db.id)?.parentId).toBe(outer.id)
  })

  it('cannot be carried into a database by moving the note that holds them', () => {
    const note = page('Tarefas')
    const db = tasks()
    repo.move(db.id, note.id)
    const table = repo.create({ type: 'database', parentId: null, props: { title: [['Table']] } })
    expect(() => repo.move(note.id, table.id)).toThrow(/root or in a page/)
    const row = repo.create({ type: 'page', parentId: table.id, props: { title: [['Row']] } })
    expect(() => repo.move(note.id, row.id)).toThrow(/root or in a page/)
    expect(repo.get(note.id)?.parentId).toBeNull()
    // Elsewhere it moves as before.
    const other = page('Other')
    repo.move(note.id, other.id)
    expect(repo.get(note.id)?.parentId).toBe(other.id)
    const bullet = repo.create({ type: 'bulleted_list', parentId: other.id, props: { title: [['item']] } })
    repo.move(note.id, bullet.id)
    expect(repo.get(note.id)?.parentId).toBe(bullet.id)
  })

  it('are put back at a live home at start when they ended up in the trash or in a database', () => {
    const outer = page('Outer')
    const note = page('Tarefas', outer.id)
    const db = tasks()
    repo.move(db.id, note.id)
    repo.applySync({
      put: [{ ...(repo.get(note.id) as Block), trashedAt: 1 }],
      remove: [],
      snapshots: [],
      foreign: [],
      resetPages: [],
      settings: {}
    })
    expect(repo.rehomeSystem(db.id)).toBe(true)
    expect(repo.get(db.id)?.parentId).toBe(outer.id)
    expect(repo.rehomeSystem(db.id)).toBe(false)
    const table = repo.create({ type: 'database', parentId: null, props: { title: [['Table']] } })
    const row = repo.create({ type: 'page', parentId: table.id, props: { title: [['Row']] } })
    repo.applySync({
      put: [{ ...(repo.get(db.id) as Block), parentId: row.id }],
      remove: [],
      snapshots: [],
      foreign: [],
      resetPages: [],
      settings: {}
    })
    expect(repo.rehomeSystem(db.id)).toBe(true)
    expect(repo.get(db.id)?.parentId).toBeNull()
    expect(repo.listRoot().some((b) => b.id === db.id)).toBe(true)
  })

  it('leave their rows free to come and go', () => {
    const db = tasks()
    const row = repo.create({ type: 'page', parentId: db.id, props: { title: [['Buy milk']] } })
    repo.delete(row.id)
    expect(repo.get(row.id)?.trashedAt).not.toBeNull()
  })
})
