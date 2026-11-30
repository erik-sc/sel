import {
  GOOGLE_CLIENT_ID_KEY,
  GOOGLE_CLIENT_SECRET_KEY,
  GOOGLE_LIMITS,
  CALENDAR_HIDDEN_KEY,
  cleanGoogleSetting,
  hiddenCalendars,
  type GoogleCalendar,
  type GoogleEvents,
  type GoogleStatus
} from '../../shared/google'
import type { BriefingEvent } from '../../shared/briefing'
import { GoogleHttpError, OfflineError, googleGet, listCalendars, listEvents, localMidnight, mapCalendar, mapEvent } from './calendarApi'
import {
  OAuthError,
  authUrl,
  exchangeCode,
  needsRefresh,
  pkcePair,
  randomState,
  refreshAccess,
  revoke,
  type Client,
  type Fetch,
  type Loopback,
  type OAuthFailure,
  type Tokens
} from './oauth'

/**
 * The Google account as sel uses it: signing in, keeping the access token fresh, the calendars and
 * their events, kept in memory. Free of Electron: the key store, the browser, the loopback and
 * `fetch` are handed in by ./index.ts (and by the tests, which never reach the network).
 */

/** What is kept, encrypted, on this computer. Never synced, never sent to a window. */
export interface Saved extends Tokens {
  /** The client the tokens belong to: another client id typed in Ajustes means another sign-in. */
  clientId: string
  email?: string
  /** Google refused the refresh token: connected once, now to sign in again. */
  expired?: boolean
}

export interface TokenStore {
  /** False where nothing can be kept safely (Linux without a keyring). */
  available(): boolean
  read(): Saved | null
  write(saved: Saved): void
  clear(): void
}

export interface GoogleDeps {
  fetch: Fetch
  store: TokenStore
  setting(key: string): unknown
  openExternal(url: string): Promise<void>
  listen(state: string): Promise<Loopback>
  now?: () => number
  /** Something the windows show changed. */
  onChange?: () => void
  random?: (size: number) => Uint8Array
}

const DAY_MS = 86_400_000
/** Events read less than this long ago are shown again without asking Google. */
const EVENTS_TTL = 5 * 60_000
/** The list of calendars is read again after this long. */
const CALENDARS_TTL = 60 * 60_000
const CACHE_CAP = 300

const FAILURE_TEXT: Record<OAuthFailure | 'unconfigured' | 'store' | 'apiOff', string> = {
  apiOff: 'Ative a Google Calendar API no seu projeto do Google Cloud e conecte de novo.',
  unconfigured: 'Informe o ID do cliente OAuth em Ajustes → Calendário → Avançado.',
  store: 'Este computador não tem onde guardar o acesso ao Google com segurança.',
  offline: 'Sem conexão com o Google. Verifique a internet e tente de novo.',
  revoked: 'O Google não aceitou mais o acesso. Conecte de novo.',
  denied: 'O Google não autorizou o acesso.',
  timeout: 'O login no Google não terminou a tempo. Tente de novo.',
  state: 'Não foi possível conectar com o Google.',
  failed: 'Não foi possível conectar com o Google.'
}

class NotConnected extends Error {}

export class GoogleService {
  private readonly now: () => number
  private calendarList: { items: Record<string, unknown>[]; at: number } | null = null
  private readonly eventCache = new Map<string, { events: BriefingEvent[]; at: number }>()
  private offline = false
  private pending: Loopback | null = null
  private refreshing: Promise<string> | null = null

  constructor(private readonly deps: GoogleDeps) {
    this.now = deps.now ?? Date.now
  }

  // ---- settings ---------------------------------------------------------------

  private text(key: string): string {
    const clean = cleanGoogleSetting(key, this.deps.setting(key))
    return typeof clean === 'string' ? clean : ''
  }

  private client(): Client | null {
    const clientId = this.text(GOOGLE_CLIENT_ID_KEY)
    if (!clientId) return null
    const clientSecret = this.text(GOOGLE_CLIENT_SECRET_KEY)
    return clientSecret ? { clientId, clientSecret } : { clientId }
  }

  private hidden(): Set<string> {
    return hiddenCalendars(this.deps.setting(CALENDAR_HIDDEN_KEY))
  }

  /** The tokens of the client in Ajustes, when there are any. */
  private saved(): Saved | null {
    const client = this.client()
    if (!client) return null
    let saved: Saved | null = null
    try {
      saved = this.deps.store.read()
    } catch (error) {
      console.error('[google] the saved sign-in could not be read', error)
    }
    return saved && saved.clientId === client.clientId ? saved : null
  }

  /** A setting changed: a new client, or calendars shown or hidden, change what the windows show. */
  settingChanged(key: string): void {
    if (key === GOOGLE_CLIENT_ID_KEY || key === GOOGLE_CLIENT_SECRET_KEY) {
      this.forget()
      this.deps.onChange?.()
    } else if (key === CALENDAR_HIDDEN_KEY) this.deps.onChange?.()
  }

  private forget(): void {
    this.calendarList = null
    this.eventCache.clear()
    this.offline = false
  }

  // ---- the access token ---------------------------------------------------------

  private markExpired(saved: Saved): void {
    this.deps.store.write({ clientId: saved.clientId, email: saved.email, expired: true, accessToken: '', refreshToken: '', expiresAt: 0 })
    this.forget()
    this.deps.onChange?.()
  }

  /** A good access token, refreshed first when it is about to expire (or `force`). One refresh at a time. */
  private async token(force: boolean): Promise<string> {
    const saved = this.saved()
    const client = this.client()
    if (!saved || saved.expired || !saved.refreshToken || !client) throw new NotConnected()
    if (!force && !needsRefresh(saved, this.now())) return saved.accessToken
    this.refreshing ??= (async () => {
      try {
        const tokens = await refreshAccess(this.deps.fetch, client, saved.refreshToken, this.now())
        this.deps.store.write({ ...saved, ...tokens })
        return tokens.accessToken
      } catch (error) {
        if (error instanceof OAuthError && error.reason === 'revoked') {
          this.markExpired(saved)
          throw new NotConnected()
        }
        if (error instanceof OAuthError && error.reason === 'offline') throw new OfflineError()
        throw error
      } finally {
        this.refreshing = null
      }
    })()
    return this.refreshing
  }

  /** A GET with the access token; a 401 refreshes it and tries once more. */
  private readonly get = async (url: string): Promise<Record<string, unknown>> => {
    try {
      return await googleGet(this.deps.fetch, url, await this.token(false))
    } catch (error) {
      if (!(error instanceof GoogleHttpError) || error.status !== 401) throw error
      return googleGet(this.deps.fetch, url, await this.token(true))
    }
  }

  // ---- what the windows ask ---------------------------------------------------------

  private async calendars(force = false): Promise<Record<string, unknown>[]> {
    if (!force && this.calendarList && this.now() - this.calendarList.at < CALENDARS_TTL) return this.calendarList.items
    try {
      const items = await listCalendars(this.get)
      this.calendarList = { items, at: this.now() }
      this.offline = false
      return items
    } catch (error) {
      if (error instanceof OfflineError) {
        this.offline = true
        return this.calendarList?.items ?? []
      }
      throw error
    }
  }

  async status(): Promise<GoogleStatus> {
    const canStore = this.deps.store.available()
    if (!this.client()) return { state: 'unconfigured', calendars: [], offline: false, canStore }
    const saved = this.saved()
    if (!saved) return { state: 'disconnected', calendars: [], offline: false, canStore }
    if (saved.expired) return { state: 'expired', email: saved.email, calendars: [], offline: false, canStore }
    let items: Record<string, unknown>[] = []
    try {
      items = await this.calendars()
    } catch (error) {
      if (error instanceof NotConnected) {
        const now = this.saved()
        return now?.expired
          ? { state: 'expired', email: now.email, calendars: [], offline: false, canStore }
          : { state: 'disconnected', calendars: [], offline: false, canStore }
      }
      console.error('[google] the calendars could not be listed', error)
    }
    const hidden = this.hidden()
    const calendars = items
      .map((item) => mapCalendar(item, hidden))
      .filter((calendar): calendar is GoogleCalendar => !!calendar)
      .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name, 'pt-BR'))
    return { state: 'connected', email: saved.email, calendars, offline: this.offline, canStore }
  }

  /** Signs in in the browser and keeps the tokens. Rejects with a sentence in pt-BR. */
  async connect(): Promise<GoogleStatus> {
    const client = this.client()
    if (!client) throw new Error(FAILURE_TEXT.unconfigured)
    if (!this.deps.store.available()) throw new Error(FAILURE_TEXT.store)
    // A sign-in left open in the browser gives way to this one.
    this.pending?.close()
    const { verifier, challenge } = pkcePair(this.deps.random)
    const state = randomState(this.deps.random)
    const loopback = await this.deps.listen(state)
    this.pending = loopback
    try {
      await this.deps.openExternal(authUrl({ clientId: client.clientId, redirectUri: loopback.redirectUri, challenge, state }))
      const code = await loopback.code
      const tokens = await exchangeCode(this.deps.fetch, client, { code, verifier, redirectUri: loopback.redirectUri }, this.now())
      this.deps.store.write({ ...tokens, clientId: client.clientId })
      this.forget()
      let items: Record<string, unknown>[]
      try {
        items = await this.calendars(true)
      } catch (error) {
        // 403 on the first read: the Calendar API is not on in the user's Cloud project. The tokens
        // just saved are dropped, so the account is not shown as connected with no calendars.
        if (error instanceof GoogleHttpError && error.status === 403) {
          this.deps.store.clear()
          this.forget()
          if (tokens.refreshToken) await revoke(this.deps.fetch, tokens.refreshToken)
          throw new Error(FAILURE_TEXT.apiOff)
        }
        throw error
      }
      // The account's own calendar has the account's address for its id.
      const email = items.find((item) => item['primary'] === true)?.['id']
      if (typeof email === 'string') this.deps.store.write({ ...tokens, clientId: client.clientId, email: email.slice(0, 300) })
      this.deps.onChange?.()
      return this.status()
    } catch (error) {
      if (error instanceof OAuthError) throw new Error(FAILURE_TEXT[error.reason])
      if (error instanceof OfflineError) throw new Error(FAILURE_TEXT.offline)
      throw error
    } finally {
      loopback.close()
      if (this.pending === loopback) this.pending = null
    }
  }

  async disconnect(): Promise<GoogleStatus> {
    this.pending?.close()
    let saved: Saved | null = null
    try {
      saved = this.deps.store.read()
    } catch {
      // Unreadable: forgotten below all the same.
    }
    this.deps.store.clear()
    this.forget()
    if (saved?.refreshToken) await revoke(this.deps.fetch, saved.refreshToken)
    this.deps.onChange?.()
    return this.status()
  }

  /** The events of the shown calendars in the days `from` to `to`. Offline: what was read before. */
  async events(rawFrom: unknown, rawTo: unknown, force = false): Promise<GoogleEvents> {
    const from = localMidnight(rawFrom)
    const last = localMidnight(rawTo)
    if (from === null || last === null || last < from || last - from > GOOGLE_LIMITS.agendaDays * DAY_MS) throw new Error('Dias inválidos')
    const range = { from: rawFrom as string, to: rawTo as string }
    // Local days are 23 to 25 hours long: the next midnight is found, not added.
    const end = new Date(last + 26 * 3_600_000)
    const to = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
    const saved = this.saved()
    if (!saved || saved.expired) return { ...range, events: [], offline: false }
    let items: Record<string, unknown>[]
    try {
      items = await this.calendars(force)
    } catch (error) {
      if (error instanceof NotConnected) return { ...range, events: [], offline: false }
      throw error
    }
    const hidden = this.hidden()
    const ids = items
      .map((item) => item['id'])
      .filter((id): id is string => typeof id === 'string' && !hidden.has(id) && id.length <= GOOGLE_LIMITS.calendarId)
    let offline = this.offline
    const lists = await Promise.all(
      ids.map(async (id): Promise<BriefingEvent[]> => {
        const key = `${id}|${range.from}|${range.to}`
        const cached = this.eventCache.get(key)
        if (cached && !force && this.now() - cached.at < EVENTS_TTL) return cached.events
        try {
          const raw = await listEvents(this.get, id, from, to)
          const events = raw.map((item) => mapEvent(item, id)).filter((event): event is BriefingEvent => !!event)
          this.remember(key, events)
          return events
        } catch (error) {
          if (error instanceof OfflineError) {
            offline = true
            return cached?.events ?? []
          }
          if (!(error instanceof NotConnected)) console.error('[google] the events of a calendar could not be read', error)
          return cached?.events ?? []
        }
      })
    )
    this.offline = offline
    const events = lists.flat().sort((a, b) => a.start - b.start || a.end - b.end || a.title.localeCompare(b.title))
    return { ...range, events, offline }
  }

  private remember(key: string, events: BriefingEvent[]): void {
    this.eventCache.delete(key)
    this.eventCache.set(key, { events, at: this.now() })
    while (this.eventCache.size > CACHE_CAP) {
      const oldest = this.eventCache.keys().next()
      if (oldest.done) break
      this.eventCache.delete(oldest.value)
    }
  }
}
