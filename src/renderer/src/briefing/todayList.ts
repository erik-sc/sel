// Today's rows (1.0.0): every unticked dated row of every database with a checkbox and a date,
// as main gathers them (`briefing:today`). Always loaded: the sidebar shows how many there are.
// Read again after every change to the workspace (a burst counts once) and when the day turns.
import { create } from 'zustand'
import { localDay, type TodayList } from '@shared/briefing'

interface TodayState {
  list: TodayList | null
  failed: boolean
}

export const useTodayList = create<TodayState>(() => ({ list: null, failed: false }))

/** How many rows Today shows; 0 until it is known. */
export function todayCount(state: TodayState): number {
  return state.list ? state.list.late.length + state.list.today.length : 0
}

const RELOAD_DELAY = 300
/** The day is looked at this often: rows of tomorrow become today's after midnight. */
const DAY_CHECK_MS = 60_000

let running: Promise<void> | null = null
let again = false

export function reloadToday(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      try {
        const list = await window.api.briefing.today()
        useTodayList.setState({ list, failed: false })
      } catch (error) {
        console.error('[today] could not be read', error)
        useTodayList.setState((state) => ({ ...state, failed: state.list === null }))
      }
    } while (again)
    running = null
  })()
  return running
}

/** Takes rows off the list at once (ticked, skipped), before the workspace says so. */
export function dropFromToday(ids: readonly string[]): void {
  useTodayList.setState((state) =>
    state.list
      ? {
          list: {
            ...state.list,
            late: state.list.late.filter((item) => !ids.includes(item.id)),
            today: state.list.today.filter((item) => !ids.includes(item.id))
          }
        }
      : state
  )
}

let started = false

/** Loads the list and keeps it fresh. Safe to call more than once. */
export function initToday(): void {
  if (started || typeof window === 'undefined' || !window.api?.briefing?.today) return
  started = true
  let timer: ReturnType<typeof setTimeout> | undefined
  window.api.onChange(() => {
    clearTimeout(timer)
    timer = setTimeout(() => void reloadToday(), RELOAD_DELAY)
  })
  setInterval(() => {
    const list = useTodayList.getState().list
    if (list && list.date !== localDay()) void reloadToday()
  }, DAY_CHECK_MS)
  void reloadToday()
}
