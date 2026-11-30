import { describe, expect, it } from 'vitest'
import { HOME_SCREENS } from '@shared/home'
import * as ROUTES from './routes'
import { routeTitle, SCREENS, screenOf } from './screens'

describe('the screens', () => {
  it('give every route one screen, and no block id', () => {
    const routes = SCREENS.map((screen) => screen.route)
    // The Tasks screen's route stays known (a stored tab opens the note "Tarefas"); it is no screen.
    expect([...routes].sort()).toEqual(
      Object.values(ROUTES)
        .filter((route) => route !== ROUTES.OLD_TASKS_ROUTE)
        .sort()
    )
    for (const route of routes) expect(route.startsWith('_'), route).toBe(true)
  })

  it('name each screen on its tab, also when a tab holds the page a screen stands for', () => {
    expect(routeTitle(ROUTES.TODAY_ROUTE)).toBe('Hoje')
    expect(routeTitle(ROUTES.CALENDAR_ROUTE)).toBe('Calendário')
    // Screens 1.0.0 removed, and the pages they stood for, are no screen.
    for (const notOne of ['a1b2c3', '', null, undefined, '_notebook', 'sel-notebook', '_sky', 'sel-sky', '_finance', '_tasks']) {
      expect(routeTitle(notOne)).toBeNull()
    }
  })

  it('can be the home only by a route that exists', () => {
    for (const route of HOME_SCREENS) expect(screenOf(route)?.route).toBe(route)
  })
})
