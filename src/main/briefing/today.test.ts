process.env.TZ = 'America/Sao_Paulo'

// Today (1.0.0): every unticked row of every database with a checkbox and a date, dated today or
// earlier, late first. Ticking a repeating row moves it on; "Pular" does the same without ticking.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AGENDA_RECURRENCE } from '../../shared/database/agenda'
import { TASK_PROPS, TASKS_DATABASE_ID, TASKS_NOTE_ID } from '../../shared/tasks'
import type { PropertySchema } from '../../shared/types'
import { ensureTasksNote } from '../data/notepad'
import type { Repository } from '../db/repository'
import { ensureTasksDatabase } from '../db/tasks'
import { openTestRepository } from '../db/testing'
import { CalendarService } from './calendars'
import { CalendarStore, type Cipher } from './secrets'
import { BriefingService } from './service'

const cipher: Cipher = { isAvailable: () => true, encrypt: (text) => Buffer.from(text), decrypt: (data) => data.toString() }

let dir = ''
let repo: Repository
const now = new Date(2026, 10, 30, 9, 0).getTime()

function service(): BriefingService {
  const store = new CalendarStore(join(dir, 'calendars.bin'), cipher)
  const calendars = new CalendarService({
    store,
    cacheFile: join(dir, 'cache.json'),
    now: () => now,
    fetch: async () => ({ status: 'ok', text: '' })
  })
  return new BriefingService({ repo, store, calendars, now: () => now })
}

const WEEKLY = JSON.stringify({ rule: 'FREQ=WEEKLY', from: 'due', text: 'toda semana' })

/** A note "Casa" with a list "Afazeres" (Feito, Data, Projeto, repetition). */
function chores(): { db: string; rows: Record<string, string> } {
  const note = repo.create({ type: 'page', parentId: null, props: { title: [['Casa']] } })
  const schema: Record<string, PropertySchema> = {
    title: { id: 'title', name: 'Nome', type: 'title' },
    f: { id: 'f', name: 'Feito', type: 'checkbox' },
    d: { id: 'd', name: 'Data', type: 'date' },
    p: { id: 'p', name: 'Projeto', type: 'select', options: [{ id: 'o1', name: 'Jardim', color: 'green' }] },
    [AGENDA_RECURRENCE]: { id: AGENDA_RECURRENCE, name: 'Repetição', type: 'text' }
  }
  const db = repo.create({ type: 'database', parentId: note.id, props: { title: [['Afazeres']], schema } })
  const add = (title: string, values: Record<string, unknown>): string =>
    repo.create({ type: 'page', parentId: db.id, props: { title: [[title]], values: values as never } }).id
  const rows = {
    late: add('Regar plantas', { d: { start: '2026-11-28' }, p: 'o1', [AGENDA_RECURRENCE]: WEEKLY }),
    today: add('Lavar louça', { d: { start: '2026-11-30T18:00' } }),
    early: add('Café', { d: { start: '2026-11-30T07:00' } }),
    tomorrow: add('Mercado', { d: { start: '2026-12-01' } }),
    ticked: add('Varrer', { d: { start: '2026-11-29' }, f: true }),
    undated: add('Algum dia', {})
  }
  return { db: db.id, rows }
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sel-today-'))
  repo = openTestRepository()
})
afterEach(() => {
  repo.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('Today', () => {
  it('gathers the unticked rows dated today or earlier from every database with a checkbox and a date', () => {
    const { db, rows } = chores()
    ensureTasksDatabase(repo)
    ensureTasksNote(repo)
    const task = repo.create({
      type: 'page',
      parentId: TASKS_DATABASE_ID,
      props: { title: [['Pagar conta']], values: { [TASK_PROPS.due]: { start: '2026-11-25' } } }
    })
    // A table without a checkbox is not an agenda, whatever its dates.
    const notes = repo.create({
      type: 'database',
      parentId: null,
      props: {
        title: [['Leituras']],
        schema: { title: { id: 'title', name: 'Nome', type: 'title' }, d: { id: 'd', name: 'Data', type: 'date' } }
      }
    })
    repo.create({ type: 'page', parentId: notes.id, props: { title: [['Livro']], values: { d: { start: '2026-11-01' } } } })

    const list = service().today()
    expect(list.date).toBe('2026-11-30')
    expect(list.late.map((item) => item.id)).toEqual([task.id, rows.late])
    expect(list.today.map((item) => item.id)).toEqual([rows.early, rows.today])
    const late = list.late[1]
    expect(late).toMatchObject({ title: 'Regar plantas', databaseId: db, databaseTitle: 'Afazeres', late: true, repeats: true })
    expect(late.project).toEqual({ name: 'Jardim', color: 'green' })
    expect(late.noteId).toBe(repo.get(db)?.parentId)
    expect(list.late[0]).toMatchObject({ databaseId: TASKS_DATABASE_ID, noteId: TASKS_NOTE_ID, repeats: false })
  })

  it('leaves out archived databases and rows in the trash', () => {
    const { db, rows } = chores()
    repo.delete(rows.today)
    expect(
      service()
        .today()
        .today.map((item) => item.id)
    ).toEqual([rows.early])
    repo.update(repo.get(db)?.parentId as string, { props: { archivedAt: now } })
    expect(service().today()).toEqual({ date: '2026-11-30', late: [], today: [] })
  })

  it('gives the Calendar the unticked rows of a span of days', () => {
    const { rows } = chores()
    const items = service().rows('2026-11-29', '2026-12-05')
    expect(items.map((item) => item.id)).toEqual([rows.early, rows.today, rows.tomorrow])
    expect(items.map((item) => item.late)).toEqual([false, false, false])
    expect(
      service()
        .rows('2026-11-01', '2026-11-28')
        .map((item) => [item.id, item.late])
    ).toEqual([[rows.late, true]])
    expect(() => service().rows('2026-12-05', '2026-11-29')).toThrow()
    expect(() => service().rows('2026-01-01', '2026-12-31')).toThrow()
  })

  it('moves a repeating row on when ticked, and takes it back', () => {
    const { rows } = chores()
    const briefing = service()
    const done = briefing.completeTask(rows.late)
    expect(done.next).toBe('2026-12-05')
    expect(repo.get(rows.late)?.props.values?.d).toEqual({ start: '2026-12-05' })
    expect(repo.get(rows.late)?.props.values?.f).toBeUndefined()
    briefing.undoCompleteTask(done.token)
    expect(repo.get(rows.late)?.props.values?.d).toEqual({ start: '2026-11-28' })
    // A row that does not repeat is ticked.
    briefing.completeTask(rows.today)
    expect(repo.get(rows.today)?.props.values?.f).toBe(true)
  })

  it('skips a repeating row to its next date ("Pular"), and takes it back', () => {
    const { rows } = chores()
    const briefing = service()
    const skipped = briefing.skipTask(rows.late)
    expect(skipped.next).toBe('2026-12-05')
    expect(repo.get(rows.late)?.props.values?.f).toBeUndefined()
    briefing.undoCompleteTask(skipped.token)
    expect(repo.get(rows.late)?.props.values?.d).toEqual({ start: '2026-11-28' })
    expect(() => briefing.skipTask(rows.today)).toThrow(/não se repete/)
  })
})
