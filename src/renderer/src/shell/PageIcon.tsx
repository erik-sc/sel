import type { Block } from '@shared/types'
import { ArrowUpRight } from '@/ui/icons'
import { NoteIcon } from '@/ui/NoteIcon'
import { sourceIdOf } from './linked'

/**
 * A page's or database's icon: the identicon of its id (see ui/identicon.ts). Since 1.0.0 an
 * icon is never chosen: one stored by an older version is kept in the data but not drawn. A
 * linked view wears its source's identicon with a small arrow, so that it reads as a view of a
 * database rather than as the database.
 */
export function PageIcon({ block, size = 16 }: { block: Block | undefined | null; size?: number }) {
  if (!block) return <span className="note-icon is-empty" style={{ width: size + 2, height: size + 2 }} aria-hidden="true" />
  const source = sourceIdOf(block)
  const tile = size + 4
  if (source === null) return <NoteIcon id={block.id} size={tile} />
  return (
    <span className="page-icon is-linked" style={{ width: tile, height: tile }}>
      <NoteIcon id={source} size={tile} />
      <ArrowUpRight className="page-icon-link" size={Math.round(size / 2)} />
    </span>
  )
}
