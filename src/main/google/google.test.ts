// Google Calendar, read-only: the PKCE pair, the sign-in address, the tokens (exchanged, refreshed,
// refused), the calendars and events and what they become. `fetch` is a fake: no test reaches the
// network.
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { CALENDAR_HIDDEN_KEY, GOOGLE_CLIENT_ID_KEY, GOOGLE_CLIENT_SECRET_KEY } from '../../shared/google'
import { mapCalendar, mapEvent, softenColor } from './calendarApi'
import {
  AUTH_ENDPOINT,
  CALENDAR_SCOPE,
  OAuthError,
  TOKEN_ENDPOINT,
  authUrl,
  base64url,
  exchangeCode,
  needsRefresh,
  listenForCode,
  pkcePair,
  readRedirect,
  refreshAccess,
  type Fetch
} from './oauth'
import { GoogleService, type Saved, type TokenStore } from './service'

const bytes = (size: number): Uint8Array => Uint8Array.from({ length: size }, (_, i) => (i * 37 + 11) % 256)

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** A fake fetch that answers by URL; it records every call. */
function fakeFetch(
  answer: (url: string, init?: RequestInit) => Response | Promise<Response>
): Fetch & { calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = []
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    return answer(url, init)
  }) as Fetch & { calls: typeof calls }
  fn.calls = calls
  return fn
}

const form = (init?: RequestInit): URLSearchParams => new URLSearchParams(String(init?.body ?? ''))

describe('PKCE and the sign-in address', () => {
  it('makes a verifier of 43 base64url characters and its S256 challenge', () => {
    const { verifier, challenge } = pkcePair(bytes)
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(challenge).toBe(base64url(createHash('sha256').update(verifier).digest()))
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(pkcePair().verifier).not.toBe(pkcePair().verifier)
  })

  it('asks Google for a code, offline access and calendar.readonly only, on the loopback', () => {
    const url = new URL(
      authUrl({ clientId: 'abc.apps.googleusercontent.com', redirectUri: 'http://127.0.0.1:53682', challenge: 'xyz', state: 's1' })
    )
    expect(`${url.origin}${url.pathname}`).toBe(AUTH_ENDPOINT)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'abc.apps.googleusercontent.com',
      redirect_uri: 'http://127.0.0.1:53682',
      response_type: 'code',
      scope: CALENDAR_SCOPE,
      code_challenge: 'xyz',
      code_challenge_method: 'S256',
      state: 's1',
      access_type: 'offline',
      prompt: 'consent'
    })
    expect(CALENDAR_SCOPE).toBe('https://www.googleapis.com/auth/calendar.readonly')
  })

  it('reads the way back: the code with the right state, or why there is none', () => {
    expect(readRedirect('/?state=s1&code=4%2Fabc', 's1')).toEqual({ code: '4/abc' })
    expect(readRedirect('/?state=other&code=x', 's1')).toEqual({ error: 'state' })
    expect(readRedirect('/?state=s1&error=access_denied', 's1')).toEqual({ error: 'denied' })
    expect(readRedirect('/favicon.ico', 's1')).toBeNull()
    expect(readRedirect('/', 's1')).toBeNull()
  })
})

describe('the loopback', () => {
  it('answers a request with the wrong state with 404 and keeps listening for the right one', async () => {
    const loop = await listenForCode('s1', 10_000)
    try {
      const wrong = await fetch(`${loop.redirectUri}/?state=forged&code=x`)
      expect(wrong.status).toBe(404)
      await wrong.arrayBuffer()
      const right = await fetch(`${loop.redirectUri}/?state=s1&code=4%2Fabc`)
      expect(right.status).toBe(200)
      // The whole page arrives before the server goes away.
      expect(await right.text()).toContain('Conectado')
      await expect(loop.code).resolves.toBe('4/abc')
      await expect(fetch(`${loop.redirectUri}/?state=s1&code=again`)).rejects.toThrow()
    } finally {
      loop.close()
    }
  })
})

describe('tokens', () => {
  const client = { clientId: 'id', clientSecret: 'secret' }

  it('exchanges the code with the verifier', async () => {
    const fetch = fakeFetch(() => json(200, { access_token: 'a1', expires_in: 3599, refresh_token: 'r1', token_type: 'Bearer' }))
    const tokens = await exchangeCode(fetch, client, { code: 'c', verifier: 'v', redirectUri: 'http://127.0.0.1:1' }, 1000)
    expect(tokens).toEqual({ accessToken: 'a1', refreshToken: 'r1', expiresAt: 1000 + 3599_000 })
    expect(fetch.calls[0].url).toBe(TOKEN_ENDPOINT)
    expect(Object.fromEntries(form(fetch.calls[0].init))).toEqual({
      client_id: 'id',
      client_secret: 'secret',
      code: 'c',
      code_verifier: 'v',
      grant_type: 'authorization_code',
      redirect_uri: 'http://127.0.0.1:1'
    })
  })

  it('refreshes and keeps the refresh token Google does not send again', async () => {
    const fetch = fakeFetch(() => json(200, { access_token: 'a2', expires_in: 3600 }))
    const tokens = await refreshAccess(fetch, client, 'r1', 0)
    expect(tokens).toEqual({ accessToken: 'a2', refreshToken: 'r1', expiresAt: 3600_000 })
    expect(form(fetch.calls[0].init).get('grant_type')).toBe('refresh_token')
    expect(form(fetch.calls[0].init).get('refresh_token')).toBe('r1')
  })

  it('tells a refused refresh token apart from being offline', async () => {
    await expect(
      refreshAccess(
        fakeFetch(() => json(400, { error: 'invalid_grant' })),
        client,
        'r',
        0
      )
    ).rejects.toMatchObject({ reason: 'revoked' })
    await expect(
      refreshAccess(
        fakeFetch(() => Promise.reject(new TypeError('fetch failed'))),
        client,
        'r',
        0
      )
    ).rejects.toMatchObject({ reason: 'offline' })
    await expect(
      refreshAccess(
        fakeFetch(() => json(500, {})),
        client,
        'r',
        0
      )
    ).rejects.toBeInstanceOf(OAuthError)
  })

  it('refreshes a minute before the token expires', () => {
    expect(needsRefresh({ accessToken: 'a', expiresAt: 200_000 }, 100_000)).toBe(false)
    expect(needsRefresh({ accessToken: 'a', expiresAt: 150_000 }, 100_000)).toBe(true)
    expect(needsRefresh({ accessToken: '', expiresAt: 900_000 }, 100_000)).toBe(true)
  })
})

describe('calendars and events', () => {
  it('softens Google colours toward white', () => {
    expect(softenColor('#000000')).toBe('#404040')
    expect(softenColor('#ffffff')).toBe('#ffffff')
    expect(softenColor('#9fc6e7')).toBe('#b7d4ed')
    expect(softenColor('nope')).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('maps a calendar of the list', () => {
    expect(mapCalendar({ id: 'erik@gmail.com', summary: 'Érik', backgroundColor: '#000000', primary: true }, new Set())).toEqual({
      id: 'erik@gmail.com',
      name: 'Érik',
      color: '#404040',
      primary: true,
      shown: true
    })
    expect(
      mapCalendar(
        { id: 'pt.brazilian#holiday', summary: 'Feriados', summaryOverride: 'Feriados no Brasil' },
        new Set(['pt.brazilian#holiday'])
      )
    ).toMatchObject({
      name: 'Feriados no Brasil',
      primary: false,
      shown: false
    })
    expect(mapCalendar({ summary: 'no id' }, new Set())).toBeNull()
  })

  it('maps a timed event', () => {
    const event = mapEvent(
      {
        id: 'e1',
        status: 'confirmed',
        summary: 'Daily Auxiliadora',
        start: { dateTime: '2026-11-30T09:30:00-03:00' },
        end: { dateTime: '2026-11-30T09:45:00-03:00' },
        recurringEventId: 'series',
        iCalUID: 'uid@google.com',
        location: 'Sala 2',
        description: '<b>Pauta</b><br>itens &amp; riscos',
        hangoutLink: 'https://meet.google.com/abc-defg-hij',
        attendees: [
          { email: 'erik@x.com', self: true },
          { email: 'ana@x.com', displayName: 'Ana' },
          { email: 'bo@x.com', responseStatus: 'declined' }
        ]
      },
      'work'
    )
    expect(event).toEqual({
      id: 'work|e1',
      calendarId: 'work',
      title: 'Daily Auxiliadora',
      start: Date.parse('2026-11-30T12:30:00Z'),
      end: Date.parse('2026-11-30T12:45:00Z'),
      allDay: false,
      recurring: true,
      location: 'Sala 2',
      description: 'Pauta\nitens & riscos',
      uid: 'uid@google.com',
      attendees: 2,
      people: ['Ana'],
      meetingUrl: 'https://meet.google.com/abc-defg-hij'
    })
  })

  it('maps an all-day event to local midnights, and drops cancelled ones', () => {
    const event = mapEvent(
      { id: 'h', summary: 'Natal', start: { date: '2026-12-25' }, end: { date: '2026-12-26' }, transparency: 'transparent' },
      'fer'
    )
    expect(event).toMatchObject({
      allDay: true,
      start: new Date(2026, 11, 25).getTime(),
      end: new Date(2026, 11, 26).getTime(),
      transparent: true
    })
    expect(mapEvent({ id: 'x', status: 'cancelled', start: { date: '2026-12-25' } }, 'fer')).toBeNull()
    expect(mapEvent({ id: 'y', summary: 'no time' }, 'fer')).toBeNull()
  })
})

// ---- the service -------------------------------------------------------------------

function memoryStore(initial: Saved | null = null): TokenStore & { saved: Saved | null } {
  const store = {
    saved: initial,
    available: () => true,
    read: () => store.saved,
    write: (saved: Saved) => {
      store.saved = saved
    },
    clear: () => {
      store.saved = null
    }
  }
  return store
}

const SETTINGS: Record<string, unknown> = {
  [GOOGLE_CLIENT_ID_KEY]: 'cid.apps.googleusercontent.com',
  [GOOGLE_CLIENT_SECRET_KEY]: 'GOCSPX-x'
}

const CALENDARS = {
  items: [
    { id: 'erik@gmail.com', summary: 'erik@gmail.com', backgroundColor: '#9fc6e7', primary: true },
    { id: 'pt.brazilian#holiday@group.v.calendar.google.com', summary: 'Feriados no Brasil', backgroundColor: '#16a765' }
  ]
}

const EVENT = (id: string, day: string) => ({
  id,
  summary: id,
  start: { dateTime: `${day}T10:00:00Z` },
  end: { dateTime: `${day}T11:00:00Z` }
})

function service(
  options: {
    saved?: Saved | null
    settings?: Record<string, unknown>
    now?: number
    answer?: (url: string, init?: RequestInit) => Response | Promise<Response>
  } = {}
) {
  const store = memoryStore(
    options.saved === undefined
      ? {
          clientId: SETTINGS[GOOGLE_CLIENT_ID_KEY] as string,
          accessToken: 'old',
          refreshToken: 'r1',
          expiresAt: 0,
          email: 'erik@gmail.com'
        }
      : options.saved
  )
  const settings = { ...SETTINGS, ...options.settings }
  let token = 'old'
  const fetch = fakeFetch(
    options.answer ??
      ((url, init) => {
        if (url === TOKEN_ENDPOINT) {
          token = `fresh-${fetch.calls.length}`
          const first = form(init).get('grant_type') === 'authorization_code'
          return json(
            200,
            first ? { access_token: token, expires_in: 3600, refresh_token: 'r-new' } : { access_token: token, expires_in: 3600 }
          )
        }
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization
        if (auth !== `Bearer ${token}`) return json(401, {})
        if (url.includes('/calendarList')) return json(200, CALENDARS)
        if (url.includes('/events')) {
          const calendar = decodeURIComponent(/calendars\/([^/]+)\/events/.exec(url)?.[1] ?? '')
          return json(200, { items: [EVENT(calendar.startsWith('erik') ? 'treino' : 'feriado', '2026-11-30')] })
        }
        return json(404, {})
      })
  )
  const onChange = vi.fn()
  const google = new GoogleService({
    fetch,
    store,
    setting: (key) => settings[key] ?? null,
    openExternal: async () => undefined,
    listen: async () => ({ redirectUri: 'http://127.0.0.1:1', code: Promise.resolve('code'), close: () => undefined }),
    now: () => options.now ?? 1_000_000,
    onChange,
    random: bytes
  })
  return { google, store, fetch, settings, onChange }
}

describe('the Google service', () => {
  it('is unconfigured without a client id, and disconnected without a sign-in', async () => {
    expect((await service({ settings: { [GOOGLE_CLIENT_ID_KEY]: null } }).google.status()).state).toBe('unconfigured')
    expect((await service({ saved: null }).google.status()).state).toBe('disconnected')
    // Tokens of another client do not count.
    const other = service({ settings: { [GOOGLE_CLIENT_ID_KEY]: 'another.apps.googleusercontent.com' } })
    expect((await other.google.status()).state).toBe('disconnected')
  })

  it('refreshes an expired access token before reading, and lists the calendars, the primary first', async () => {
    const { google, store, fetch } = service()
    const status = await google.status()
    expect(fetch.calls[0].url).toBe(TOKEN_ENDPOINT)
    expect(store.saved?.accessToken).toBe('fresh-1')
    expect(store.saved?.refreshToken).toBe('r1')
    expect(status).toMatchObject({ state: 'connected', email: 'erik@gmail.com', offline: false })
    expect(status.calendars.map((c) => [c.name, c.primary, c.shown])).toEqual([
      ['erik@gmail.com', true, true],
      ['Feriados no Brasil', false, true]
    ])
  })

  it('refreshes once more when Google answers 401 to a token it thought good', async () => {
    const { google, fetch } = service({
      saved: { clientId: SETTINGS[GOOGLE_CLIENT_ID_KEY] as string, accessToken: 'stale', refreshToken: 'r1', expiresAt: 9e15 }
    })
    const status = await google.status()
    expect(status.state).toBe('connected')
    expect(fetch.calls.map((call) => (call.url === TOKEN_ENDPOINT ? 'token' : 'api'))).toEqual(['api', 'token', 'api'])
  })

  it('reads the events of the shown calendars, from the cache the second time', async () => {
    const { google, fetch, settings } = service()
    const first = await google.events('2026-11-29', '2026-12-05')
    // Same hour: by title.
    expect(first.events.map((e) => [e.calendarId, e.title])).toEqual([
      ['pt.brazilian#holiday@group.v.calendar.google.com', 'feriado'],
      ['erik@gmail.com', 'treino']
    ])
    const eventsCall = fetch.calls.find((call) => call.url.includes('/events'))
    const query = new URL(eventsCall?.url ?? '').searchParams
    expect(query.get('singleEvents')).toBe('true')
    expect(query.get('timeMin')).toBe(new Date(2026, 10, 29).toISOString())
    expect(query.get('timeMax')).toBe(new Date(2026, 11, 6).toISOString())
    const count = fetch.calls.length
    await google.events('2026-11-29', '2026-12-05')
    expect(fetch.calls.length).toBe(count)
    settings[CALENDAR_HIDDEN_KEY] = ['pt.brazilian#holiday@group.v.calendar.google.com']
    expect((await google.events('2026-11-29', '2026-12-05')).events.map((e) => e.title)).toEqual(['treino'])
  })

  it('shows what it read before when offline', async () => {
    let online = true
    const base = service()
    const { google } = service({
      answer: (url, init) =>
        online
          ? (base.fetch as (u: string, i?: RequestInit) => Promise<Response>)(url, init)
          : Promise.reject(new TypeError('fetch failed'))
    })
    const read = await google.events('2026-11-30', '2026-11-30')
    expect(read.events).toHaveLength(2)
    online = false
    const again = await google.events('2026-11-30', '2026-11-30', true)
    expect(again.offline).toBe(true)
    expect(again.events).toHaveLength(2)
    expect((await google.status()).offline).toBe(true)
  })

  it('says the sign-in expired when Google refuses the refresh token', async () => {
    const { google, store, onChange } = service({ answer: () => json(400, { error: 'invalid_grant' }) })
    expect((await google.events('2026-11-30', '2026-11-30')).events).toEqual([])
    expect(store.saved).toMatchObject({ expired: true, refreshToken: '', email: 'erik@gmail.com' })
    expect(onChange).toHaveBeenCalled()
    expect((await google.status()).state).toBe('expired')
  })

  it('connects: opens the browser, exchanges the code and keeps the account e-mail', async () => {
    const opened: string[] = []
    const { google, store, fetch } = service({ saved: null })
    ;(google as unknown as { deps: { openExternal: (url: string) => Promise<void> } }).deps.openExternal = async (url) => {
      opened.push(url)
    }
    const status = await google.connect()
    expect(fetch.calls.filter((call) => call.url === TOKEN_ENDPOINT)).toHaveLength(1)
    expect(form(fetch.calls[0].init).get('grant_type')).toBe('authorization_code')
    expect(form(fetch.calls[0].init).get('code')).toBe('code')
    expect(new URL(opened[0]).searchParams.get('code_challenge_method')).toBe('S256')
    expect(store.saved).toMatchObject({ refreshToken: 'r-new', email: 'erik@gmail.com' })
    expect(status.state).toBe('connected')
  })

  it('does not stay connected when the Calendar API is off in the Cloud project (403), and says what to do', async () => {
    let token = ''
    const { google, store } = service({
      saved: null,
      answer: (url) => {
        if (url === TOKEN_ENDPOINT) {
          token = 'fresh'
          return json(200, { access_token: token, expires_in: 3600, refresh_token: 'r-new' })
        }
        if (url.includes('/calendarList')) return json(403, { error: { code: 403, status: 'PERMISSION_DENIED' } })
        return json(200, {})
      }
    })
    await expect(google.connect()).rejects.toThrow('Ative a Google Calendar API no seu projeto do Google Cloud e conecte de novo.')
    expect(token).toBe('fresh')
    expect(store.saved).toBeNull()
    expect((await google.status()).state).toBe('disconnected')
  })

  it('refuses to connect without a client id, in words', async () => {
    await expect(service({ settings: { [GOOGLE_CLIENT_ID_KEY]: '' } }).google.connect()).rejects.toThrow(/ID do cliente/)
  })

  it('disconnects: forgets the tokens and asks Google to revoke them', async () => {
    const { google, store, fetch } = service()
    const status = await google.disconnect()
    expect(store.saved).toBeNull()
    expect(fetch.calls.some((call) => call.url.startsWith('https://oauth2.googleapis.com/revoke'))).toBe(true)
    expect(status.state).toBe('disconnected')
  })

  it('refuses a span of days it cannot show', async () => {
    await expect(service().google.events('2026-12-05', '2026-11-29')).rejects.toThrow()
    await expect(service().google.events('nope', '2026-11-29')).rejects.toThrow()
  })
})
