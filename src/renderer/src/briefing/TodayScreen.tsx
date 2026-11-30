// Hoje (1.0.0): every unticked row of every database that has a checkbox and a date, dated today
// or earlier — "Atrasadas" first (coral), then "Hoje" — each with its database as a link to the
// note that holds it. The day's calendar events follow, when a calendar is connected. Loaded on
// demand through Host.tsx; the rows come from `briefing:today` (./todayList.ts), the events from
// `briefing:get`.
import { useEffect, useMemo } from 'react'
import type { JSX } from 'react'
import { localDay, type Briefing, type BriefingEvent, type TodayItem } from '@shared/briefing'
import { type GoogleEvents, type GoogleStatus } from '@shared/google'
import { playSound } from '@/sound/player'
import { shortDay } from '@/database/views/meta'
import { openPage } from '@/store/tabs'
import { setNarrowView } from '@/store/ui'
import { notifyError, toast } from '@/ui/toast'
import { calendarNotes, clock, dayStart, eventMoments, eventTime } from './format'
import { EventRow, Lines, openSettings, useLive, useNow } from './parts'
import { dropFromToday, initToday, reloadToday, todayCount, useTodayList } from './todayList'
import './today.css'

interface Agenda {
  briefing: Briefing
  google: GoogleEvents | null
  status: GoogleStatus | null
}

/** The day's events: the iCal calendars' (in the briefing) and the Google account's. */
async function readAgenda(force: boolean): Promise<Agenda> {
  const day = localDay()
  const quiet = <T,>(promise: Promise<T>): Promise<T | null> => promise.catch(() => null)
  const [briefing, google, status] = await Promise.all([
    window.api.briefing.get(force),
    quiet(window.api.google.events(day, day, force)),
    quiet(window.api.google.status())
  ])
  return { briefing, google, status }
}

/** "segunda-feira, 30 de novembro". */
function todayWords(day: string): string {
  const start = dayStart(day)
  return new Date(start ?? Date.now()).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** The date a row shows: the day in words for a late one, the time (if it has one) for today's. */
function dateWords(item: TodayItem, today: string): string {
  if (item.late) return shortDay(item.date, today)
  const time = /T(\d{2}:\d{2})/.exec(item.date)?.[1]
  return time ? `Hoje, ${time}` : 'Hoje'
}

function open(id: string): void {
  openPage(id)
  setNarrowView('note')
}

async function complete(item: TodayItem): Promise<void> {
  playSound('done')
  dropFromToday([item.id])
  try {
    const { token, next } = await window.api.briefing.completeTask(item.id)
    toast(next ? `${item.title || 'Sem título'}: próxima vez ${shortDay(next, localDay())}` : `${item.title || 'Sem título'} concluída`, {
      action: {
        label: 'Desfazer',
        run: () => void window.api.briefing.undoCompleteTask(token).then(() => reloadToday(), notifyUndoFailed)
      }
    })
  } catch (error) {
    notifyError('Não foi possível concluir.', error)
    void reloadToday()
  }
}

async function skip(item: TodayItem): Promise<void> {
  dropFromToday([item.id])
  try {
    const { token, next } = await window.api.briefing.skipTask(item.id)
    toast(`Pulada para ${shortDay(next, localDay())}`, {
      action: {
        label: 'Desfazer',
        run: () => void window.api.briefing.undoCompleteTask(token).then(() => reloadToday(), notifyUndoFailed)
      }
    })
  } catch (error) {
    notifyError('Não foi possível pular.', error)
    void reloadToday()
  }
}

function notifyUndoFailed(error: unknown): void {
  notifyError('Não foi possível desfazer.', error)
}

/** One row, as in Reminders: the circle to tick, the title, and one grey line (database · date · project · ↻). */
function TodayRow({ item, today }: { item: TodayItem; today: string }): JSX.Element {
  const title = item.title || 'Sem título'
  return (
    <li className="today-row">
      <button
        type="button"
        className="db-list-check"
        role="checkbox"
        aria-checked={false}
        aria-label={`Concluir ${title}`}
        onClick={() => void complete(item)}
      />
      <span className="today-row-body">
        <button type="button" className={item.title ? 'today-row-title' : 'today-row-title is-muted'} onClick={() => open(item.id)}>
          {title}
        </button>
        <span className="today-row-meta">
          <button type="button" className="today-row-from" title={`Abrir ${item.databaseTitle}`} onClick={() => open(item.noteId)}>
            {item.databaseTitle}
          </button>
          <span className={item.late ? 'today-row-date is-late' : 'today-row-date is-today'}>{dateWords(item, today)}</span>
          {item.project && (
            <span className="today-row-project">
              <i className="db-meta-dot" style={{ background: `var(--c-${item.project.color})` }} aria-hidden="true" />
              {item.project.name}
            </span>
          )}
          {item.repeats && (
            <span className="today-row-repeat" title="Repete">
              ↻
            </span>
          )}
        </span>
      </span>
      {item.repeats && (
        <span className="today-row-actions">
          <button type="button" className="db-list-action is-text" title="Pular para a próxima vez" onClick={() => void skip(item)}>
            Pular
          </button>
        </span>
      )}
    </li>
  )
}

function Rows(): JSX.Element {
  const list = useTodayList((state) => state.list)
  const failed = useTodayList((state) => state.failed)
  if (!list) {
    return failed ? (
      <p className="today-note" role="alert">
        Não foi possível ler as tarefas de hoje.{' '}
        <button type="button" className="today-link is-inline" onClick={() => void reloadToday()}>
          Tentar de novo
        </button>
      </p>
    ) : (
      <Lines count={4} />
    )
  }
  return (
    <>
      {list.late.length > 0 && (
        <section className="today-group is-late" aria-label={`Atrasadas, ${list.late.length}`}>
          <h2 className="today-sec is-late">Atrasadas · {list.late.length}</h2>
          <ul className="today-rows">
            {list.late.map((item) => (
              <TodayRow key={item.id} item={item} today={list.date} />
            ))}
          </ul>
        </section>
      )}
      <section className="today-group" aria-label={`Hoje, ${list.today.length}`}>
        <h2 className="today-sec">Hoje · {list.today.length}</h2>
        {list.today.length === 0 ? (
          <p className="today-quiet">Tudo feito por hoje.</p>
        ) : (
          <ul className="today-rows">
            {list.today.map((item) => (
              <TodayRow key={item.id} item={item} today={list.date} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** The day's events, below the rows, when a calendar is connected. */
function Agenda({ agenda, now }: { agenda: Agenda; now: number }): JSX.Element | null {
  const { briefing, google, status } = agenda
  const { tomorrowFirst, calendars } = briefing.events
  const from = dayStart(briefing.date) ?? 0
  const to = useMemo(() => {
    const next = new Date(from)
    next.setDate(next.getDate() + 1)
    return next.getTime()
  }, [from])
  const googleCalendars = status?.state === 'connected' ? status.calendars : []
  const sources = useMemo(() => {
    const map = new Map<string, { color: string; name: string; shown: boolean }>()
    for (const c of calendars) map.set(c.id, { color: `var(--c-${c.color})`, name: c.label, shown: c.enabled })
    for (const c of googleCalendars) map.set(c.id, { color: c.color, name: c.name, shown: c.shown })
    return map
  }, [calendars, googleCalendars])
  const today = useMemo((): BriefingEvent[] => {
    const all = [...briefing.events.today, ...(google?.events ?? [])].filter((event) => sources.get(event.calendarId)?.shown !== false)
    return all.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start)
  }, [briefing.events.today, google, sources])
  const moments = useMemo(() => eventMoments(today, now), [today, now])
  if (calendars.length === 0 && googleCalendars.length === 0) return null
  const enabled = calendars.filter((calendar) => calendar.enabled)
  const failing = enabled.filter((calendar) => !calendar.ok)
  return (
    <section className="today-section" aria-labelledby="today-agenda">
      <h2 className="today-sec" id="today-agenda">
        Agenda
      </h2>
      {today.length === 0 ? (
        <p className="today-quiet">
          {[...sources.values()].some((s) => s.shown) ? 'Nada marcado para hoje.' : 'Seus calendários estão desligados.'}
        </p>
      ) : (
        <ul className="today-list today-agenda">
          {today.map((event, index) => (
            <EventRow
              key={event.id}
              event={event}
              color={sources.get(event.calendarId)?.color ?? 'var(--c-gray)'}
              calendarName={sources.get(event.calendarId)?.name}
              moment={moments[index]}
              time={eventTime(event, from, to)}
            />
          ))}
        </ul>
      )}
      {tomorrowFirst && (
        <p className="today-tomorrow">
          Amanhã: {tomorrowFirst.allDay ? '' : `${clock(tomorrowFirst.start)} `}
          {tomorrowFirst.title || 'Sem título'}
        </p>
      )}
      {calendarNotes(failing, now).map((note) => (
        <p key={note} className="today-note" role="status">
          {note}
        </p>
      ))}
      {(google?.offline || status?.offline) && (
        <p className="today-note" role="status">
          Sem conexão com o Google: mostrando o que foi lido antes.
        </p>
      )}
      <p className="today-tomorrow">
        <button type="button" className="today-link is-inline" onClick={openSettings}>
          Calendários…
        </button>
      </p>
    </section>
  )
}

export function TodayScreen(): JSX.Element {
  const { data } = useLive(readAgenda, 'the agenda')
  const now = useNow()
  const count = useTodayList(todayCount)
  const day = useTodayList((state) => state.list?.date) ?? localDay(now)
  useEffect(() => {
    initToday()
    void reloadToday()
  }, [])

  return (
    <article className="today" aria-label="Hoje">
      <header className="today-head">
        <h1 className="today-title">Hoje</h1>
        <p className="today-sub">
          {todayWords(day)} · {count} {count === 1 ? 'item' : 'itens'}
        </p>
      </header>
      <Rows />
      {data?.briefing && <Agenda agenda={data} now={now} />}
    </article>
  )
}
