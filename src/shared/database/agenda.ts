/**
 * Agenda databases (1.0.0): a database whose rows have a box to tick and a date. Their unticked
 * rows dated today or earlier are Today's; their list view has the quick add ("Novo item"), and a
 * row that repeats moves on to its next date when ticked instead of being done. The built-in Tasks
 * database is one of them, read through its fixed property ids.
 *
 * Pure: free of Electron, React and the store. Schemas are user data: nothing here trusts their shape.
 */
import { TASK_PROPS } from '../tasks'
import type { ParsedTask } from '../tasks/parse'
import { TASK_FIELDS, type RepeatFields } from '../tasks/recur'
import type { PropertySchema, PropertyValue } from '../types'

/** The hidden text property that holds a row's repetition in a database other than Tasks. */
export const AGENDA_RECURRENCE = 'agenda.recurrence'

/** What the quick add adds to a database that does not have a repetition yet (hidden in every view). */
export function recurrenceProperty(): PropertySchema {
  return { id: AGENDA_RECURRENCE, name: 'Repetição', type: 'text' }
}

export interface AgendaFields extends RepeatFields {
  /** The select `#projeto` sets, when the database has one. */
  project?: string
}

/** Names a select goes by to be the project of a row ("Projeto", "Project"). */
const PROJECT_NAMES = new Set(['projeto', 'projetos', 'project', 'projects'])

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .trim()
}

function propertiesOf(schema: unknown): PropertySchema[] {
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) return []
  const out: PropertySchema[] = []
  for (const [id, raw] of Object.entries(schema as Record<string, unknown>)) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) continue
    const property = raw as Partial<PropertySchema>
    if (typeof property.type !== 'string') continue
    out.push({ ...(property as PropertySchema), id })
  }
  return out
}

/**
 * The fields of an agenda database, or null when `schema` has no checkbox or no date. The Tasks
 * database's are its own ids; any other's are its first checkbox, its first date, the repetition
 * property when it has one, and a select named like "Projeto".
 */
export function agendaFields(schema: unknown): AgendaFields | null {
  const properties = propertiesOf(schema)
  const typed = (id: string, type: string): boolean => properties.some((property) => property.id === id && property.type === type)
  if (typed(TASK_PROPS.done, 'checkbox') && typed(TASK_PROPS.due, 'date')) {
    const fields: AgendaFields = { ...TASK_FIELDS }
    if (!typed(TASK_PROPS.recurrence, 'text')) delete fields.recurrence
    if (!typed(TASK_PROPS.completedAt, 'date')) delete fields.completedAt
    if (typed(TASK_PROPS.project, 'select')) fields.project = TASK_PROPS.project
    return fields
  }
  const done = properties.find((property) => property.type === 'checkbox')
  const date = properties.find((property) => property.type === 'date' && property.id !== TASK_PROPS.completedAt)
  if (!done || !date) return null
  const fields: AgendaFields = { done: done.id, date: date.id }
  if (typed(AGENDA_RECURRENCE, 'text')) fields.recurrence = AGENDA_RECURRENCE
  const project = properties.find(
    (property) => property.type === 'select' && typeof property.name === 'string' && PROJECT_NAMES.has(fold(property.name))
  )
  if (project) fields.project = project.id
  return fields
}

/** The start of a date cell (`YYYY-MM-DD` or `…THH:mm`), or null. */
export function dateStartOf(value: PropertyValue | undefined): string | null {
  if (typeof value === 'string') return value || null
  if (value && typeof value === 'object' && !Array.isArray(value) && typeof (value as { start?: unknown }).start === 'string') {
    return (value as { start: string }).start || null
  }
  return null
}

/** Where an unticked row stands for Today: 'late' before `today`, 'today' on it, null otherwise (later, no date, ticked). */
export function todayStanding(values: unknown, fields: AgendaFields, today: string): 'late' | 'today' | null {
  if (values === null || typeof values !== 'object' || Array.isArray(values)) return null
  const record = values as Record<string, PropertyValue>
  if (Object.hasOwn(record, fields.done) && record[fields.done] === true) return null
  const start = dateStartOf(Object.hasOwn(record, fields.date) ? record[fields.date] : undefined)
  if (!start || !/^\d{4}-\d{2}-\d{2}/.test(start)) return null
  const day = start.slice(0, 10)
  return day < today ? 'late' : day === today ? 'today' : null
}

/**
 * The values a quick-added line gives a new row of an agenda database: its date, its repetition
 * (when the database can hold one) and the option id of its project. `#projeto` is only read
 * when the database has a project (the caller parses with it ignored otherwise).
 */
export function quickAddValues(
  parsed: ParsedTask,
  fields: AgendaFields,
  projectOptionId: string | null = null
): Record<string, PropertyValue> {
  const values: Record<string, PropertyValue> = {}
  if (parsed.due) values[fields.date] = { start: parsed.due }
  if (parsed.recurrence && fields.recurrence) values[fields.recurrence] = JSON.stringify(parsed.recurrence)
  if (projectOptionId && fields.project) values[fields.project] = projectOptionId
  return values
}
