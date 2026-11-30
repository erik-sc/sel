// @vitest-environment happy-dom
// Hoje: "Atrasadas" then "Hoje", each row with its database as a link to its note; ticking takes
// the row off at once and says so with Desfazer; "Pular" only on a repeating row.
import { act } from 'react'
import type { TodayList } from '@shared/briefing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fakeApi, render, settle } from '@/a11y/testing'
import { useToasts } from '@/ui/toast'

const opened = vi.hoisted(() => [] as string[])
vi.mock('@/store/tabs', () => ({ openPage: (id: string) => void opened.push(id) }))

const { TodayScreen } = await import('./TodayScreen')
const { useTodayList } = await import('./todayList')

const LIST: TodayList = {
  date: '2026-11-30',
  late: [
    {
      id: 'r1',
      title: 'Regar plantas',
      databaseId: 'db1',
      databaseTitle: 'Afazeres',
      noteId: 'casa',
      date: '2026-11-28',
      late: true,
      repeats: true,
      project: { name: 'Jardim', color: 'green' }
    }
  ],
  today: [
    {
      id: 'r2',
      title: 'Pagar conta',
      databaseId: 'tasks',
      databaseTitle: 'Tarefas',
      noteId: 'tarefas',
      date: '2026-11-30T18:00',
      late: false,
      repeats: false
    }
  ]
}

const completeTask = vi.fn()

/** fakeApi answers every call with a value; completeTask is watched for the id it is given. */
let answers: Record<string, unknown> = {}

function api(): unknown {
  const base = fakeApi({ 'briefing.today': LIST, 'briefing.get': undefined, ...answers }) as { briefing: object }
  return new Proxy(base, {
    get: (target, prop) =>
      prop === 'briefing'
        ? new Proxy(target.briefing, {
            get: (b, key) => (key === 'completeTask' ? completeTask : (b as Record<string | symbol, unknown>)[key])
          })
        : (target as Record<string | symbol, unknown>)[prop]
  })
}

beforeEach(() => {
  answers = {}
  opened.length = 0
  completeTask.mockReset().mockResolvedValue({ token: 'tok' })
  ;(window as unknown as { api: unknown }).api = api()
  useTodayList.setState({ list: null, failed: false })
  useToasts.setState({ toasts: [] })
})
afterEach(cleanup)

describe('Hoje', () => {
  it('lists the late rows, then today’s, with where each comes from', async () => {
    const root = await render(<TodayScreen />)
    await settle()
    const headings = [...root.querySelectorAll('h2')].map((h) => h.textContent)
    expect(headings).toEqual(['Atrasadas · 1', 'Hoje · 1'])
    expect(root.querySelector('.today-sub')?.textContent).toMatch(/2 itens$/)
    const late = root.querySelector('.today-row') as HTMLElement
    expect(late.querySelector('.today-row-date')?.classList.contains('is-late')).toBe(true)
    expect(late.textContent).toContain('Jardim')
    expect(late.textContent).toContain('↻')
    expect([...root.querySelectorAll('button')].filter((b) => b.textContent === 'Pular')).toHaveLength(1)
    await act(async () => (late.querySelector('.today-row-from') as HTMLElement).click())
    expect(opened).toEqual(['casa'])
  })

  it('ticks a row: it leaves at once, and the toast takes it back', async () => {
    const root = await render(<TodayScreen />)
    await settle()
    const box = root.querySelectorAll('[role="checkbox"]')[1] as HTMLElement
    await act(async () => box.click())
    await settle()
    expect(completeTask).toHaveBeenCalledWith('r2')
    expect(useTodayList.getState().list?.today).toEqual([])
    const toast = useToasts.getState().toasts.at(-1)
    expect(toast?.message).toBe('Pagar conta concluída')
    expect(toast?.action?.label).toBe('Desfazer')
  })

  it('lists the Google events of the day under Agenda', async () => {
    const day = new Date()
    const at = (h: number): number => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime()
    answers = {
      'briefing.get': {
        date: LIST.date,
        greeting: '',
        events: { today: [], calendars: [] },
        tasks: { overdue: [], today: [], more: 0 },
        updatedAt: 0
      },
      'google.status': {
        state: 'connected',
        email: 'erik@gmail.com',
        offline: false,
        canStore: true,
        calendars: [{ id: 'erik@gmail.com', name: 'Érik', color: '#b7d4ed', primary: true, shown: true }]
      },
      'google.events': {
        from: '',
        to: '',
        offline: false,
        events: [{ id: 'g1', calendarId: 'erik@gmail.com', title: 'Daily', start: at(9), end: at(10), allDay: false, recurring: true }]
      }
    }
    ;(window as unknown as { api: unknown }).api = api()
    const root = await render(<TodayScreen />)
    await settle()
    expect(root.querySelector('#today-agenda')?.textContent).toBe('Agenda')
    expect([...root.querySelectorAll('.today-event-title')].map((el) => el.textContent?.replace(/(Agora|A seguir)$/, ''))).toEqual([
      'Daily'
    ])
    expect(root.querySelector('.today-dot')?.getAttribute('aria-label')).toBe('Érik')
  })
})
