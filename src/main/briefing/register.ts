import type { Briefing, BriefingEvent } from '../../shared/briefing'
import type { Repository } from '../db/repository'
import type { Handlers } from '../invoke'
import type { CalendarSync } from '../sync/format'
import type { BriefingBridge } from './index'
import { defineFeature, type Registered } from '../feature'

/**
 * The `briefing:*` channels. This file is all of the briefing that loads at start-up: the
 * rest (the calendar reader, the parser, the bundled phrases) is imported when a window first
 * asks. Every handler is registered by ../ipc.ts behind its wrapper, which checks the sender and
 * reduces failures to safe messages, and every argument is validated by the service before it is used.
 */

export interface BriefingIpcContext {
  repo: Repository
  /** A calendar was connected, changed or removed here: sync carries it (to an encrypted repository only). */
  onCalendarsChanged?: () => void
}

export interface BriefingAccess {
  /** The briefing from what is stored: no calendar is read for it. */
  stored(): Promise<Briefing>
  /** The calendars for sync. Loads the briefing, so it is asked for only by an encrypted repository. */
  calendarSync(): Promise<CalendarSync>
  /** Stored events overlapping [from, to), for the alarms; a calendar that is due is read in the background. */
  upcoming(from: number, to: number): Promise<BriefingEvent[]>
  /** One stored occurrence of an event, by UID and start; nothing is read for it. */
  occurrence(uid: string, start: number): Promise<BriefingEvent | null>
}

export function registerBriefingIpc({ repo, onCalendarsChanged }: BriefingIpcContext): BriefingAccess & { handlers: Handlers<'briefing'> } {
  let bridge: BriefingBridge | null = null
  const briefing = async (): Promise<BriefingBridge> => (bridge ??= new (await import('./index')).BriefingBridge(repo))

  const handlers: Handlers<'briefing'> = {
    'briefing:get': async ([force]) => (await briefing()).service.get(force === true),
    'briefing:agenda': async ([from, to, force]) => (await briefing()).service.agenda(from, to, force === true),
    'briefing:anotherPhrase': async () => (await briefing()).service.anotherPhrase(),
    'briefing:completeTask': async ([id]) => (await briefing()).service.completeTask(id),
    'briefing:undoCompleteTask': async ([token]) => (await briefing()).service.undoCompleteTask(token),
    'briefing:ensurePhrasesDatabase': async () => (await briefing()).service.ensurePhrasesDatabase(),
    'briefing:addPhrase': async ([id]) => (await briefing()).service.addPhrase(id),
    'briefing:databases': async () => (await briefing()).service.databases(),

    // Calendars. An address comes in through `add` and never goes out again.
    'briefing:calendars.list': async () => (await briefing()).service.listCalendars(),
    'briefing:calendars.add': async ([input]) => {
      const b = await briefing()
      const calendar = b.service.addCalendar(input)
      // Read it right away; the windows hear when it has answered.
      void b.service.get(false).catch(() => undefined)
      b.changed()
      onCalendarsChanged?.()
      return calendar
    },
    'briefing:calendars.update': async ([id, patch]) => {
      const b = await briefing()
      const calendar = b.service.updateCalendar(id, patch)
      b.changed()
      onCalendarsChanged?.()
      return calendar
    },
    'briefing:calendars.remove': async ([id]) => {
      const b = await briefing()
      b.service.removeCalendar(id)
      b.changed()
      onCalendarsChanged?.()
    },
    'briefing:calendars.test': async ([id]) => (await briefing()).service.testCalendar(id)
  }

  return {
    handlers,
    stored: async () => (await briefing()).service.build(),
    calendarSync: async () => (await briefing()).calendarSync,
    upcoming: async (from, to) => (await briefing()).service.upcoming(from, to),
    occurrence: async (uid, start) => (await briefing()).service.occurrence(uid, start)
  }
}

/** The briefing's main side: Today's calendars, tasks and phrase. Calendars sync. */
export const briefingFeature = defineFeature({
  namespace: 'briefing',
  register: (ctx): BriefingAccess & Registered<'briefing'> =>
    registerBriefingIpc({
      repo: ctx.repo,
      // Calendars are synced (into an encrypted repository only): a change here is one to upload.
      onCalendarsChanged: () => ctx.noteLocalChange()
    })
})
