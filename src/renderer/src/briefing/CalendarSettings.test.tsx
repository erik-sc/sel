// @vitest-environment happy-dom
// Ajustes → Calendário: connecting asks for the OAuth client first; connected, it names the account
// and lists its calendars with a box each, which hides one from the Calendar.
import { act } from 'react'
import type { GoogleStatus } from '@shared/google'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fakeApi, render, settle } from '@/a11y/testing'

const { CalendarSection } = await import('./CalendarSettings')

const setSetting = vi.fn()
const connect = vi.fn()

function api(status: GoogleStatus): unknown {
  const base = fakeApi({ 'google.status': status, 'app.getSetting': null, 'briefing.calendars.list': [] }) as Record<
    string,
    Record<string, unknown>
  >
  const wrap = (name: string, extra: Record<string, unknown>): unknown =>
    new Proxy(base[name], {
      get: (target, key) => (typeof key === 'string' && key in extra ? extra[key] : (target as Record<string | symbol, unknown>)[key])
    })
  return new Proxy(base, {
    get: (target, prop) =>
      prop === 'app'
        ? wrap('app', { setSetting })
        : prop === 'google'
          ? wrap('google', { connect })
          : (target as Record<string | symbol, unknown>)[prop]
  })
}

const use = (status: GoogleStatus): void => {
  ;(window as unknown as { api: unknown }).api = api(status)
}

beforeEach(() => {
  setSetting.mockReset().mockResolvedValue(undefined)
  connect.mockReset()
})
afterEach(cleanup)

const button = (root: Element, text: string): HTMLButtonElement | undefined =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find((el) => el.textContent === text)

describe('Ajustes → Calendário', () => {
  it('asks for the OAuth client before connecting', async () => {
    use({ state: 'unconfigured', calendars: [], offline: false, canStore: true })
    const root = await render(<CalendarSection />)
    await settle()
    expect(button(root, 'Conectar com o Google')?.disabled).toBe(true)
    expect(root.textContent).toContain('Primeiro informe o ID do cliente OAuth em Avançado')
    expect(root.querySelector('input[aria-label="ID do cliente"]')).not.toBeNull()
  })

  it('connects in the browser when the client is there', async () => {
    use({ state: 'disconnected', calendars: [], offline: false, canStore: true })
    connect.mockResolvedValue({ state: 'connected', email: 'erik@gmail.com', calendars: [], offline: false, canStore: true })
    const root = await render(<CalendarSection />)
    await settle()
    const connectButton = button(root, 'Conectar com o Google') as HTMLButtonElement
    expect(connectButton.disabled).toBe(false)
    await act(async () => connectButton.click())
    await settle()
    expect(connect).toHaveBeenCalled()
  })

  it('names the account and lets each calendar be hidden', async () => {
    use({
      state: 'connected',
      email: 'erik@gmail.com',
      offline: false,
      canStore: true,
      calendars: [
        { id: 'erik@gmail.com', name: 'Érik', color: '#b7d4ed', primary: true, shown: true },
        { id: 'feriados', name: 'Feriados no Brasil', color: '#e795ae', primary: false, shown: true }
      ]
    })
    const root = await render(<CalendarSection />)
    await settle()
    expect(root.textContent).toContain('Conectado como erik@gmail.com')
    expect(button(root, 'Desconectar')).toBeDefined()
    const boxes = [...root.querySelectorAll<HTMLInputElement>('.ts-check input[type="checkbox"]')]
    expect(boxes.map((box) => box.closest('label')?.querySelector('.ap-row-label')?.textContent)).toEqual([
      'Érik',
      'Feriados no Brasil',
      'Tarefas do Sel'
    ])
    await act(async () => boxes[1].click())
    expect(setSetting).toHaveBeenCalledWith('calendar.hidden', ['feriados'])
  })
})
