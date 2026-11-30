import { randomUUID } from 'node:crypto'
import {
  BRIEFING_LIMITS,
  cleanBriefingSetting,
  isCalendarColor,
  localDay,
  type Briefing,
  type BriefingAgenda,
  type BriefingCalendar,
  type BriefingDatabase,
  type CalendarTestResult,
  type TodayItem,
  type TodayList
} from '../../shared/briefing'
import { agendaFields, dateStartOf } from '../../shared/database/agenda'
import { readRecurrence } from '../../shared/tasks/recur'
import { CALENDAR_ERROR_TEXT } from '../../shared/briefing'
import { plainText } from '../../shared/richtext'
import { systemKindOf } from '../../shared/system'
import { completeTaskValues, skipTaskValues } from '../../shared/tasks/recur'
import type { Block, BlockProps, PropertyValue } from '../../shared/types'
import type { Repository } from '../db/repository'
import * as arg from '../validate'
import { localMidnight, type CalendarService } from './calendars'
import { CalendarError } from './net'
import type { CalendarStore } from './secrets'
import { detectSignal, planCompletion, planUndo, selectTasks, type TaskBlock } from './tasks'

/**
 * The briefing as the app uses it: the workspace and the calendars put together.
 * Free of Electron imports; the profile directory, the key store and the windows are handed in
 * by ./index.ts.
 */

/** Where 0.x kept the id of the user's phrases database (see phrasesDatabase). */
const OLD_PHRASES_DATABASE_KEY = 'briefing.phrasesDatabaseId'

const DAY_MS = 86_400_000
const UNDO_TTL_MS = 10 * 60_000
const MAX_UNDO = 50
const TODO_DAYS = 7
/** Recently edited pages whose to-dos are looked at. */
const TODO_PAGES = 40
const GROUP_CAP = 200
/** Dated tasks one span of the calendar screen may hold. */
const AGENDA_CAP = 500

interface Undo {
  id: string
  at: number
  /** A row: the values it had. A to-do: nothing (it was unchecked). */
  previous?: Record<string, PropertyValue | undefined>
}

export interface BriefingDeps {
  repo: Repository
  store: CalendarStore
  calendars: CalendarService
  now?: () => number
}

function startOfLocalDay(ms: number): number {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** "Good morning" before noon, "Good afternoon" until six, "Good evening" after (and before five). */
export function greetingFor(now: Date, name?: string | null): string {
  const hour = now.getHours()
  const base = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'
  const first = typeof name === 'string' ? name.trim().split(/\s+/)[0] : ''
  return first ? `${base}, ${first}` : base
}

export class BriefingService {
  private readonly repo: Repository
  private readonly now: () => number
  private readonly undo = new Map<string, Undo>()

  constructor(private readonly deps: BriefingDeps) {
    this.repo = deps.repo
    this.now = deps.now ?? Date.now
  }

  // ---- settings -------------------------------------------------------------

  private setting<T>(key: string, fallback: T): T {
    try {
      const stored = this.repo.getSetting(key)
      if (stored === null || stored === undefined) return fallback
      const clean = cleanBriefingSetting(key, stored)
      return clean === undefined ? fallback : (clean as T)
    } catch {
      return fallback
    }
  }

  // ---- the briefing ---------------------------------------------------------

  /**
   * The briefing from what is stored. With `force`, or the first time a calendar is due, the
   * calendars are read first; otherwise a due calendar is read in the background and the
   * windows hear about it through `briefing:changed`.
   */
  async get(force = false): Promise<Briefing> {
    const { calendars } = this.deps
    if (force) await calendars.refresh(true)
    else if (calendars.stale()) void calendars.refresh(false)
    return this.build()
  }

  build(): Briefing {
    const nowMs = this.now()
    const now = new Date(nowMs)
    const date = localDay(now)
    const today = startOfLocalDay(nowMs)
    // Local days are 23 to 25 hours long: the next midnight is found, not added.
    const tomorrow = startOfLocalDay(today + 26 * 3_600_000)
    const dayAfter = startOfLocalDay(tomorrow + 26 * 3_600_000)

    const databases = this.repo.listDatabases()
    const phrasesDb = this.phrasesDatabase(databases)
    const events = this.deps.calendars.events(today, tomorrow)
    const next = this.deps.calendars.events(tomorrow, dayAfter).find((event) => event.start >= tomorrow)
    const briefing: Briefing = {
      date,
      greeting: greetingFor(now, this.setting<string>('briefing.name', '')),
      events: { today: events, calendars: this.deps.calendars.status() },
      tasks: this.tasks(date, nowMs, databases, phrasesDb),
      updatedAt: nowMs
    }
    if (next) briefing.events.tomorrowFirst = next
    return briefing
  }

  /**
   * The days `from` to `to` for the calendar screen: the events that overlap them and the open
   * tasks due on them. Calendars that are due are read in the background, as for the briefing;
   * one that holds nothing for days this far away is read once in full, and the windows hear
   * about it through `briefing:changed`.
   */
  async agenda(rawFrom: unknown, rawTo: unknown, force = false): Promise<BriefingAgenda> {
    const from = typeof rawFrom === 'string' ? localMidnight(rawFrom) : null
    const last = typeof rawTo === 'string' ? localMidnight(rawTo) : null
    if (from === null || last === null || last < from || last - from > BRIEFING_LIMITS.agendaDays * DAY_MS) throw new Error('Invalid days')
    // Local days are 23 to 25 hours long: the next midnight is found, not added.
    const to = startOfLocalDay(last + 26 * 3_600_000)
    const { calendars } = this.deps
    if (force) await calendars.refresh(true)
    else if (calendars.stale()) void calendars.refresh(false)
    let span = calendars.span(from, to)
    if (!span.complete) {
      if (force) {
        await calendars.cover(from, to)
        span = calendars.span(from, to)
      } else void calendars.cover(from, to)
    }
    const nowMs = this.now()
    const today = localDay(nowMs)
    const range = { from: localDay(from), to: localDay(last) }
    const databases = this.repo.listDatabases()
    const phrasesDb = this.phrasesDatabase(databases)
    const chosen = this.setting<string[] | null>('briefing.databases', null)
    const selected = selectTasks(this.taskBlocks(databases, phrasesDb, chosen), {
      today,
      databases: chosen,
      exclude: phrasesDb ? [phrasesDb.id] : [],
      range,
      cap: AGENDA_CAP
    })
    return {
      ...range,
      today,
      events: span.events,
      tasks: selected.dated ?? [],
      calendars: calendars.status(),
      complete: span.complete,
      updatedAt: nowMs
    }
  }

  /** The task databases the settings allow, each followed by its rows. */
  private taskBlocks(databases: Block[], phrasesDb: Block | null, chosen: readonly string[] | null): TaskBlock[] {
    const wanted = chosen ? new Set(chosen) : null
    // An archived database (or one inside an archived page) is put away: its tasks are not due anywhere.
    const archived = this.repo.archivedAmong(databases.map((database) => database.id))
    const blocks: TaskBlock[] = []
    for (const database of databases) {
      if (database.id === phrasesDb?.id || (wanted && !wanted.has(database.id)) || archived.has(database.id)) continue
      // Only databases that can say "done" have their rows loaded.
      if (!detectSignal(database.props)) continue
      blocks.push(database)
      for (const row of this.repo.children(database.id)) blocks.push(row)
    }
    return blocks
  }

  private tasks(date: string, nowMs: number, databases: Block[], phrasesDb: Block | null): Briefing['tasks'] {
    const chosen = this.setting<string[] | null>('briefing.databases', null)
    const includeNoDate = this.setting('briefing.includeNoDate', false)
    const includeTodos = this.setting('briefing.includeTodos', false)
    const maxItems = this.setting<number>('briefing.maxItems', BRIEFING_LIMITS.maxItems.default)
    const blocks = this.taskBlocks(databases, phrasesDb, chosen)
    const todoSince = nowMs - TODO_DAYS * DAY_MS
    if (includeTodos) {
      const seen = new Set(blocks.map((block) => block.id))
      for (const page of this.repo.listRecent(TODO_PAGES)) {
        if (page.type !== 'page' || page.updatedAt < todoSince) continue
        for (const block of this.repo.getTree(page.id)) {
          if (!seen.has(block.id)) {
            seen.add(block.id)
            blocks.push(block)
          }
        }
      }
    }
    const selected = selectTasks(blocks, {
      today: date,
      databases: chosen,
      exclude: phrasesDb ? [phrasesDb.id] : [],
      includeTodos,
      todoSince,
      cap: GROUP_CAP
    })
    const tasks: Briefing['tasks'] = { overdue: selected.overdue, today: selected.today, more: 0 }
    if (includeNoDate) tasks.noDate = selected.noDate
    const total = tasks.overdue.length + tasks.today.length + (tasks.noDate?.length ?? 0)
    tasks.more = Math.max(0, total - maxItems)
    return tasks
  }

  /** Databases the task list can draw from, most recently edited first (for the settings). */
  databases(): BriefingDatabase[] {
    const all = this.repo.listDatabases()
    const phrases = this.phrasesDatabase(all)
    const out: BriefingDatabase[] = []
    for (const database of all) {
      if (database.id === phrases?.id || out.length >= BRIEFING_LIMITS.databases) continue
      const entry: BriefingDatabase = {
        id: database.id,
        name: plainText(database.props.title).trim().slice(0, 120) || 'Sem título',
        detected: detectSignal(database.props) !== null
      }
      if (typeof database.props.icon === 'string') entry.icon = database.props.icon.slice(0, 16)
      out.push(entry)
    }
    return out
  }

  // ---- the old phrases --------------------------------------------------------

  /**
   * The database of the user's own phrases, from before 1.0.0 removed the phrase of the day. It
   * stays in the workspace as an ordinary database; its rows are not tasks.
   */
  private phrasesDatabase(databases: Block[]): Block | null {
    const id = this.repo.getSetting<unknown>(OLD_PHRASES_DATABASE_KEY)
    return (typeof id === 'string' && databases.find((database) => database.id === id)) || null
  }

  // ---- tasks ----------------------------------------------------------------

  private pruneUndo(): void {
    const now = this.now()
    for (const [token, entry] of this.undo) if (now - entry.at > UNDO_TTL_MS) this.undo.delete(token)
    while (this.undo.size >= MAX_UNDO) {
      const oldest = this.undo.keys().next()
      if (oldest.done) break
      this.undo.delete(oldest.value)
    }
  }

  /**
   * Marks a task done where it lives: a row gets its checkbox ticked and / or its status moved
   * to the done option, a to-do block is checked. An ordinary write: history and change events
   * follow as for any edit. The token takes it back for ten minutes.
   */
  completeTask(rawId: unknown): { token: string; next?: string } {
    const id = arg.id(rawId, 'task')
    const block = this.repo.get(id)
    if (!block || block.trashedAt !== null) throw new Error('That task no longer exists.')
    this.pruneUndo()
    const token = randomUUID()
    if (block.type === 'to_do') {
      if (block.props.checked === true) throw new Error('That task is already done.')
      this.repo.update(id, { props: { checked: true } })
      this.undo.set(token, { id, at: this.now() })
      return { token }
    }
    const parent = block.type === 'page' && block.parentId ? this.repo.get(block.parentId) : null
    const source = parent && parent.type === 'database' && typeof parent.props.sourceId !== 'string' ? parent : null
    const fields = block.type === 'page' && source ? agendaFields(source.props.schema) : null
    const signal = source ? detectSignal(source.props) : null
    const completion = fields ? completeTaskValues(block.props.values, new Date(this.now()), fields) : null
    // A row of a database with a checkbox and a date that repeats, or one of the Tasks database,
    // moves on (or is done) as the agenda says; any other is done as its database says "done"
    // (a status moves too), with its agenda box ticked so that it leaves Today.
    if (fields && (completion?.next || systemKindOf(source) === 'tasks' || !signal)) {
      if (!completion) throw new Error('Essa tarefa já está feita.')
      this.repo.update(id, { props: { values: completion.values } as BlockProps })
      this.undo.set(token, { id, at: this.now(), previous: completion.previous })
      return completion.next ? { token, next: completion.next } : { token }
    }
    if (!signal) throw new Error('Essa tarefa não pode ser concluída daqui.')
    const plan = planCompletion(signal, block.props)
    if (!plan) throw new Error('Essa tarefa já está feita.')
    if (fields && plan.values[fields.done] !== true) {
      if (!Object.hasOwn(plan.previous, fields.done)) plan.previous[fields.done] = block.props.values?.[fields.done]
      plan.values[fields.done] = true
    }
    this.repo.update(id, { props: { values: plan.values } as BlockProps })
    this.undo.set(token, { id, at: this.now(), previous: plan.previous })
    return { token }
  }

  /** Moves a repeating row on to its next date, unticked ("Pular"). The token undoes it. */
  skipTask(rawId: unknown): { token: string; next: string } {
    const id = arg.id(rawId, 'task')
    const block = this.repo.get(id)
    if (!block || block.trashedAt !== null || block.type !== 'page') throw new Error('Essa tarefa não existe mais.')
    const parent = block.parentId ? this.repo.get(block.parentId) : null
    const fields =
      parent && parent.type === 'database' && typeof parent.props.sourceId !== 'string' ? agendaFields(parent.props.schema) : null
    const skipped = fields ? skipTaskValues(block.props.values, new Date(this.now()), fields) : null
    if (!skipped) throw new Error('Essa tarefa não se repete.')
    this.pruneUndo()
    const token = randomUUID()
    this.repo.update(id, { props: { values: skipped.values } as BlockProps })
    this.undo.set(token, { id, at: this.now(), previous: skipped.previous })
    return { token, next: skipped.next }
  }

  /**
   * Every unticked row of every database that has a checkbox and a date (1.0.0), for which `pick`
   * says where it goes given its date (`YYYY-MM-DD…`). Linked views, archived databases and those in
   * the trash are not looked at (a source's rows are its own).
   */
  private agendaRows<K extends string>(pick: (date: string) => K | null, today: string): Map<K, TodayItem[]> {
    const out = new Map<K, TodayItem[]>()
    const databases = this.repo.listDatabases({ archived: false })
    const phrases = this.phrasesDatabase(databases)
    for (const database of databases) {
      if (database.id === phrases?.id) continue
      const fields = agendaFields(database.props.schema)
      if (!fields) continue
      let place: { noteId: string; databaseTitle: string } | null = null
      const projectOptions = fields.project ? (database.props.schema?.[fields.project]?.options ?? []) : []
      for (const row of this.repo.children(database.id)) {
        if (row.type !== 'page' || row.trashedAt !== null) continue
        const values = row.props.values
        if (!values || values[fields.done] === true) continue
        const date = dateStartOf(values[fields.date])
        const where = date && /^\d{4}-\d{2}-\d{2}/.test(date) ? pick(date) : null
        if (!date || where === null) continue
        place ??= {
          noteId: [...this.repo.ancestors(database.id)].reverse().find((block) => block.type === 'page')?.id ?? database.id,
          databaseTitle:
            plainText(database.props.title ?? [])
              .trim()
              .slice(0, 120) || 'Sem título'
        }
        const item: TodayItem = {
          id: row.id,
          title: plainText(row.props.title ?? [])
            .trim()
            .slice(0, 500),
          databaseId: database.id,
          databaseTitle: place.databaseTitle,
          noteId: place.noteId,
          date,
          late: date.slice(0, 10) < today,
          repeats: !!fields.recurrence && readRecurrence(values[fields.recurrence]) !== null
        }
        const option = fields.project ? projectOptions.find((each) => each.id === values[fields.project as string]) : undefined
        if (option) item.project = { name: option.name.slice(0, 120), color: option.color }
        const list = out.get(where)
        if (list) list.push(item)
        else out.set(where, [item])
      }
    }
    const byDate = (a: TodayItem, b: TodayItem): number => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)
    for (const list of out.values()) list.sort(byDate)
    return out
  }

  /**
   * Today (1.0.0): every unticked row of every database that has a checkbox and a date, dated
   * today or earlier; late first, then today, each in date order.
   */
  today(): TodayList {
    const date = localDay(new Date(this.now()))
    const rows = this.agendaRows((day) => {
      const d = day.slice(0, 10)
      return d < date ? 'late' : d === date ? 'today' : null
    }, date)
    return { date, late: rows.get('late') ?? [], today: rows.get('today') ?? [] }
  }

  /** The unticked dated rows of every agenda database in the days `from` to `to` (both included), for the Calendar. */
  rows(rawFrom: unknown, rawTo: unknown): TodayItem[] {
    const from = typeof rawFrom === 'string' ? localMidnight(rawFrom) : null
    const last = typeof rawTo === 'string' ? localMidnight(rawTo) : null
    if (from === null || last === null || last < from || last - from > BRIEFING_LIMITS.agendaDays * DAY_MS)
      throw new Error('Dias inválidos')
    const first = rawFrom as string
    const end = rawTo as string
    const today = localDay(new Date(this.now()))
    const rows = this.agendaRows((day) => {
      const d = day.slice(0, 10)
      return d >= first && d <= end ? 'in' : null
    }, today)
    return (rows.get('in') ?? []).slice(0, AGENDA_CAP)
  }

  undoCompleteTask(rawToken: unknown): void {
    const token = typeof rawToken === 'string' && rawToken.length <= 64 ? rawToken : ''
    this.pruneUndo()
    const entry = this.undo.get(token)
    if (!entry) throw new Error('That can no longer be undone.')
    this.undo.delete(token)
    const block = this.repo.get(entry.id)
    if (!block) throw new Error('That task no longer exists.')
    if (!entry.previous) this.repo.update(entry.id, { props: { checked: false } })
    else this.repo.update(entry.id, { props: { values: planUndo(block.props, entry.previous) } as BlockProps })
  }

  // ---- calendars ------------------------------------------------------------

  listCalendars(): BriefingCalendar[] {
    return this.deps.calendars.status()
  }

  /**
   * Connects a calendar. The address is checked, stored encrypted, and from here on it exists
   * only in this process: what goes back is the label and the host.
   */
  addCalendar(raw: unknown): BriefingCalendar {
    const input = arg.plainObject(raw, 'calendar')
    for (const key of Object.keys(input)) if (key !== 'label' && key !== 'url' && key !== 'color') throw new Error('Invalid calendar')
    if (typeof input['url'] !== 'string' || input['url'].length > BRIEFING_LIMITS.url)
      throw new Error(CALENDAR_ERROR_TEXT['blocked-address'])
    if (typeof input['label'] !== 'string' || input['label'].length > 200) throw new Error('Invalid calendar')
    if (!isCalendarColor(input['color'])) throw new Error('Invalid colour')
    try {
      const entry = this.deps.store.add({ label: input['label'], url: input['url'], color: input['color'] })
      return { ...entry, ok: true }
    } catch (err) {
      // The reason, in words; never what was typed.
      if (err instanceof CalendarError) throw new Error(CALENDAR_ERROR_TEXT[err.reason])
      throw err
    }
  }

  updateCalendar(rawId: unknown, raw: unknown): BriefingCalendar {
    const id = arg.id(rawId, 'calendar')
    const patch = arg.plainObject(raw, 'calendar')
    for (const key of Object.keys(patch)) if (key !== 'label' && key !== 'color' && key !== 'enabled') throw new Error('Invalid calendar')
    if (patch['label'] !== undefined && (typeof patch['label'] !== 'string' || patch['label'].length > 200))
      throw new Error('Invalid calendar')
    this.deps.store.update(id, patch)
    const status = this.deps.calendars.status().find((entry) => entry.id === id)
    if (!status) throw new Error('That calendar is no longer connected.')
    return status
  }

  removeCalendar(rawId: unknown): void {
    const id = arg.id(rawId, 'calendar')
    this.deps.store.remove(id)
    this.deps.calendars.forget(id)
  }

  testCalendar(rawId: unknown): Promise<CalendarTestResult> {
    return this.deps.calendars.test(arg.id(rawId, 'calendar'))
  }
}
