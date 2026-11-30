import { playSound } from '@/sound/player'
import type { Block } from '@shared/types'
import { plainText, toRichText } from '@shared/richtext'
import { isSystemBlock } from '@shared/system'
import { applyOps, getBlock, newId, putBlocks, refreshBlocks } from '@/store/blocks'
import { notifyError, toast } from '@/ui/toast'
import { openPage } from '@/store/tabs'
import { ROOT, loadTreeChildren, refreshTree, useTree } from '@/store/tree'
import { setExpanded } from '@/store/ui'

export function pageTitle(block: Block | undefined | null): string {
  return plainText(block?.props.title) || 'Sem título'
}

/**
 * Handler for a failure the user should hear about: logs the detail and shows
 * "Não foi possível <ação>." as a notification.
 */
export function reportError(action: string) {
  return (error: unknown): void => notifyError(`Não foi possível ${action}.`, error)
}

/** Handler for a failed background refresh: the next change event retries, so the console is enough. */
export function logError(action: string) {
  return (error: unknown): void => console.error(`${action} failed`, error)
}

/** Creates an empty page (at the workspace root when parentId is null) and opens it. */
export async function createPage(parentId: string | null, opts: { open?: boolean; newTab?: boolean } = {}): Promise<string> {
  playSound('add')
  const id = newId()
  const done = applyOps([{ op: 'create', input: { id, type: 'page', parentId, props: {} } }])
  if (parentId) setExpanded(parentId, true)
  if (opts.open !== false) openPage(id, { newTab: opts.newTab })
  try {
    await done
  } finally {
    await (parentId ? loadTreeChildren(parentId) : refreshTree()).catch(logError('tree refresh'))
  }
  return id
}

export async function renamePage(id: string, title: string): Promise<void> {
  const block = getBlock(id)
  if (!block || plainText(block.props.title) === title) return
  await applyOps([{ op: 'update', id, patch: { props: { title: toRichText(title) } } }])
}

export async function toggleFavorite(id: string): Promise<void> {
  const block = getBlock(id)
  if (!block) return
  await applyOps([{ op: 'update', id, patch: { props: { favorite: block.props.favorite ? null : true } } }])
  await refreshTree()
}

export async function toggleFullWidth(id: string): Promise<void> {
  const block = getBlock(id)
  if (!block) return
  await applyOps([{ op: 'update', id, patch: { props: { fullWidth: block.props.fullWidth ? null : true } } }])
}

export async function trashPage(id: string): Promise<void> {
  playSound('delete')
  await applyOps([{ op: 'delete', id }])
  // The backend decides what happens to the parent's content; pick that up.
  const parentId = getBlock(id)?.parentId
  await refreshBlocks(parentId ? [id, parentId] : [id]).catch(logError('refresh'))
  await refreshTree()
}

export async function restorePage(id: string): Promise<void> {
  await window.api.pages.restore(id)
  await refreshBlocks([id])
  const parentId = getBlock(id)?.parentId
  if (parentId) await refreshBlocks([parentId]).catch(logError('refresh'))
  await refreshTree()
}

export async function deletePageForever(id: string): Promise<void> {
  const parentId = getBlock(id)?.parentId
  await window.api.pages.deleteForever(id)
  await refreshBlocks(parentId ? [id, parentId] : [id]).catch(logError('refresh'))
  await refreshTree()
}

export async function duplicatePage(id: string, opts: { open?: boolean } = {}): Promise<Block> {
  const copy = await window.api.pages.duplicate(id)
  putBlocks([copy])
  if (copy.parentId) await refreshBlocks([copy.parentId]).catch(logError('refresh'))
  await refreshTree()
  if (opts.open) openPage(copy.id)
  return copy
}

export async function exportMarkdown(id: string): Promise<void> {
  const result = await window.api.pages.exportMarkdown(id)
  if (result.saved) toast(result.path ? `Exportada para ${result.path}` : 'Nota exportada.', { kind: 'success' })
}

export async function importMarkdown(parentId: string | null): Promise<Block | null> {
  const page = await window.api.pages.importMarkdown(parentId)
  if (!page) return null
  putBlocks([page])
  if (parentId) await refreshBlocks([parentId]).catch(logError('refresh'))
  await refreshTree()
  openPage(page.id)
  return page
}

export function isAncestorOrSelf(ancestorId: string, id: string | null): boolean {
  const seen = new Set<string>()
  let cursor = id
  while (cursor && !seen.has(cursor)) {
    if (cursor === ancestorId) return true
    seen.add(cursor)
    cursor = getBlock(cursor)?.parentId ?? null
  }
  return false
}

export type DropPosition = 'before' | 'after' | 'inside'

/** Where a page sits: its parent (null: the workspace root) and the sibling it follows (null: first). */
export interface PagePlace {
  parentId: string | null
  afterId: string | null
}

/** The siblings of a page in order: its parent's content, or the tree's order at the root. */
function siblingsOf(parentId: string | null, id: string): string[] {
  const parent = getBlock(parentId)
  return parent?.content.includes(id) ? parent.content : (useTree.getState().children[parentId ?? ROOT] ?? [])
}

/** Where `id` is now, to put it back after a move. */
export function placeOf(id: string): PagePlace | null {
  const block = getBlock(id)
  if (!block) return null
  const siblings = siblingsOf(block.parentId, id)
  const index = siblings.indexOf(id)
  return { parentId: block.parentId, afterId: index > 0 ? siblings[index - 1] : null }
}

/**
 * True when a built-in database may live in `parentId` (main's checkSystemHome): the root, or a
 * page with no database and nothing in the trash at or above it, as far as the window knows.
 */
function canHoldSystem(parentId: string | null): boolean {
  if (parentId === null) return true
  const parent = getBlock(parentId)
  if (!parent || parent.type !== 'page') return false
  const seen = new Set<string>()
  let cur: Block | undefined = parent
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    if (cur.type === 'database' || cur.trashedAt !== null) return false
    cur = cur.parentId ? getBlock(cur.parentId) : undefined
  }
  return true
}

/**
 * Sidebar drag & drop: re-parent or reorder `dragId` relative to `targetId` — before or after it
 * among its siblings, or inside it as its last subpage (a link row in it). Never into itself or one
 * of its own subpages. Returns where the page was, or null when nothing moved.
 */
export async function dropPage(dragId: string, targetId: string, position: DropPosition): Promise<PagePlace | null> {
  const target = getBlock(targetId)
  const dragged = getBlock(dragId)
  if (!target || !dragged || isAncestorOrSelf(dragId, targetId)) return null
  let parentId: string | null
  let afterId: string | null | undefined
  if (position === 'inside') {
    if (target.type !== 'page') return null
    parentId = targetId
    afterId = undefined
  } else {
    parentId = target.parentId
    if (position === 'after') {
      afterId = targetId
    } else {
      const withoutDragged = siblingsOf(parentId, targetId).filter((s) => s !== dragId)
      const index = withoutDragged.indexOf(targetId)
      afterId = index > 0 ? withoutDragged[index - 1] : null
    }
  }
  // A built-in database lives at the root or in a note (as the main process checks): never in a
  // database, a row or the trash.
  if (isSystemBlock(dragged) && !canHoldSystem(parentId)) return null
  const from = placeOf(dragId)
  if (!from) return null
  // Dropped where it already is: nothing to do.
  if (from.parentId === parentId && afterId === from.afterId) return null
  if (position === 'inside' && from.parentId === parentId) {
    const siblings = siblingsOf(parentId, dragId)
    if (siblings[siblings.length - 1] === dragId) return null
  }
  await applyOps([{ op: 'move', id: dragId, parentId, afterId }])
  if (position === 'inside') setExpanded(targetId, true)
  await refreshTree()
  return from
}

/** "Desfazer" of a sidebar drop: the page goes back where it was. */
export async function movePageBack(id: string, place: PagePlace): Promise<void> {
  if (!getBlock(id)) return
  const after = place.afterId && getBlock(place.afterId) ? place.afterId : null
  await applyOps([{ op: 'move', id, parentId: place.parentId, afterId: after }])
  await refreshTree()
}

/** Moves a page to the end of the workspace root. */
export async function movePageToRoot(dragId: string): Promise<void> {
  if (!getBlock(dragId)) return
  await applyOps([{ op: 'move', id: dragId, parentId: null }])
  await refreshTree()
}
