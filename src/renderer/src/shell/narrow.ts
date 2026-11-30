import { useSyncExternalStore } from 'react'

/** The width below which sel shows one screen at a time, as on a phone (shell.css). */
export const NARROW_QUERY = '(max-width: 700px)'

function query(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY) : null
}

/** Whether the window is narrow now; follows it as the window is resized. */
export function useNarrowWindow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = query()
      list?.addEventListener('change', onChange)
      return () => list?.removeEventListener('change', onChange)
    },
    () => query()?.matches ?? false,
    () => false
  )
}
