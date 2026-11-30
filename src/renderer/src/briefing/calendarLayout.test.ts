// The Calendar's layout: the days of a view (Sunday first), its title, overlaps sharing the column.
import { describe, expect, it } from 'vitest'
import { capItems, hourText, layoutDay, shiftAnchor, viewDays, viewTitle } from './calendarLayout'

const at = (h: number, m = 0): number => new Date(2026, 10, 30, h, m).getTime()
const day = new Date(2026, 10, 30).getTime()
const next = new Date(2026, 11, 1).getTime()

describe('the days of a view', () => {
  it('starts weeks on Sunday and months on the Sunday before the 1st, six weeks long', () => {
    expect(viewDays('day', '2026-11-30')).toEqual(['2026-11-30'])
    expect(viewDays('week', '2026-11-30')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05'
    ])
    const month = viewDays('month', '2026-11-30')
    expect(month).toHaveLength(42)
    expect(month[0]).toBe('2026-11-01')
    expect(viewDays('month', '2026-12-15')[0]).toBe('2026-11-29')
  })

  it('moves by a day, a week or a month', () => {
    expect(shiftAnchor('day', '2026-11-30', 1)).toBe('2026-12-01')
    expect(shiftAnchor('week', '2026-11-30', -1)).toBe('2026-11-23')
    expect(shiftAnchor('month', '2026-12-15', 1)).toBe('2027-01-01')
    expect(shiftAnchor('month', '2026-01-31', -1)).toBe('2025-12-01')
  })

  it('names the view in pt-BR', () => {
    expect(viewTitle('month', '2026-11-30')).toBe('Novembro de 2026')
    expect(viewTitle('week', '2026-11-30')).toBe('Novembro de 2026')
    expect(viewTitle('day', '2026-11-30')).toBe('Segunda-feira, 30 de novembro')
  })
})

describe('timed items of a day', () => {
  it('places them in hours and lets overlapping ones share the column', () => {
    const placed = layoutDay(
      [
        { id: 'daily', start: at(9, 30), end: at(9, 45) },
        { id: 'alinhamento', start: at(11), end: at(11, 30) },
        { id: 'revisao', start: at(11, 15), end: at(12, 15) },
        { id: 'almoco', start: at(12), end: at(13) },
        { id: 'tarde', start: at(15), end: at(16) }
      ],
      day,
      next
    )
    const by = Object.fromEntries(placed.map((p) => [p.item.id, [p.top, p.bottom, p.lane, p.lanes]]))
    expect(by['daily']).toEqual([9.5, 9.75, 0, 1])
    expect(by['alinhamento']).toEqual([11, 11.5, 0, 2])
    expect(by['revisao']).toEqual([11.25, 12.25, 1, 2])
    // Starts after "alinhamento" ended: takes its lane, in the same group.
    expect(by['almoco']).toEqual([12, 13, 0, 2])
    expect(by['tarde']).toEqual([15, 16, 0, 1])
  })

  it('clips items to the day and gives an instant a quarter of an hour', () => {
    const placed = layoutDay(
      [
        { id: 'night', start: at(22), end: new Date(2026, 11, 1, 2).getTime() },
        { id: 'instant', start: at(8), end: at(8) },
        { id: 'yesterday', start: at(1) - 86_400_000, end: at(2) - 86_400_000 }
      ],
      day,
      next
    )
    expect(placed.map((p) => [p.item.id, p.top, p.bottom])).toEqual([
      ['instant', 8, 8.25],
      ['night', 22, 24]
    ])
  })

  it('caps a day at three items and writes hours', () => {
    expect(capItems([1, 2, 3, 4, 5])).toEqual({ shown: [1, 2, 3], more: 2 })
    expect(capItems([1, 2])).toEqual({ shown: [1, 2], more: 0 })
    expect(hourText(9.5)).toBe('9:30')
    expect(hourText(16.999)).toBe('17:00')
  })
})
