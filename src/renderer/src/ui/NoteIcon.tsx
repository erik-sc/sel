import { memo } from 'react'
import type { CSSProperties, JSX, ReactNode } from 'react'
import { identicon } from './identicon'

/**
 * A note's icon: the identicon of its id (./identicon.ts) on a rounded tile. Every page and
 * database has one; it is not chosen by hand, and an icon stored by older versions is not drawn.
 */
export const NoteIcon = memo(function NoteIcon({ id, size = 22 }: { id: string; size?: number }): JSX.Element {
  const icon = identicon(id)
  const squares: JSX.Element[] = []
  icon.cells.forEach((row, y) => {
    row.forEach((on, x) => {
      if (on) squares.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />)
    })
  })
  const glyph = Math.round(size * 0.62)
  return (
    <span className="note-icon" style={{ width: size, height: size, background: icon.background } as CSSProperties} aria-hidden="true">
      <svg width={glyph} height={glyph} viewBox="0 0 5 5" fill={icon.color} shapeRendering="crispEdges">
        {squares}
      </svg>
    </span>
  )
})

/** The tinted tile of a built-in place (Today, Calendar): a glyph in a pastel colour. */
function PlaceIcon({ tint, size, children }: { tint: string; size: number; children: ReactNode }): JSX.Element {
  return (
    <span
      className="note-icon is-place"
      style={{
        width: size,
        height: size,
        background: `color-mix(in srgb, ${tint} 24%, var(--sheet))`,
        color: `color-mix(in srgb, ${tint} 55%, var(--text))`
      }}
      aria-hidden="true"
    >
      {children}
    </span>
  )
}

/** Today: a calendar page. */
export function TodayIcon({ size = 22 }: { size?: number }): JSX.Element {
  const glyph = Math.round(size * 0.68)
  return (
    <PlaceIcon tint="var(--c-red)" size={size}>
      <svg width={glyph} height={glyph} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8}>
        <rect x="2" y="3" width="12" height="11" rx="2" />
        <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
      </svg>
    </PlaceIcon>
  )
}

/** Calendar: a grid of dots. */
export function CalendarIcon({ size = 22 }: { size?: number }): JSX.Element {
  const glyph = Math.round(size * 0.68)
  return (
    <PlaceIcon tint="var(--c-blue)" size={size}>
      <svg width={glyph} height={glyph} viewBox="0 0 16 16" fill="currentColor">
        <circle cx="3.5" cy="4" r="1.3" />
        <circle cx="8" cy="4" r="1.3" />
        <circle cx="12.5" cy="4" r="1.3" />
        <circle cx="3.5" cy="8.5" r="1.3" />
        <circle cx="8" cy="8.5" r="1.3" />
        <circle cx="12.5" cy="8.5" r="1.3" />
        <circle cx="3.5" cy="13" r="1.3" />
        <circle cx="8" cy="13" r="1.3" />
      </svg>
    </PlaceIcon>
  )
}
