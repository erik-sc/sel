// What a subpage's link row says under its title, as the POC's link row does: how many subpages
// it holds, else the start of what it says, else that it is empty. Pure.
import { plainText } from '@shared/richtext'
import type { Block } from '@shared/types'

/** How many characters of the text the subtitle shows at most (the row ellipsizes the rest). */
const PREVIEW_MAX = 120

/** The subtitle of the link row of a subpage whose direct children are `children` (undefined while not loaded). */
export function pageLinkSubtitle(children: readonly (Block | undefined)[]): string {
  const live = children.filter((child): child is Block => !!child && !child.trashedAt)
  const subpages = live.filter((child) => child.type === 'page' || child.type === 'database').length
  if (subpages > 0) return subpages === 1 ? '1 subpágina' : `${subpages} subpáginas`
  for (const child of live) {
    const text = plainText(child.props.title ?? [])
      .replace(/\s+/g, ' ')
      .trim()
    if (text) return text.slice(0, PREVIEW_MAX)
  }
  return children.length > live.length && live.length === 0 && children.some((child) => child === undefined) ? '' : 'Nota vazia'
}
