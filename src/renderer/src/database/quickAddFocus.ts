// Asks the "Novo item" line of a database for the caret (the "Nova tarefa…" command does, for
// Tasks). A request made before the note is on screen is served once the line mounts.
import { create } from 'zustand'

interface QuickAddFocus {
  /** The database asked for, and a counter so that asking twice asks twice. */
  databaseId: string | null
  serial: number
}

export const useQuickAddFocus = create<QuickAddFocus>(() => ({ databaseId: null, serial: 0 }))

export function requestQuickAdd(databaseId: string): void {
  useQuickAddFocus.setState((state) => ({ databaseId, serial: state.serial + 1 }))
}

/** Served: the next line of the same database that mounts does not take the caret again. */
export function quickAddServed(serial: number): void {
  if (useQuickAddFocus.getState().serial === serial) useQuickAddFocus.setState({ databaseId: null })
}
