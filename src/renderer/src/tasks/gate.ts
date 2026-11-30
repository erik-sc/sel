// The always-loaded part of Tasks. Since 1.0.0 there is no Tasks screen: Tasks is the note
// "Tarefas", which holds the built-in Tasks database (main/data/notepad.ts). Its quick add is the
// "Novo item" line of the database's list view (database/QuickAddRow.tsx).
import { TASKS_DATABASE_ID, TASKS_NOTE_ID } from '@shared/tasks'
import { requestQuickAdd } from '@/database/quickAddFocus'
import { getBlock } from '@/store/blocks'
import { openPage } from '@/store/tabs'

/** Which tasks a list holds: the lists the Tasks screen had, which the task panel and the calendar still read. */
export type TaskListKey =
  | { kind: 'inbox' | 'refine' | 'today' | 'upcoming' | 'completed' }
  | { kind: 'project' | 'label'; id: string }
  | { kind: 'view'; id: string }

/** True in the small window the system-wide quick-add shortcut opens (`?quickadd=1`, see main/tasks/window.ts). */
export function isQuickAddWindow(): boolean {
  return new URLSearchParams(window.location.search).get('quickadd') === '1'
}

/** Opens the note "Tarefas" (or the Tasks database itself, when that note was deleted). */
export function openTasks(): void {
  const note = getBlock(TASKS_NOTE_ID)
  const tasks = getBlock(TASKS_DATABASE_ID)
  openPage(note && !note.trashedAt ? TASKS_NOTE_ID : tasks && tasks.parentId === null ? TASKS_DATABASE_ID : TASKS_NOTE_ID)
}

/** Opens Tasks with the caret in its "Novo item" line. */
export function addTask(): void {
  openTasks()
  requestQuickAdd(TASKS_DATABASE_ID)
}
