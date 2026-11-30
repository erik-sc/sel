import type { BriefingEvent } from '../../shared/briefing'
import type { GoogleCalendar } from '../../shared/google'
import type { Fetch } from './oauth'

/**
 * The two reads of the Google Calendar API sel makes (calendarList, events.list) and what their
 * answers become: plain calendars and events, the same shape the iCal calendars give. Free of
 * Electron; `fetch` is handed in.
 */

export const API = 'https://www.googleapis.com/calendar/v3'

/** What Google answered with a status that is not 2xx (401: the access token is no good). */
export class GoogleHttpError extends Error {
  constructor(readonly status: number) {
    super(`Google Calendar answered ${status}`)
    this.name = 'GoogleHttpError'
  }
}

/** Google could not be reached at all. */
export class OfflineError extends Error {
  constructor() {
    super('offline')
    this.name = 'OfflineError'
  }
}

export async function googleGet(fetch: Fetch, url: string, accessToken: string): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(20_000) })
  } catch {
    throw new OfflineError()
  }
  if (!response.ok) throw new GoogleHttpError(response.status)
  return (await response.json()) as Record<string, unknown>
}

/** A GET with the access token the caller has (it refreshes and retries on a 401). */
export type Get = (url: string) => Promise<Record<string, unknown>>

const MAX_PAGES = 20

async function allPages(get: Get, base: string, params: URLSearchParams): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = []
  let token: string | undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    if (token) params.set('pageToken', token)
    const data = await get(`${base}?${params.toString()}`)
    if (Array.isArray(data['items']))
      for (const item of data['items']) if (item && typeof item === 'object') items.push(item as Record<string, unknown>)
    token = typeof data['nextPageToken'] === 'string' ? data['nextPageToken'] : undefined
    if (!token) break
  }
  return items
}

export function listCalendars(get: Get): Promise<Record<string, unknown>[]> {
  return allPages(get, `${API}/users/me/calendarList`, new URLSearchParams({ maxResults: '250' }))
}

/** Every occurrence (recurring events expanded) that overlaps `timeMin`–`timeMax` (epoch ms). */
export function listEvents(get: Get, calendarId: string, timeMin: number, timeMax: number): Promise<Record<string, unknown>[]> {
  return allPages(
    get,
    `${API}/calendars/${encodeURIComponent(calendarId)}/events`,
    new URLSearchParams({
      timeMin: new Date(timeMin).toISOString(),
      timeMax: new Date(timeMax).toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      showDeleted: 'false',
      maxResults: '2500'
    })
  )
}

const str = (value: unknown, max = 1000): string | undefined =>
  typeof value === 'string' && value.trim()
    ? value
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : undefined

/** Google's colour, mixed a quarter of the way to white: the pastel the rest of sel uses. */
export function softenColor(hex: unknown, amount = 0.25): string {
  const match = typeof hex === 'string' ? /^#?([0-9a-f]{6})$/i.exec(hex.trim()) : null
  const rgb = match ? match[1] : '8ab7ea'
  const channels = [0, 2, 4].map((at) => Number.parseInt(rgb.slice(at, at + 2), 16))
  return `#${channels
    .map((c) => Math.round(c + (255 - c) * amount))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`
}

/** A calendar of the list, or null for one without an id. */
export function mapCalendar(raw: Record<string, unknown>, hidden: ReadonlySet<string>): GoogleCalendar | null {
  const id = str(raw['id'], 300)
  if (!id) return null
  return {
    id,
    name: str(raw['summaryOverride'], 120) ?? str(raw['summary'], 120) ?? id,
    color: softenColor(raw['backgroundColor']),
    primary: raw['primary'] === true,
    shown: !hidden.has(id)
  }
}

/** Local midnight of `YYYY-MM-DD`, or null. */
export function localMidnight(day: unknown): number | null {
  const match = typeof day === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null
  if (!match) return null
  const ms = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime()
  return Number.isFinite(ms) ? ms : null
}

function moment(value: unknown): { ms: number; allDay: boolean } | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw['dateTime'] === 'string') {
    const ms = Date.parse(raw['dateTime'])
    return Number.isFinite(ms) ? { ms, allDay: false } : null
  }
  const day = localMidnight(raw['date'])
  return day === null ? null : { ms: day, allDay: true }
}

/** Plain text of a description Google may send as HTML. */
function plain(html: unknown): string | undefined {
  if (typeof html !== 'string') return undefined
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
  return str(text, 2000)
}

function meetingUrl(raw: Record<string, unknown>): string | undefined {
  const https = (value: unknown): string | undefined =>
    typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value) ? value.slice(0, 500) : undefined
  const hangout = https(raw['hangoutLink'])
  if (hangout) return hangout
  const conference = raw['conferenceData'] as { entryPoints?: unknown } | undefined
  const points = Array.isArray(conference?.entryPoints) ? (conference.entryPoints as Record<string, unknown>[]) : []
  return https(points.find((point) => point?.['entryPointType'] === 'video')?.['uri'])
}

/**
 * An event of the API as sel shows it, or null for one that is cancelled or has no time. All-day
 * events start and end at local midnight (`end` is the day after the last), as from iCal.
 */
export function mapEvent(raw: Record<string, unknown>, calendarId: string): BriefingEvent | null {
  if (raw['status'] === 'cancelled') return null
  const id = str(raw['id'], 300)
  const start = moment(raw['start'])
  const end = moment(raw['end'])
  if (!id || !start) return null
  const allDay = start.allDay
  let endMs = end && end.ms > start.ms ? end.ms : start.ms + (allDay ? 86_400_000 : 0)
  if (allDay && end && !end.allDay) endMs = start.ms + 86_400_000
  const event: BriefingEvent = {
    id: `${calendarId}|${id}`,
    calendarId,
    title: str(raw['summary'], 500) ?? '',
    start: start.ms,
    end: endMs,
    allDay,
    recurring: typeof raw['recurringEventId'] === 'string'
  }
  const location = str(raw['location'], 500)
  if (location) event.location = location
  const description = plain(raw['description'])
  if (description) event.description = description
  const uid = str(raw['iCalUID'], 300)
  if (uid) event.uid = uid
  if (raw['transparency'] === 'transparent') event.transparent = true
  if (Array.isArray(raw['attendees'])) {
    const others = (raw['attendees'] as Record<string, unknown>[]).filter((person) => person && person['self'] !== true)
    if (others.length) {
      event.attendees = others.length
      const people = others
        .filter((person) => person['responseStatus'] !== 'declined')
        .map((person) => str(person['displayName'], 120) ?? str(person['email'], 120))
        .filter((name): name is string => !!name)
        .slice(0, 50)
      if (people.length) event.people = people
    }
  }
  const url = meetingUrl(raw)
  if (url) event.meetingUrl = url
  return event
}
