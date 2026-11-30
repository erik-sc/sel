import type { ReactNode } from 'react'

/** The tab strip and the top bar. */
export function MainBars({ children }: { children: ReactNode }) {
  return <div className="main-bars">{children}</div>
}
