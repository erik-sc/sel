import { describe, expect, it } from 'vitest'
import { TASK_PROPS, tasksDatabaseProps } from '../tasks'
import { parseTask } from '../tasks/parse'
import { completeTaskValues, skipTaskValues } from '../tasks/recur'
import type { PropertySchema } from '../types'
import { AGENDA_RECURRENCE, agendaFields, quickAddValues, todayStanding } from './agenda'

const schema = (...props: PropertySchema[]): Record<string, PropertySchema> => Object.fromEntries(props.map((p) => [p.id, p]))
const title: PropertySchema = { id: 'title', name: 'Nome', type: 'title' }
const feito: PropertySchema = { id: 'f', name: 'Feito', type: 'checkbox' }
const data: PropertySchema = { id: 'd', name: 'Data', type: 'date' }

describe('agenda databases', () => {
  it('are the databases with a checkbox and a date', () => {
    expect(agendaFields(schema(title, feito, data))).toEqual({ done: 'f', date: 'd' })
    expect(agendaFields(schema(title, feito))).toBeNull()
    expect(agendaFields(schema(title, data))).toBeNull()
    expect(agendaFields(null)).toBeNull()
    expect(agendaFields({ x: 3, y: null })).toBeNull()
  })

  it('read the Tasks database by its own ids', () => {
    expect(agendaFields(tasksDatabaseProps().schema)).toEqual({
      done: TASK_PROPS.done,
      date: TASK_PROPS.due,
      recurrence: TASK_PROPS.recurrence,
      completedAt: TASK_PROPS.completedAt,
      project: TASK_PROPS.project
    })
  })

  it('find a repetition and a project when there are', () => {
    const projeto: PropertySchema = { id: 'p', name: 'Projeto', type: 'select', options: [] }
    const repeat: PropertySchema = { id: AGENDA_RECURRENCE, name: 'Repetição', type: 'text' }
    expect(agendaFields(schema(title, feito, data, projeto, repeat))).toEqual({
      done: 'f',
      date: 'd',
      recurrence: AGENDA_RECURRENCE,
      project: 'p'
    })
  })

  it('place an unticked row as late or today', () => {
    const fields = { done: 'f', date: 'd' }
    expect(todayStanding({ d: { start: '2026-11-29' } }, fields, '2026-11-30')).toBe('late')
    expect(todayStanding({ d: { start: '2026-11-30T09:00' } }, fields, '2026-11-30')).toBe('today')
    expect(todayStanding({ d: { start: '2026-12-01' } }, fields, '2026-11-30')).toBeNull()
    expect(todayStanding({ d: { start: '2026-11-29' }, f: true }, fields, '2026-11-30')).toBeNull()
    expect(todayStanding({}, fields, '2026-11-30')).toBeNull()
  })

  it('move a repeating row of any database on when ticked or skipped', () => {
    const fields = { done: 'f', date: 'd', recurrence: AGENDA_RECURRENCE }
    const parsed = parseTask('regar plantas toda semana', { now: new Date(2026, 10, 30, 10) })
    const values = { d: { start: '2026-11-30' }, ...quickAddValues(parsed, fields) }
    const done = completeTaskValues(values, new Date(2026, 10, 30, 12), fields)
    expect(done?.next).toBe('2026-12-07')
    expect(done?.values.f).toBeUndefined()
    const skipped = skipTaskValues(values, new Date(2026, 10, 30, 12), fields)
    expect(skipped?.values.d).toEqual({ start: '2026-12-07' })
    // Without a repetition it is simply done.
    expect(completeTaskValues({ d: { start: '2026-11-30' } }, new Date(2026, 10, 30), { done: 'f', date: 'd' })?.values).toEqual({
      d: { start: '2026-11-30' },
      f: true
    })
  })

  it('turn a quick-added line into values', () => {
    const parsed = parseTask('revisar PR amanhã #Estudos todo dia', { now: new Date(2026, 10, 30, 10), projects: ['Estudos'] })
    expect(parsed.title).toBe('revisar PR')
    const values = quickAddValues(parsed, { done: 'f', date: 'd', recurrence: AGENDA_RECURRENCE, project: 'p' }, 'opt-estudos')
    expect(values.d).toEqual({ start: '2026-12-01' })
    expect(values.p).toBe('opt-estudos')
    expect(typeof values[AGENDA_RECURRENCE]).toBe('string')
  })
})
