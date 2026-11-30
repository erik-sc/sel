// How the Today screen words dates and times. Pure: everything takes the moment and the locale
// it should speak for, so it can be tested without a clock. Dates and times go through `Intl`
// in the system locale, which also decides between a 12 and a 24 hour clock.
import { CALENDAR_ERROR_TEXT, type BriefingCalendar, type BriefingEvent } from '../../../shared/briefing'

/** Local midnight of a `YYYY-MM-DD` day; null when it is not one. */
export function dayStart(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!match) return null
  const date = new Date(0)
  date.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  date.setHours(0, 0, 0, 0)
  return Number.isFinite(date.getTime()) ? date.getTime() : null
}

export function clock(ms: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(ms)
}

/**
 * When an event happens, within the day `[from, to)` it is listed under: "Dia todo",
 * "09:00 – 09:30", just "09:00" for a moment, and "até 10:00" / "desde 22:00" for one that
 * began before the day or ends after it.
 */
export function eventTime(event: Pick<BriefingEvent, 'start' | 'end' | 'allDay'>, from: number, to: number, locale?: string): string {
  if (event.allDay) return 'Dia todo'
  const startsBefore = event.start < from
  const endsAfter = event.end > to
  if (startsBefore && endsAfter) return 'Dia todo'
  if (startsBefore) return `até ${clock(event.end, locale)}`
  if (endsAfter) return `desde ${clock(event.start, locale)}`
  if (event.end <= event.start) return clock(event.start, locale)
  return `${clock(event.start, locale)} – ${clock(event.end, locale)}`
}

/** Local midnight of the day after the one that begins at `start` (a local day is 23 to 25 hours long). */
export function nextDayStart(start: number): number {
  const date = new Date(start)
  date.setDate(date.getDate() + 1)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

export type EventMoment = 'past' | 'now' | 'next' | 'later' | 'day'

/**
 * Where each event stands at `now`: over, going on, the next one to start, or later. All-day
 * events are just "day". At most one event is "next", and only when nothing is going on.
 */
export function eventMoments(events: readonly Pick<BriefingEvent, 'start' | 'end' | 'allDay'>[], now: number): EventMoment[] {
  const moments: EventMoment[] = events.map((event) => {
    if (event.allDay) return 'day'
    if (event.end > event.start ? event.end <= now : event.start < now) return 'past'
    return event.start <= now ? 'now' : 'later'
  })
  if (!moments.includes('now')) {
    let next = -1
    events.forEach((event, index) => {
      if (moments[index] === 'later' && (next < 0 || event.start < events[next].start)) next = index
    })
    if (next >= 0) moments[next] = 'next'
  }
  return moments
}

/** "Updated 08:05", or with the day when it was not today. */
export function updatedLabel(at: number, now: number, locale?: string): string {
  const sameDay = new Date(at).toDateString() === new Date(now).toDateString()
  if (sameDay) return `Updated ${clock(at, locale)}`
  return `Updated ${new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(at)}, ${clock(at, locale)}`
}

/**
 * What to say about calendars that could not be read: one line per reason, naming the
 * calendars it applies to, and when what is on screen was last read.
 */
export function calendarNotes(
  failing: readonly Pick<BriefingCalendar, 'label' | 'error' | 'updatedAt'>[],
  now: number,
  locale?: string
): string[] {
  const groups = new Map<string, { labels: string[]; oldest: number | null }>()
  for (const calendar of failing) {
    const reason = calendar.error ?? 'failed'
    const group = groups.get(reason) ?? { labels: [], oldest: null }
    group.labels.push(calendar.label)
    if (calendar.updatedAt !== undefined)
      group.oldest = group.oldest === null ? calendar.updatedAt : Math.min(group.oldest, calendar.updatedAt)
    groups.set(reason, group)
  }
  return [...groups].map(([reason, group]) => {
    const text = CALENDAR_ERROR_TEXT[reason as keyof typeof CALENDAR_ERROR_TEXT] ?? CALENDAR_ERROR_TEXT.failed
    const last = group.oldest === null ? '' : ` Last updated ${updatedLabel(group.oldest, now, locale).replace(/^Updated /, '')}.`
    return `${group.labels.join(', ')}: ${text}${last}`
  })
}

/** Milliseconds from `now` to the next local midnight (never less than a second). */
export function untilMidnight(now: number): number {
  const date = new Date(now)
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
  return Math.max(1000, next - now)
}
