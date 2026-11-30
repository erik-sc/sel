// What "Novo item" reads from a line, by what the database can keep.
import { describe, expect, it } from 'vitest'
import { readQuickAdd } from './QuickAddRow'

const now = new Date(2026, 10, 30, 10)

describe('"Novo item"', () => {
  it('reads dates, a project and a repetition in a database that has a project', () => {
    const parsed = readQuickAdd('revisar PR amanhã #Estudos toda semana', {
      projects: ['Estudos'],
      labels: [],
      hasProject: true,
      isTasks: false,
      now
    })
    expect(parsed.title).toBe('revisar PR')
    expect(parsed.due).toBe('2026-12-01')
    expect(parsed.project).toBe('Estudos')
    expect(parsed.recurrence?.rule).toMatch(/FREQ=WEEKLY/)
  })

  it('leaves as text what the database has no place for', () => {
    const parsed = readQuickAdd('ligar #Casa p1 @rua hoje', { projects: [], labels: [], hasProject: false, isTasks: false, now })
    expect(parsed.title).toBe('ligar #Casa p1 @rua')
    expect(parsed.project).toBeNull()
    expect(parsed.priority).toBeNull()
    expect(parsed.labels).toEqual([])
    expect(parsed.due).toBe('2026-11-30')
  })

  it('reads everything the Tasks database keeps', () => {
    const parsed = readQuickAdd('ligar p1 @rua todo dia', { projects: [], labels: ['rua'], hasProject: true, isTasks: true, now })
    expect(parsed.title).toBe('ligar')
    expect(parsed.priority).toBe(1)
    expect(parsed.labels).toEqual(['rua'])
    expect(parsed.recurrence?.rule).toMatch(/FREQ=DAILY/)
  })
})
