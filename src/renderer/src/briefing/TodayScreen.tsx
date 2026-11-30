// The Today screen: a greeting, the day's phrase, the agenda and the open tasks, in one quiet
// column. Loaded on demand through Host.tsx. Everything shown comes from `briefing.get()`; a
// calendar's address is never here (the main process keeps it), only its label and host.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { JSX } from 'react'
import { localDay, type Briefing } from '@shared/briefing'
import { calendarNotes, clock, dayStart, eventMoments, eventTime, longDate, tickedKey, updatedLabel } from './format'
import { useHome } from '@/home/store'
import { TASK_COPY } from '@/tasks/copy'
import { startRefine } from '@/tasks/gate'
import { TaskPanel } from '@/tasks/lazy'
import { initRefining, useRefining } from '@/tasks/refining'
import { useTaskRows } from '@/tasks/TaskRow'
import { BRIEFING_COPY } from './copy'
import { BriefingTaskItem, EventRow, Lines, openSettings, useLive, useNow, useTodayTasks } from './parts'
import { DayPlan, planDragSource, usePlanDrag, type PlanDrag, type PlanPatch } from './DayPlan'
import { patchTasks } from './plan'
import './today.css'

const readBriefing = (force: boolean): Promise<Briefing> => window.api.briefing.get(force)

// ---- the agenda ---------------------------------------------------------------

function Agenda({ briefing, now }: { briefing: Briefing; now: number }): JSX.Element {
  const { today, tomorrowFirst, calendars } = briefing.events
  const from = dayStart(briefing.date) ?? 0
  const to = useMemo(() => {
    const next = new Date(from)
    next.setDate(next.getDate() + 1)
    return next.getTime()
  }, [from])
  const moments = useMemo(() => eventMoments(today, now), [today, now])
  const colors = useMemo(() => new Map(calendars.map((calendar) => [calendar.id, calendar])), [calendars])
  const enabled = calendars.filter((calendar) => calendar.enabled)
  const failing = enabled.filter((calendar) => !calendar.ok)

  if (calendars.length === 0) {
    return (
      <section className="today-section" aria-labelledby="today-agenda">
        <h2 className="today-label" id="today-agenda">
          Agenda
        </h2>
        <p className="today-quiet">
          <button type="button" className="today-link is-inline" onClick={openSettings}>
            Connect a calendar
          </button>{' '}
          to see your day here.
        </p>
      </section>
    )
  }

  return (
    <section className="today-section" aria-labelledby="today-agenda">
      <h2 className="today-label" id="today-agenda">
        Agenda
      </h2>
      {today.length === 0 ? (
        <p className="today-quiet">{enabled.length === 0 ? 'Your calendars are turned off.' : 'Nothing scheduled today.'}</p>
      ) : (
        <ul className="today-list today-agenda">
          {today.map((event, index) => (
            <EventRow
              key={event.id}
              event={event}
              calendar={colors.get(event.calendarId)}
              moment={moments[index]}
              time={eventTime(event, from, to)}
            />
          ))}
        </ul>
      )}
      {tomorrowFirst && (
        <p className="today-tomorrow">
          Tomorrow: {tomorrowFirst.allDay ? '' : `${clock(tomorrowFirst.start)} `}
          {tomorrowFirst.title || 'Untitled'}
        </p>
      )}
      {calendarNotes(failing, now).map((note) => (
        <p key={note} className="today-note" role="status">
          {note}
        </p>
      ))}
    </section>
  )
}

// ---- the tasks ----------------------------------------------------------------

/**
 * The open tasks. Those of the built-in Tasks database are edited where they are (chips, the
 * row's menu and keys) and open in the task panel, over the right side of the screen.
 */
function Tasks({
  briefing,
  today,
  drag,
  panel,
  setPanel
}: {
  briefing: Briefing
  today: string
  drag: PlanDrag
  panel: string | null
  setPanel: (id: string | null) => void
}): JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const { settling, complete, reopen, groups, hidden, shown, views } = useTodayTasks(briefing.tasks, expanded)
  const words = BRIEFING_COPY[useHome((state) => state.locale)]
  const rows = useTaskRows(useMemo(() => shown.filter((task) => views.get(task.id)).map((task) => task.id), [shown, views]))
  const byId = useMemo(() => new Map(shown.map((task) => [task.id, task])), [shown])

  return (
    <section className="today-section" aria-labelledby="today-tasks" {...rows.listProps}>
      <h2 className="today-label" id="today-tasks">
        {words.openTasks}
      </h2>
      {groups.length === 0 && hidden === 0 ? (
        <p className="today-quiet">{words.nothingOpen}</p>
      ) : (
        groups.map((group) => (
          <div key={group.key} className={`today-group is-${group.key}`} role="group" aria-label={words.groups[group.key]}>
            {(groups.length > 1 || group.key !== 'today') && <h3 className="today-group-label">{words.groups[group.key]}</h3>}
            <ul className="today-list">
              {group.tasks.map((task) => (
                <BriefingTaskItem
                  key={task.id}
                  task={task}
                  view={views.get(task.id)}
                  day={briefing.date}
                  today={today}
                  rows={rows}
                  panel={panel}
                  onComplete={complete}
                  onReopen={reopen}
                  settling={settling.get(tickedKey(task))}
                  onOpen={setPanel}
                  drag={planDragSource(drag, task)}
                />
              ))}
            </ul>
          </div>
        ))
      )}
      {hidden > 0 && (
        <button type="button" className="today-link today-more" onClick={() => setExpanded(true)}>
          and {hidden} more…
        </button>
      )}
      <RefineLine />
      {panel && (
        <TaskPanel
          overlay
          taskId={panel}
          today={today}
          onClose={() => setPanel(null)}
          onToggle={(item) => {
            const listed = byId.get(item.id)
            complete(listed ?? { id: item.id, kind: 'row', title: item.title, pageId: item.id, source: '' })
          }}
          onSelect={setPanel}
        />
      )}
    </section>
  )
}

/**
 * One quiet line under the tasks while some wait to be refined: "4 to refine · Refine", which
 * starts the refine mode. Nothing at all otherwise.
 */
function RefineLine(): JSX.Element | null {
  const count = useRefining((state) => state.count)
  const words = TASK_COPY[useHome((state) => state.locale)]
  useEffect(() => initRefining(), [])
  if (count <= 0) return null
  return (
    <p className="today-refine">
      <span>{words.todayLine(count)}</span>
      <span aria-hidden="true"> · </span>
      <button type="button" className="today-link is-inline" onClick={() => startRefine('refine')}>
        {words.refine}
      </button>
    </p>
  )
}

// ---- the screen ---------------------------------------------------------------

export function TodayScreen(): JSX.Element {
  const { data, failed, refreshing, refresh, update } = useLive(readBriefing, 'the briefing')
  const now = useNow()
  const drag = usePlanDrag()
  // The task panel: opened from the open tasks and from the plan's blocks.
  const [panel, setPanel] = useState<string | null>(null)
  const patch = useCallback<PlanPatch>(
    (id, change) => update((current) => ({ ...current, tasks: patchTasks(current.tasks, id, change, current.date) })),
    [update]
  )

  if (!data) {
    return (
      <article className="today" aria-label="Today" aria-busy={!failed}>
        {failed ? (
          <>
            <header className="today-head">
              <h1 className="today-date">{longDate(localDay())}</h1>
            </header>
            <p className="today-note" role="alert">
              Today could not be loaded.
            </p>
            <div className="today-actions">
              <button type="button" className="today-link" onClick={refresh}>
                Try again
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="today-lines is-head" aria-hidden="true">
              <div />
              <div />
            </div>
            <Lines count={4} />
            <Lines count={3} />
          </>
        )}
      </article>
    )
  }

  return (
    <article className="today" aria-label="Today">
      <header className="today-head">
        <p className="today-greeting">{data.greeting}</p>
        <h1 className="today-date">{longDate(data.date)}</h1>
      </header>
      <Agenda briefing={data} now={now} />
      <DayPlan briefing={data} now={now} drag={drag} onPatch={patch} onOpen={setPanel} />
      <Tasks briefing={data} today={localDay(now)} drag={drag} panel={panel} setPanel={setPanel} />
      <footer className="today-foot">
        <span>{updatedLabel(data.updatedAt, now)}</span>
        <button type="button" className="today-link" disabled={refreshing} onClick={refresh}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
        <button type="button" className="today-link" onClick={openSettings}>
          Settings
        </button>
      </footer>
    </article>
  )
}
