/**
 * Google Calendar, read-only (1.0.0): the shapes shared by the main process, which signs in with
 * OAuth 2.0 for installed apps and reads the calendars, and the renderer, which shows them. The
 * tokens never leave the main process; nothing here carries one.
 *
 * Pure: free of Electron and the DOM.
 */
import type { BriefingEvent } from './briefing'
import type { InvokeChannels } from './ipc'
import type { SettingsSpec } from './settings'

/** A calendar of the connected account. */
export interface GoogleCalendar {
  id: string
  name: string
  /** Google's colour, softened to the pastel palette: `#rrggbb`. */
  color: string
  /** The account's own calendar (its id is the account's e-mail). */
  primary: boolean
  /** Shown in the Calendar (not in `calendar.hidden`). */
  shown: boolean
}

/**
 * Where the connection stands: no OAuth client typed in Ajustes yet, not connected, connected, or
 * connected once but Google no longer accepts the sign-in (revoked, or 7 days old in Testing).
 */
export type GoogleState = 'unconfigured' | 'disconnected' | 'connected' | 'expired'

export interface GoogleStatus {
  state: GoogleState
  /** The account's e-mail, when connected (or expired). */
  email?: string
  calendars: GoogleCalendar[]
  /** The last attempt to reach Google failed for want of a network: what is shown is what was read before. */
  offline: boolean
  /** False where the system has no safe place for the sign-in (Linux without a keyring): connecting is refused. */
  canStore: boolean
}

/** The events of the shown calendars in a span of days. */
export interface GoogleEvents {
  /** `YYYY-MM-DD`, both included. */
  from: string
  to: string
  /** `calendarId` is the Google calendar's id. */
  events: BriefingEvent[]
  /** Google could not be reached: these are the events read before, if any. */
  offline: boolean
}

export interface GoogleApi {
  status(): Promise<GoogleStatus>
  /**
   * Opens Google's sign-in in the system browser and waits (five minutes at most) for the answer
   * on a loopback address. Resolves with the new status; rejects with a message in words.
   */
  connect(): Promise<GoogleStatus>
  /** Forgets the sign-in on this computer (and tells Google to revoke it, when it can). */
  disconnect(): Promise<GoogleStatus>
  /** The events of the days `from` to `to` (`YYYY-MM-DD`, both included). `force` reads Google again. */
  events(from: string, to: string, force?: boolean): Promise<GoogleEvents>
  /** `google:changed`: connected, disconnected, calendars shown or hidden, events read again. */
  onChanged(listener: () => void): () => void
}

export const GOOGLE_CHANGED = 'google:changed'

/** The invoke channels of `api.google` (see `INVOKE` in ./api.ts). */
export const GOOGLE_INVOKE = {
  'google:status': true,
  'google:connect': true,
  'google:disconnect': true,
  'google:events': true
} as const satisfies Record<InvokeChannels<{ google: GoogleApi }>, true>

// ---- settings ---------------------------------------------------------------

/** The OAuth client Érik creates in Google Cloud (type "Desktop app"). Local: never synced, never committed. */
export const GOOGLE_CLIENT_ID_KEY = 'google.clientId'
export const GOOGLE_CLIENT_SECRET_KEY = 'google.clientSecret'
/** Calendars hidden from the Calendar: Google calendar ids, and `sel` for "Tarefas do Sel". Local. */
export const CALENDAR_HIDDEN_KEY = 'calendar.hidden'
/** The id of sel's own rows among the calendars. */
export const SEL_CALENDAR_ID = 'sel'

export const GOOGLE_LIMITS = { clientId: 200, secret: 200, hidden: 300, calendarId: 300, agendaDays: 62 } as const

/** The value a Google setting accepts from a renderer, or undefined when it does not. */
export function cleanGoogleSetting(key: string, value: unknown): unknown {
  switch (key) {
    case GOOGLE_CLIENT_ID_KEY: {
      if (typeof value !== 'string') return undefined
      const id = value.trim()
      return id.length <= GOOGLE_LIMITS.clientId && /^[A-Za-z0-9._-]*$/.test(id) ? id : undefined
    }
    case GOOGLE_CLIENT_SECRET_KEY: {
      if (typeof value !== 'string') return undefined
      const secret = value.trim()
      return secret.length <= GOOGLE_LIMITS.secret && /^[\x21-\x7e]*$/.test(secret) ? secret : undefined
    }
    case CALENDAR_HIDDEN_KEY:
      if (!Array.isArray(value) || value.length > GOOGLE_LIMITS.hidden) return undefined
      return value.every((id) => typeof id === 'string' && id.length > 0 && id.length <= GOOGLE_LIMITS.calendarId)
        ? [...new Set(value as string[])]
        : undefined
    default:
      return undefined
  }
}

/** The ids hidden in the Calendar, from what is stored (anything else: none). */
export function hiddenCalendars(value: unknown): Set<string> {
  const clean = cleanGoogleSetting(CALENDAR_HIDDEN_KEY, value)
  return new Set(Array.isArray(clean) ? (clean as string[]) : [])
}

/** Written in Ajustes → Calendário. None of them syncs: each computer connects on its own. */
export const GOOGLE_SETTINGS: SettingsSpec = {
  keys: [GOOGLE_CLIENT_ID_KEY, GOOGLE_CLIENT_SECRET_KEY, CALENDAR_HIDDEN_KEY],
  clean: cleanGoogleSetting
}
