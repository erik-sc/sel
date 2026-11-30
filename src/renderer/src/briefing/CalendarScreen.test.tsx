// @vitest-environment happy-dom
// Calendário: a week from Sunday with today circled, Google events in the grid, sel's rows in the
// all-day lane with a circle that ticks them (Desfazer), chips that hide a calendar, a month with
// "+N", and a click on a day that opens it.
import { act } from 'react'
import type { BriefingEvent, TodayItem } from '@shared/briefing'
import type { GoogleStatus } from '@shared/google'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fakeApi, render, settle } from '@/a11y/testing'
import { useToasts } from '@/ui/toast'

const opened = vi.hoisted(() => [] as string[])
vi.mock('@/store/tabs', () => ({ openPage: (id: string) => void opened.push(id) }))

const { CalendarScreen } = await import('./CalendarScreen')

const at = (day: number, h: number, m = 0): number => new Date(2026, 10, day, h, m).getTime()

const row = (id: string, title: string, date: string): TodayItem => ({
  id,
  title,
  databaseId: 'db',
  databaseTitle: 'Tarefas',
  noteId: 'tarefas',
  date,
  late: false,
  repeats: false
})

const ROWS: TodayItem[] = [
  row('r1', 'Pagar luz', '2026-11-30'),
  row('r2', 'Ligar pro banco', '2026-11-30T15:00'),
  row('r3', 'Comprar ração', '2026-11-30'),
  row('r4', 'Lavar o carro', '2026-11-30'),
  row('r5', 'Feira', '2026-12-02')
]

const event = (id: string, title: string, start: number, end: number, calendarId = 'erik@gmail.com', allDay = false): BriefingEvent => ({
  id,
  calendarId,
  title,
  start,
  end,
  allDay,
  recurring: false
})

const EVENTS: BriefingEvent[] = [
  event('e1', 'Daily Auxiliadora', at(30, 9, 30), at(30, 9, 45)),
  event('e2', 'Alinhamento', at(30, 11), at(30, 11, 30)),
  event('e3', 'Revisão de arquitetura', at(30, 11, 15), at(30, 12, 15)),
  event('e4', 'Consciência Negra', at(20, 0), at(21, 0), 'feriados', true)
]

const STATUS: GoogleStatus = {
  state: 'connected',
  email: 'erik@gmail.com',
  offline: false,
  canStore: true,
  calendars: [
    { id: 'erik@gmail.com', name: 'Érik', color: '#b7d4ed', primary: true, shown: true },
    { id: 'feriados', name: 'Feriados no Brasil', color: '#e795ae', primary: false, shown: true }
  ]
}

const completeTask = vi.fn()
const setSetting = vi.fn()

function api(): unknown {
  const base = fakeApi({
    'briefing.rows': ROWS,
    'briefing.agenda': { events: [], calendars: [] },
    'google.status': STATUS,
    'google.events': { from: '', to: '', events: EVENTS, offline: false },
    'app.getSetting': null
  }) as Record<string, Record<string, unknown>>
  const wrap = (name: string, extra: Record<string, unknown>): unknown =>
    new Proxy(base[name], {
      get: (target, key) => (typeof key === 'string' && key in extra ? extra[key] : (target as Record<string | symbol, unknown>)[key])
    })
  return new Proxy(base, {
    get: (target, prop) =>
      prop === 'briefing'
        ? wrap('briefing', { completeTask })
        : prop === 'app'
          ? wrap('app', { setSetting })
          : (target as Record<string | symbol, unknown>)[prop]
  })
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 30, 10, 0))
})
afterAll(() => vi.useRealTimers())

beforeEach(() => {
  opened.length = 0
  completeTask.mockReset().mockResolvedValue({ token: 'tok' })
  setSetting.mockReset().mockResolvedValue(undefined)
  localStorage.setItem('sel.calendar.view', 'week')
  ;(window as unknown as { api: unknown }).api = api()
  useToasts.setState({ toasts: [] })
})
afterEach(cleanup)

const texts = (root: Element, selector: string): string[] => [...root.querySelectorAll(selector)].map((el) => el.textContent ?? '')
const button = (root: Element, text: string): HTMLElement =>
  [...root.querySelectorAll<HTMLElement>('button')].find((el) => el.textContent === text) as HTMLElement

describe('Calendário', () => {
  it('shows the week from Sunday, today in a circle, the now-line and the events side by side', async () => {
    const root = await render(<CalendarScreen />)
    await settle()
    expect(root.querySelector('.cal-title')?.textContent).toBe('Novembro de 2026')
    expect(texts(root, '.cal-whd small')).toEqual(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'])
    expect(root.querySelector('.cal-dn.is-today')?.textContent).toBe('30')
    expect(root.querySelectorAll('.cal-now')).toHaveLength(1)
    const blocks = [...root.querySelectorAll<HTMLElement>('.cal-we')]
    expect(blocks.map((b) => b.querySelector('b')?.textContent)).toEqual(['Daily Auxiliadora', 'Alinhamento', 'Revisão de arquitetura'])
    expect(blocks[1].style.width).toBe('calc(50% - 4px)')
    expect(blocks[2].style.left).toBe('calc(50% + 2px)')
    expect(texts(root, '.cal-chip')).toEqual(['Érik', 'Feriados no Brasil', 'Tarefas do Sel'])
    expect(root.querySelector('.cal-pill')?.textContent).toBe('Google · erik@gmail.com')
  })

  it('lists sel’s rows in the all-day lane, three at most, and ticks one with Desfazer', async () => {
    const root = await render(<CalendarScreen />)
    await settle()
    const monday = root.querySelectorAll('.cal-wad > div')[1]
    expect(texts(monday, '.cal-ade-title')).toEqual(['Pagar luz', '15:00 Ligar pro banco', 'Comprar ração'])
    expect(monday.querySelector('.cal-more')?.textContent).toBe('+1 mais')
    await act(async () => (monday.querySelector('[role="checkbox"]') as HTMLElement).click())
    await settle()
    expect(completeTask).toHaveBeenCalledWith('r1')
    expect(texts(root.querySelectorAll('.cal-wad > div')[1], '.cal-ade-title')).toEqual([
      '15:00 Ligar pro banco',
      'Comprar ração',
      'Lavar o carro'
    ])
    const toast = useToasts.getState().toasts.at(-1)
    expect(toast?.message).toBe('Pagar luz concluída')
    expect(toast?.action?.label).toBe('Desfazer')
  })

  it('hides a calendar from its chip and keeps the choice', async () => {
    const root = await render(<CalendarScreen />)
    await settle()
    await act(async () => button(root, 'Tarefas do Sel').click())
    await settle()
    expect(setSetting).toHaveBeenCalledWith('calendar.hidden', ['sel'])
    expect(root.querySelectorAll('.cal-ade')).toHaveLength(0)
    await act(async () => button(root, 'Érik').click())
    await settle()
    expect(root.querySelectorAll('.cal-we')).toHaveLength(0)
  })

  it('shows a month with at most three items a day, and opens a day on click', async () => {
    const root = await render(<CalendarScreen />)
    await settle()
    await act(async () => button(root, 'Mês').click())
    await settle()
    const cells = [...root.querySelectorAll<HTMLElement>('.cal-mc')]
    expect(cells).toHaveLength(42)
    expect(cells[0].querySelector('.cal-dn')?.textContent).toBe('1')
    const today = cells.find((cell) => cell.querySelector('.cal-dn.is-today')) as HTMLElement
    expect(today.querySelectorAll('.cal-me')).toHaveLength(3)
    expect(today.querySelector('.cal-more')?.textContent).toBe('+4')
    expect(texts(cells[19], '.cal-me')).toEqual(['Consciência Negra'])
    await act(async () => today.click())
    await settle()
    expect(root.querySelector('.cal-title')?.textContent).toBe('Segunda-feira, 30 de novembro')
    expect(root.querySelectorAll('.cal-whd')).toHaveLength(1)
    // A day on its own shows every row of the all-day lane.
    expect(root.querySelectorAll('.cal-ade')).toHaveLength(4)
    expect(root.querySelector('.cal-wad .cal-more')).toBeNull()
  })

  it('moves by week with ‹ and ›, and comes back with Hoje', async () => {
    const root = await render(<CalendarScreen />)
    await settle()
    await act(async () => (root.querySelector('[aria-label="Próximo"]') as HTMLElement).click())
    expect(texts(root, '.cal-whd .cal-dn')).toEqual(['6', '7', '8', '9', '10', '11', '12'])
    await act(async () => button(root, 'Hoje').click())
    expect(root.querySelector('.cal-dn.is-today')?.textContent).toBe('30')
  })
})
