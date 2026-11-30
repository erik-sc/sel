// Calendário (1.0.0), like Apple Calendar: Dia, Semana and Mês with ‹ Hoje ›, weeks from Sunday,
// today in a moss circle, a coral line at the current time, an hour grid that opens at 07:00.
// It shows the events of a connected Google account (and of any iCal address kept in Ajustes) and
// sel's own dated rows (every database with a checkbox and a date, the same rule as Hoje) as
// all-day items with a circle to tick. Chips show or hide each calendar; a click on a day opens it.
// The layout is ./calendarLayout.ts; what is read comes from `briefing.rows`, `briefing.agenda`
// (iCal) and `google.events`.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, JSX } from 'react'
import { localDay, type BriefingCalendar, type BriefingEvent, type TodayItem } from '@shared/briefing'
import { CALENDAR_HIDDEN_KEY, SEL_CALENDAR_ID, hiddenCalendars, type GoogleEvents, type GoogleStatus } from '@shared/google'
import { playSound } from '@/sound/player'
import { openPage } from '@/store/tabs'
import { setNarrowView } from '@/store/ui'
import { notifyError, toast } from '@/ui/toast'
import { Popover } from '@/ui/Popover'
import {
  DAY_ITEMS,
  OPEN_HOUR,
  VIEW_LABELS,
  WEEKDAYS,
  capItems,
  hourText,
  layoutDay,
  shiftAnchor,
  viewDays,
  viewTitle,
  weekdayShort,
  type CalendarView
} from './calendarLayout'
import { dayStart, eventTime, nextDayStart } from './format'
import { openSettings, useLive, useNow } from './parts'
import './calendar.css'

/** Height of an hour in the grid, px (the POC's). */
const HOUR = 46
const VIEW_KEY = 'sel.calendar.view'
const VIEWS: CalendarView[] = ['day', 'week', 'month']
const SEL_COLOR = 'var(--accent)'

function storedView(): CalendarView {
  try {
    const stored = localStorage.getItem(VIEW_KEY)
    if (stored === 'day' || stored === 'week' || stored === 'month') return stored
  } catch {
    // No storage: the default below.
  }
  // A phone-sized window starts on the day, as the POC does.
  return typeof window !== 'undefined' && window.innerWidth <= 700 ? 'day' : 'week'
}

function storeView(view: CalendarView): void {
  try {
    localStorage.setItem(VIEW_KEY, view)
  } catch {
    // Without storage the calendar opens on the default next time.
  }
}

/** A calendar the chips list: Google's, an iCal address, or sel's own rows. */
interface Source {
  id: string
  name: string
  color: string
  shown: boolean
  kind: 'google' | 'ical' | 'sel'
}

/** An item on a day: an event, or one of sel's rows. */
type Item =
  | { kind: 'event'; key: string; title: string; color: string; event: BriefingEvent; calendar: string }
  | { kind: 'row'; key: string; title: string; color: string; row: TodayItem }

/** The soft fill of an item in its calendar's colour, as the POC draws them. */
function itemStyle(color: string): CSSProperties {
  return {
    background: `color-mix(in srgb, ${color} 22%, var(--sheet))`,
    color: `color-mix(in srgb, ${color} 50%, var(--text))`,
    borderLeftColor: color
  }
}

interface Data {
  rows: TodayItem[]
  google: GoogleEvents | null
  status: GoogleStatus | null
  ical: { events: BriefingEvent[]; calendars: BriefingCalendar[] }
  hidden: Set<string>
}

/** Everything a span of days shows, read at once. A source that fails leaves the others. */
async function readSpan(from: string, to: string, force: boolean): Promise<Data> {
  const quiet = <T,>(what: string, promise: Promise<T>): Promise<T | null> =>
    promise.catch((error: unknown) => {
      console.error(`${what} failed to load`, error)
      return null
    })
  const [rows, google, status, agenda, hidden] = await Promise.all([
    window.api.briefing.rows(from, to),
    quiet('google events', window.api.google.events(from, to, force)),
    quiet('google status', window.api.google.status()),
    quiet('ical agenda', window.api.briefing.agenda(from, to, force)),
    quiet('hidden calendars', window.api.app.getSetting<unknown>(CALENDAR_HIDDEN_KEY))
  ])
  return {
    rows,
    google,
    status,
    ical: { events: agenda?.events ?? [], calendars: agenda?.calendars ?? [] },
    hidden: hiddenCalendars(hidden)
  }
}

function open(id: string): void {
  openPage(id)
  setNarrowView('note')
}

export function CalendarScreen(): JSX.Element {
  const now = useNow()
  const today = localDay(now)
  const [view, setView] = useState<CalendarView>(storedView)
  const [anchor, setAnchor] = useState(today)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [details, setDetails] = useState<{ item: Item; anchor: HTMLElement } | null>(null)
  const days = useMemo(() => viewDays(view, anchor), [view, anchor])
  const from = days[0]
  const to = days[days.length - 1]
  const read = useCallback((force: boolean) => readSpan(from, to, force), [from, to])
  const { data, update } = useLive(read, 'the calendar')

  const choose = (next: CalendarView): void => {
    setView(next)
    storeView(next)
  }
  const openDay = (day: string): void => {
    setAnchor(day)
    setView('day')
  }

  const sources = useMemo((): Source[] => {
    const hidden = data?.hidden ?? new Set<string>()
    const list: Source[] = []
    for (const calendar of data?.status?.state === 'connected' ? data.status.calendars : [])
      list.push({ id: calendar.id, name: calendar.name, color: calendar.color, shown: calendar.shown, kind: 'google' })
    for (const calendar of data?.ical.calendars ?? [])
      list.push({ id: calendar.id, name: calendar.label, color: `var(--c-${calendar.color})`, shown: calendar.enabled, kind: 'ical' })
    list.push({ id: SEL_CALENDAR_ID, name: 'Tarefas do Sel', color: SEL_COLOR, shown: !hidden.has(SEL_CALENDAR_ID), kind: 'sel' })
    return list
  }, [data])

  const toggle = (source: Source): void => {
    const shown = !source.shown
    if (source.kind === 'ical') {
      window.api.briefing.calendars
        .update(source.id, { enabled: shown })
        .catch((error: unknown) => notifyError('Não foi possível mudar o calendário.', error))
      return
    }
    const hidden = new Set(data?.hidden ?? [])
    if (shown) hidden.delete(source.id)
    else hidden.add(source.id)
    // Shown at once; main says when the events of a calendar shown again are read.
    update((current) => ({
      ...current,
      hidden,
      status: current.status && {
        ...current.status,
        calendars: current.status.calendars.map((c) => (c.id === source.id ? { ...c, shown } : c))
      }
    }))
    window.api.app
      .setSetting(CALENDAR_HIDDEN_KEY, [...hidden])
      .catch((error: unknown) => notifyError('Não foi possível mudar o calendário.', error))
  }

  /** The items of each day of the view: all-day ones (events, then sel's rows) and timed events. */
  const byDay = useMemo(() => {
    const map = new Map<string, { allDay: Item[]; timed: (Item & { kind: 'event' })[] }>()
    for (const day of days) map.set(day, { allDay: [], timed: [] })
    if (!data) return map
    const colors = new Map(sources.map((s) => [s.id, s]))
    const events: { event: BriefingEvent; calendar: string }[] = [
      ...(data.google?.events ?? []).map((event) => ({ event, calendar: event.calendarId })),
      ...data.ical.events.map((event) => ({ event, calendar: event.calendarId }))
    ]
    for (const { event, calendar } of events) {
      const source = colors.get(calendar)
      if (source && !source.shown) continue
      const color = source?.color ?? 'var(--c-gray)'
      for (const day of days) {
        const start = dayStart(day)
        if (start === null) continue
        const end = nextDayStart(start)
        if (!(event.end > start && event.start < end) && !(event.start === event.end && event.start === start)) continue
        const item = { kind: 'event' as const, key: `${event.id}@${day}`, title: event.title || 'Sem título', color, event, calendar }
        const slot = map.get(day)
        if (!slot) continue
        if (event.allDay) slot.allDay.push(item)
        else slot.timed.push(item)
      }
    }
    if (!data.hidden.has(SEL_CALENDAR_ID)) {
      for (const row of data.rows) {
        if (ticked.has(row.id)) continue
        const slot = map.get(row.date.slice(0, 10))
        const time = /T(\d{2}:\d{2})/.exec(row.date)?.[1]
        slot?.allDay.push({
          kind: 'row',
          key: row.id,
          title: `${time ? `${time} ` : ''}${row.title || 'Sem título'}`,
          color: SEL_COLOR,
          row
        })
      }
    }
    return map
  }, [data, days, sources, ticked])

  const tick = async (row: TodayItem): Promise<void> => {
    playSound('done')
    setTicked((current) => new Set(current).add(row.id))
    const back = (): void =>
      setTicked((current) => {
        const next = new Set(current)
        next.delete(row.id)
        return next
      })
    try {
      const { token, next } = await window.api.briefing.completeTask(row.id)
      const title = row.title || 'Sem título'
      toast(next ? `${title}: próxima vez ${next.split('-').reverse().slice(0, 2).join('/')}` : `${title} concluída`, {
        action: {
          label: 'Desfazer',
          run: () =>
            void window.api.briefing
              .undoCompleteTask(token)
              .then(back, (error: unknown) => notifyError('Não foi possível desfazer.', error))
        }
      })
    } catch (error) {
      back()
      notifyError('Não foi possível concluir.', error)
    }
  }

  // Rows the main side has dropped (ticked, moved on) need no local mark any more.
  useEffect(() => {
    if (!data) return
    setTicked((current) => {
      if (!current.size) return current
      const present = new Set(data.rows.map((row) => row.id))
      const kept = [...current].filter((id) => present.has(id))
      return kept.length === current.size ? current : new Set(kept)
    })
  }, [data])

  const status = data?.status ?? null
  const showItem = (item: Item, target: HTMLElement): void => {
    if (item.kind === 'row') open(item.row.id)
    else setDetails({ item, anchor: target })
  }

  return (
    <article className="cal" aria-label="Calendário">
      <header className="cal-bar">
        <h1 className="cal-title">{viewTitle(view, anchor)}</h1>
        <div className="cal-nav">
          <button type="button" aria-label="Anterior" onClick={() => setAnchor((a) => shiftAnchor(view, a, -1))}>
            ‹
          </button>
          <button type="button" onClick={() => setAnchor(today)}>
            Hoje
          </button>
          <button type="button" aria-label="Próximo" onClick={() => setAnchor((a) => shiftAnchor(view, a, 1))}>
            ›
          </button>
        </div>
        <div className="cal-seg" role="radiogroup" aria-label="Visualização">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={view === v}
              className={view === v ? 'is-on' : undefined}
              onClick={() => choose(v)}
            >
              {VIEW_LABELS[v]}
            </button>
          ))}
        </div>
      </header>

      <div className="cal-chips" role="group" aria-label="Calendários">
        {sources.map((source) => (
          <button
            key={`${source.kind}:${source.id}`}
            type="button"
            className={source.shown ? 'cal-chip is-on' : 'cal-chip'}
            aria-pressed={source.shown}
            onClick={() => toggle(source)}
          >
            <i style={{ background: source.color }} aria-hidden="true" />
            {source.name}
          </button>
        ))}
        <GooglePill status={status} />
      </div>
      {(data?.google?.offline || status?.offline) && <p className="cal-note">Sem conexão com o Google: mostrando o que foi lido antes.</p>}

      {view === 'month' ? (
        <MonthGrid days={days} anchor={anchor} today={today} byDay={byDay} onDay={openDay} />
      ) : (
        <WeekGrid
          days={days}
          today={today}
          now={now}
          byDay={byDay}
          onDay={openDay}
          onTick={(row) => void tick(row)}
          onItem={showItem}
          view={view}
        />
      )}

      {details && details.item.kind === 'event' && (
        <Popover open anchor={details.anchor} onClose={() => setDetails(null)} label={details.item.title} className="cal-pop">
          <EventDetails
            item={details.item}
            name={sources.find((s) => s.id === (details.item.kind === 'event' ? details.item.calendar : ''))?.name}
          />
        </Popover>
      )}
    </article>
  )
}

/** The account's place among the chips: connect, connected, or to connect again. */
function GooglePill({ status }: { status: GoogleStatus | null }): JSX.Element | null {
  const [busy, setBusy] = useState(false)
  if (!status) return null
  const connect = (): void => {
    setBusy(true)
    toast('Abrindo o login do Google no navegador…')
    window.api.google
      .connect()
      .then(
        (next) => toast(next.email ? `Conectado como ${next.email}` : 'Google conectado'),
        (error: unknown) =>
          notifyError(
            error instanceof Error
              ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
              : 'Não foi possível conectar com o Google.',
            error
          )
      )
      .finally(() => setBusy(false))
  }
  if (status.state === 'connected')
    return (
      <button type="button" className="cal-pill" onClick={openSettings} title="Ajustes do calendário">
        Google · {status.email ?? 'conectado'}
      </button>
    )
  if (status.state === 'unconfigured')
    return (
      <button type="button" className="cal-pill" onClick={openSettings}>
        Conectar com o Google
      </button>
    )
  return (
    <button type="button" className="cal-pill" disabled={busy} onClick={connect}>
      {status.state === 'expired' ? 'Conectar de novo ao Google' : 'Conectar com o Google'}
    </button>
  )
}

function EventDetails({ item, name }: { item: Item & { kind: 'event' }; name: string | undefined }): JSX.Element {
  const { event } = item
  const start = new Date(event.start)
  const from = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()
  const when = new Date(event.start).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="cal-details">
      <h2>{item.title}</h2>
      <p>
        {when} · {eventTime(event, from, nextDayStart(from), 'pt-BR').toLocaleLowerCase('pt-BR')}
      </p>
      {name && (
        <p className="cal-details-cal">
          <i style={{ background: item.color }} aria-hidden="true" /> {name}
        </p>
      )}
      {event.location && <p>{event.location}</p>}
      {event.meetingUrl && (
        <button type="button" className="cal-details-link" onClick={() => void window.api.app.openExternal(event.meetingUrl as string)}>
          Entrar na chamada
        </button>
      )}
      {event.description && <p className="cal-details-text">{event.description}</p>}
    </div>
  )
}

interface DaySlots {
  allDay: Item[]
  timed: (Item & { kind: 'event' })[]
}

function MonthGrid({
  days,
  anchor,
  today,
  byDay,
  onDay
}: {
  days: string[]
  anchor: string
  today: string
  byDay: Map<string, DaySlots>
  onDay: (day: string) => void
}): JSX.Element {
  const month = anchor.slice(0, 7)
  return (
    <div className="cal-month">
      <div className="cal-month-head" aria-hidden="true">
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className="cal-month-grid">
        {days.map((day) => {
          const slot = byDay.get(day)
          const timed = [...(slot?.timed ?? [])].sort((a, b) => a.event.start - b.event.start)
          const { shown, more } = capItems([...(slot?.allDay ?? []), ...timed], DAY_ITEMS)
          const label = new Date(dayStart(day) ?? 0).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
          return (
            <button
              key={day}
              type="button"
              className={day.slice(0, 7) === month ? 'cal-mc' : 'cal-mc is-out'}
              aria-label={`${label}, ${shown.length + more} ${shown.length + more === 1 ? 'item' : 'itens'}`}
              onClick={() => onDay(day)}
            >
              <span className={day === today ? 'cal-dn is-today' : 'cal-dn'}>{Number(day.slice(8))}</span>
              {shown.map((item) =>
                item.kind === 'event' && !item.event.allDay ? (
                  <span key={item.key} className="cal-me">
                    <i style={{ background: item.color }} aria-hidden="true" />
                    <em>{item.title}</em>
                  </span>
                ) : (
                  <span key={item.key} className="cal-me">
                    <em className="is-fill" style={itemStyle(item.color)}>
                      {item.title}
                    </em>
                  </span>
                )
              )}
              {more > 0 && <span className="cal-more">+{more}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function WeekGrid({
  days,
  today,
  now,
  byDay,
  view,
  onDay,
  onTick,
  onItem
}: {
  days: string[]
  today: string
  now: number
  byDay: Map<string, DaySlots>
  view: CalendarView
  onDay: (day: string) => void
  onTick: (row: TodayItem) => void
  onItem: (item: Item, target: HTMLElement) => void
}): JSX.Element {
  const scroller = useRef<HTMLDivElement>(null)
  // The grid opens at seven: the night is a scroll away.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = OPEN_HOUR * HOUR - 8
  }, [view, days[0]])
  const columns = { gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }
  const nowDate = new Date(now)
  const nowHours = nowDate.getHours() + nowDate.getMinutes() / 60
  return (
    <div className="cal-week">
      <div className="cal-wh" style={columns}>
        <span />
        {days.map((day) => (
          <button
            key={day}
            type="button"
            className="cal-whd"
            onClick={() => onDay(day)}
            aria-label={`Abrir ${day.split('-').reverse().join('/')}`}
          >
            <small>{weekdayShort(day)}</small>
            <span className={day === today ? 'cal-dn is-today' : 'cal-dn'}>{Number(day.slice(8))}</span>
          </button>
        ))}
      </div>
      <div className="cal-wad" style={columns}>
        <span className="cal-lab">dia todo</span>
        {days.map((day) => {
          // A day on its own has the room: the cap (and "+N mais", which opens the day) is for the week.
          const { shown, more } = capItems(byDay.get(day)?.allDay ?? [], view === 'day' ? Number.POSITIVE_INFINITY : DAY_ITEMS)
          return (
            <div key={day}>
              {shown.map((item) => (
                <span key={item.key} className="cal-ade" style={itemStyle(item.color)}>
                  {item.kind === 'row' && (
                    <button
                      type="button"
                      className="cal-mini"
                      role="checkbox"
                      aria-checked={false}
                      aria-label={`Concluir ${item.row.title || 'Sem título'}`}
                      onClick={() => onTick(item.row)}
                    />
                  )}
                  <button
                    type="button"
                    className="cal-ade-title"
                    title={item.kind === 'row' ? `${item.row.databaseTitle}` : item.title}
                    onClick={(event) => onItem(item, event.currentTarget)}
                  >
                    {item.title}
                  </button>
                </span>
              ))}
              {more > 0 && (
                <button type="button" className="cal-more" onClick={() => onDay(day)}>
                  +{more} mais
                </button>
              )}
            </div>
          )
        })}
      </div>
      <div className="cal-wsc" ref={scroller}>
        <div className="cal-wg" style={{ ...columns, height: 24 * HOUR }}>
          <div className="cal-hrs" aria-hidden="true">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} style={{ top: h * HOUR }}>
                {h ? `${h}:00` : ''}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const start = dayStart(day) ?? 0
            const placed = layoutDay(
              (byDay.get(day)?.timed ?? []).map((item) => ({ id: item.key, start: item.event.start, end: item.event.end, item })),
              start,
              nextDayStart(start)
            )
            return (
              <div key={day} className={day === today ? 'cal-wd is-today' : 'cal-wd'} style={{ backgroundSize: `100% ${HOUR}px` }}>
                {placed.map(({ item: { item }, top, bottom, lane, lanes }) => (
                  <button
                    key={item.key}
                    type="button"
                    className="cal-we"
                    style={{
                      ...itemStyle(item.color),
                      top: top * HOUR + 1,
                      height: Math.max(20, (bottom - top) * HOUR - 2),
                      left: `calc(${(lane / lanes) * 100}% + 2px)`,
                      width: `calc(${100 / lanes}% - 4px)`
                    }}
                    onClick={(event) => onItem(item, event.currentTarget)}
                  >
                    <b>{item.title}</b>
                    {bottom - top >= 0.75 && (
                      <small>
                        {hourText(top)}–{hourText(bottom)}
                      </small>
                    )}
                  </button>
                ))}
                {day === today && <div className="cal-now" style={{ top: nowHours * HOUR }} aria-hidden="true" />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
