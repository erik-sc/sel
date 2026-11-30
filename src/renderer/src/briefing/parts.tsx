// What the Today screen and the calendar screen have in common: how they keep what they show
// current, and the row an event is drawn as. Styled by today.css.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import type { BriefingEvent } from '@shared/briefing'
import { setSettingsOpen, useUi } from '@/store/ui'
import { untilMidnight, type EventMoment } from './format'
import { requestTodaySettings } from './route'

/** Data older than this is fetched again when the window gets the focus back. */
const STALE_MS = 10 * 60_000
/** Changes to pages arrive in bursts while someone types: one reload after they settle. */
const CHANGE_DEBOUNCE_MS = 500

export interface Live<T> {
  data: T | null
  failed: boolean
  refreshing: boolean
  /** Reads again, the calendars included. */
  refresh: () => void
  /** Changes what is shown without reading again. */
  update: (change: (data: T) => T) => void
}

/**
 * Loads what `read` returns and keeps it current: on change events, on focus, at midnight, on
 * request, and again whenever `read` itself changes. `what` names it in the log.
 */
export function useLive<T>(read: (force: boolean) => Promise<T>, what: string): Live<T> {
  const [state, setState] = useState<{ data: T | null; failed: boolean; refreshing: boolean }>({
    data: null,
    failed: false,
    refreshing: false
  })
  const alive = useRef(true)
  const latest = useRef(0)
  const loadedAt = useRef(0)

  const load = useCallback(
    (force: boolean): void => {
      const ticket = ++latest.current
      if (force) setState((current) => ({ ...current, refreshing: true }))
      read(force).then(
        (data) => {
          if (!alive.current || ticket !== latest.current) return
          loadedAt.current = Date.now()
          setState({ data, failed: false, refreshing: false })
        },
        (error: unknown) => {
          if (!alive.current || ticket !== latest.current) return
          console.error(`${what} failed to load`, error)
          setState((current) => ({ data: current.data, failed: true, refreshing: false }))
        }
      )
    },
    [read, what]
  )

  useEffect(() => {
    alive.current = true
    load(false)
    let debounce: ReturnType<typeof setTimeout> | null = null
    const soon = (): void => {
      if (debounce) clearTimeout(debounce)
      debounce = setTimeout(() => load(false), CHANGE_DEBOUNCE_MS)
    }
    const offChanged = window.api.briefing.onChanged(() => load(false))
    const offGoogle = window.api.google.onChanged(() => load(false))
    const offBlocks = window.api.onChange(soon)
    const onFocus = (): void => {
      if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > STALE_MS) load(false)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    // A new day: a new date, a new phrase, another agenda.
    let midnight: ReturnType<typeof setTimeout>
    const arm = (): void => {
      midnight = setTimeout(() => {
        load(false)
        arm()
      }, untilMidnight(Date.now()) + 1000)
    }
    arm()
    // Settings that change what is shown are edited in a window on top of this screen.
    const offSettings = useUi.subscribe((ui, previous) => {
      if (previous.settingsOpen && !ui.settingsOpen) load(false)
    })
    return () => {
      alive.current = false
      if (debounce) clearTimeout(debounce)
      clearTimeout(midnight)
      offChanged()
      offGoogle()
      offBlocks()
      offSettings()
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [load])

  const refresh = useCallback(() => load(true), [load])
  const update = useCallback((change: (data: T) => T) => {
    setState((current) => (current.data ? { ...current, data: change(current.data) } : current))
  }, [])
  return { ...state, refresh, update }
}

/** The current time, refreshed every half minute: what is "now" and "next" follows the clock. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function Lines({ count = 3 }: { count?: number }): JSX.Element {
  return (
    <div className="today-lines" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} />
      ))}
    </div>
  )
}

export function openSettings(): void {
  requestTodaySettings()
  setSettingsOpen(true)
}

/** One event of an agenda (a row of a `today-agenda` list). `time` is how its hours read on the day it is listed under. */
export function EventRow({
  event,
  color,
  calendarName,
  moment,
  time
}: {
  event: BriefingEvent
  /** A CSS colour: a Google calendar's, or `var(--c-<name>)` for an iCal one. */
  color: string
  calendarName: string | undefined
  moment: EventMoment
  time: string
}): JSX.Element {
  return (
    <li className={`today-event is-${moment}`}>
      <span className="today-event-time">{time}</span>
      <span className="today-dot" style={{ background: color }} role="img" aria-label={calendarName ?? 'Calendário'} title={calendarName} />
      <span className="today-event-body">
        <span className="today-event-title">
          {event.title || 'Sem título'}
          {(moment === 'now' || moment === 'next') && <span className="today-event-mark">{moment === 'now' ? 'Agora' : 'A seguir'}</span>}
        </span>
        {event.location && <span className="today-event-meta">{event.location}</span>}
      </span>
    </li>
  )
}
