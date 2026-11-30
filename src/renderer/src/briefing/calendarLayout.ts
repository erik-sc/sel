// The Calendar's layout (1.0.0), after the POC's `renderCal`: which days a view shows (weeks start
// on Sunday), its title, how timed events of one day share the column when they overlap, and how
// many items a day shows before "+N". Pure: no React, no store, no DOM.
import { addDays, weekOf } from '@shared/database/dates'
import { dayStart } from './format'

export type CalendarView = 'day' | 'week' | 'month'

export const VIEW_LABELS: Record<CalendarView, string> = { day: 'Dia', week: 'Semana', month: 'Mês' }

/** Items a day shows (the all-day lane, a cell of the month) before the rest is "+N". */
export const DAY_ITEMS = 3

/** The hour the grid opens at. */
export const OPEN_HOUR = 7

/** The days a view shows around `anchor` (`YYYY-MM-DD`): one, a week from Sunday, or six weeks from the Sunday before the 1st. */
export function viewDays(view: CalendarView, anchor: string): string[] {
  if (view === 'day') return [anchor]
  if (view === 'week') return weekOf(anchor, 0)
  const first = `${anchor.slice(0, 8)}01`
  const start = weekOf(first, 0)[0]
  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
}

/** The anchor one step back (-1) or forward (1): a day, a week or a month. */
export function shiftAnchor(view: CalendarView, anchor: string, step: number): string {
  if (view === 'day') return addDays(anchor, step)
  if (view === 'week') return addDays(anchor, 7 * step)
  const [year, month] = anchor.split('-').map(Number)
  const index = year * 12 + (month - 1) + step
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}-01`
}

const capital = (text: string): string => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** "Novembro de 2026" for a week or a month, "Segunda-feira, 30 de novembro" for a day. */
export function viewTitle(view: CalendarView, anchor: string): string {
  const day = view === 'week' ? viewDays('week', anchor)[0] : anchor
  const date = new Date(dayStart(day) ?? Date.now())
  return capital(
    view === 'day'
      ? date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
      : date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  )
}

/** Short weekday of a day, "dom", "seg"… */
export function weekdayShort(day: string): string {
  return new Date(dayStart(day) ?? Date.now()).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
}

export const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const

export interface Timed {
  id: string
  start: number
  end: number
}

/** A timed item placed in its day: hours from midnight (`top`, `bottom`), its lane and how many lanes its group has. */
export interface Placed<T extends Timed> {
  item: T
  top: number
  bottom: number
  lane: number
  lanes: number
}

/**
 * Lays out the timed items of the day that starts at `dayMs` (local midnight; `nextMs` the next):
 * each clipped to the day, in hours; items that overlap share the column, side by side, as in
 * Apple Calendar. A group of overlapping items has as many lanes as it needs at once.
 */
export function layoutDay<T extends Timed>(items: readonly T[], dayMs: number, nextMs: number): Placed<T>[] {
  const hours = (nextMs - dayMs) / 24
  const placed = items
    .filter((item) => item.end > dayMs && item.start < nextMs)
    .map((item) => {
      const top = (Math.max(item.start, dayMs) - dayMs) / hours
      // A zero-length item still takes a quarter of an hour.
      const bottom = Math.max(top + 0.25, (Math.min(item.end, nextMs) - dayMs) / hours)
      return { item, top, bottom: Math.min(24, bottom), lane: 0, lanes: 1 }
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom || a.item.id.localeCompare(b.item.id))
  let group: typeof placed = []
  let groupEnd = -1
  const close = (): void => {
    const lanes = Math.max(1, ...group.map((p) => p.lane + 1))
    for (const p of group) p.lanes = lanes
    group = []
  }
  const laneEnds: number[] = []
  for (const p of placed) {
    if (p.top >= groupEnd) {
      close()
      laneEnds.length = 0
    }
    let lane = laneEnds.findIndex((end) => end <= p.top)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = p.bottom
    p.lane = lane
    group.push(p)
    groupEnd = Math.max(groupEnd, p.bottom)
  }
  close()
  return placed
}

/** The first `max` items and how many more there are. */
export function capItems<T>(items: readonly T[], max = DAY_ITEMS): { shown: T[]; more: number } {
  return items.length > max ? { shown: items.slice(0, max), more: items.length - max } : { shown: [...items], more: 0 }
}

/** "9:30" for 9.5 hours. */
export function hourText(hours: number): string {
  const total = Math.round(hours * 60)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
