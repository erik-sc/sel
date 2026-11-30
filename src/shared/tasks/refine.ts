import { plainText } from '../richtext'
import type { SettingsSpec } from '../settings'
import type { Block } from '../types'
import { TASK_PRIORITIES, TASK_PROPS } from './index'

/**
 * Refining (docs/plans/tasks-refine.md, 9c): a task is captured with whatever the moment gave
 * (often just a name, in the Inbox) and pointed later. It is **refined** once it has a date, a
 * priority and a project; none of them is needed for it to exist. What it still lacks shows on its
 * row as an empty chip, the "A refinar" list holds the open ones that lack something, and the
 * sidebar's Tasks item carries a quiet mark while there is something to refine (the setting below).
 *
 * A subtask is refined with its parent: it is left out of the list and the counts.
 *
 * Pure: no Electron, React or store. The renderer hands in its tasks as the lists read them; the
 * main process hands in the rows of the Tasks database as stored.
 */

/** A task in the Inbox this many local days (or more) is counted as waiting. */
export const INBOX_WAIT_DAYS = 2

/** What a task needs to be refined, in the order its chips are drawn. */
export const REFINE_FIELDS = ['date', 'priority', 'project'] as const
export type RefineField = (typeof REFINE_FIELDS)[number]

/** A task as the rule reads it. A field is there when it is not null, undefined or empty. */
export interface Refinable {
  done: boolean
  due: unknown
  priority: unknown
  project: unknown
  /** The task this one is a subtask of. */
  parent?: string | null
}

const present = (value: unknown): boolean => value !== null && value !== undefined && value !== ''

/** The fields the task still lacks, in the order of `REFINE_FIELDS`. */
export function missingFields(task: Refinable): RefineField[] {
  const out: RefineField[] = []
  if (!present(task.due)) out.push('date')
  if (!present(task.priority)) out.push('priority')
  if (!present(task.project)) out.push('project')
  return out
}

/** Has a date, a priority and a project. */
export function isRefined(task: Refinable): boolean {
  return missingFields(task).length === 0
}

/** Open, not a subtask, and lacking something: what the "A refinar" list holds. */
export function needsRefining(task: Refinable): boolean {
  return !task.done && !task.parent && !isRefined(task)
}

/** Oldest first; two made in the same moment keep the database's order. */
export function byAge(a: { createdAt: number; order: number }, b: { createdAt: number; order: number }): number {
  return a.createdAt - b.createdAt || a.order - b.order
}

/** The tasks to refine, oldest first. */
export function refineList<T extends Refinable & { createdAt: number; order: number }>(tasks: readonly T[]): T[] {
  return tasks.filter(needsRefining).sort(byAge)
}

/** Whole local days from the day of `from` to the day of `now`. */
export function daysBetween(from: number, now: number): number {
  const a = new Date(from)
  const b = new Date(now)
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000
  )
}

// ---- rows as stored (the main process) ------------------------------------------------

const DAY_RE = /^\d{4}-\d{2}-\d{2}/
const PRIORITY_IDS: ReadonlySet<string> = new Set(TASK_PRIORITIES.map((option) => option.id))

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

/** The option ids of the database's project property: a project whose option is gone is no project. */
function projectIds(database: Block): Set<string> {
  const project = record(record(database.props.schema)[TASK_PROPS.project])
  const options = Array.isArray(project['options']) ? project['options'] : []
  return new Set(options.map((option) => record(option)['id']).filter((id): id is string => typeof id === 'string'))
}

/** A stored row as the rule reads it. Values are user data and are not trusted. */
export function refinableRow(row: Block, projects: ReadonlySet<string>): Refinable {
  const values = record(row.props.values)
  const get = (id: string): unknown => (Object.hasOwn(values, id) ? values[id] : undefined)
  const due = record(get(TASK_PROPS.due))['start']
  const priority = get(TASK_PROPS.priority)
  const project = get(TASK_PROPS.project)
  const parent = get(TASK_PROPS.parent)
  return {
    done: get(TASK_PROPS.done) === true,
    due: typeof due === 'string' && DAY_RE.test(due) ? due : null,
    priority: typeof priority === 'string' && PRIORITY_IDS.has(priority) ? priority : null,
    project: typeof project === 'string' && projects.has(project) ? project : null,
    parent: Array.isArray(parent) && typeof parent[0] === 'string' && parent[0] !== row.id ? parent[0] : null
  }
}

export interface RefineSummary {
  /** Open tasks to refine. */
  count: number
  /** Of those, the ones in the Inbox (no project) for `INBOX_WAIT_DAYS` days or more. */
  waiting: number
  /** The one of them that has waited longest. */
  oldest: { id: string; title: string; days: number } | null
  /** Of the waiting ones, those still without a date, oldest first (at most `UNDATED_CAP`): the ones worth dating first. */
  undated: { id: string; title: string }[]
}

/** How many undated tasks `refineSummary` names. */
export const UNDATED_CAP = 20

export const NOTHING_TO_REFINE: RefineSummary = { count: 0, waiting: 0, oldest: null, undated: [] }

/** What there is to refine among the rows of the Tasks database, at `now`. */
export function refineSummary(database: Block, rows: readonly Block[], now: number): RefineSummary {
  const projects = projectIds(database)
  let count = 0
  let waiting = 0
  let oldest: { row: Block; days: number } | null = null
  const undated: { row: Block }[] = []
  for (const row of rows) {
    if (row.type !== 'page' || row.trashedAt !== null || row.parentId !== database.id) continue
    const task = refinableRow(row, projects)
    if (!needsRefining(task)) continue
    count++
    if (task.project !== null) continue
    const days = daysBetween(row.createdAt, now)
    if (days < INBOX_WAIT_DAYS) continue
    waiting++
    if (!oldest || row.createdAt < oldest.row.createdAt) oldest = { row, days }
    if (task.due === null) undated.push({ row })
  }
  undated.sort((a, b) => a.row.createdAt - b.row.createdAt || (a.row.id < b.row.id ? -1 : 1))
  return {
    count,
    waiting,
    oldest: oldest ? { id: oldest.row.id, title: plainText(oldest.row.props.title ?? []).trim(), days: oldest.days } : null,
    undated: undated.slice(0, UNDATED_CAP).map(({ row }) => ({ id: row.id, title: plainText(row.props.title ?? []).trim() }))
  }
}

// ---- settings: the mark ------------------------------------------------------------------

export interface RefineSettings {
  /** A quiet mark on the sidebar's Tasks item while there is something to refine. */
  mark: boolean
}

export const REFINE_DEFAULTS: RefineSettings = { mark: true }

export const REFINE_SETTING: Record<keyof RefineSettings, string> = { mark: 'tasks.refineMark' }

/** Not synced: the mark belongs to the device it shows on. */
export const REFINE_KEYS = Object.values(REFINE_SETTING)

/** The value a refine setting accepts from a renderer, or undefined when it does not. */
export function cleanRefineSetting(key: string, value: unknown): unknown {
  return key === REFINE_SETTING.mark && typeof value === 'boolean' ? value : undefined
}

/** The settings as stored, each one its default when nothing valid is stored. */
export function readRefineSettings(get: (key: string) => unknown): RefineSettings {
  let stored: unknown
  try {
    stored = get(REFINE_SETTING.mark)
  } catch {
    stored = undefined
  }
  const mark = cleanRefineSetting(REFINE_SETTING.mark, stored)
  return { mark: typeof mark === 'boolean' ? mark : REFINE_DEFAULTS.mark }
}

export const REFINE_SETTINGS: SettingsSpec = { keys: REFINE_KEYS, clean: cleanRefineSetting }
