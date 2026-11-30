// The routes of the built-in screens: what a tab holds instead of a page id when it shows one. No
// block can have one (block ids are uuids). A leaf: it imports nothing, so the tabs store
// (store/tabs.ts) and every feature can use it. A screen adds its route here, one line; its
// descriptor goes in ./screens.ts.

/** The Today screen (see briefing/route.ts). */
export const TODAY_ROUTE = '_today'
/** The calendar screen, likewise. */
export const CALENDAR_ROUTE = '_calendar'
/** The Tasks screen until 1.0.0: a tab that still holds it shows the note "Tarefas" (store/tabs.ts). */
export const OLD_TASKS_ROUTE = '_tasks'
