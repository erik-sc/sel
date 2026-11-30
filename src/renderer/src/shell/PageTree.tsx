import { playSound } from '@/sound/player'
import { memo, useEffect, useRef, useState } from 'react'
import type { DragEvent, FocusEvent, KeyboardEvent, MouseEvent } from 'react'
import type { Block } from '@shared/types'
import { plainText } from '@shared/richtext'
import { toast } from '@/ui/toast'
import { getBlock, useBlock } from '@/store/blocks'
import { a11yCopy, announce } from '@/a11y/announce'
import { isMenuKeyEcho, keyboardAnchor, moveFocusAmong, takeMenuKey } from '@/a11y/keys'
import { create } from 'zustand'
import { preloadDatabase } from '@/database/lazy'
import { openPage, tabPage, useTabs } from '@/store/tabs'
import { ROOT, loadTreeChildren, useTree } from '@/store/tree'
import { setExpanded, setNarrowView, setRenaming, useUi } from '@/store/ui'
import { IconButton } from '@/ui/Button'
import { Menu } from '@/ui/Menu'
import { Popover, type PopoverAnchor } from '@/ui/Popover'
import { ChevronRight, MoreHorizontal, Plus } from '@/ui/icons'
import {
  createPage,
  dropPage,
  isAncestorOrSelf,
  movePageBack,
  movePageToRoot,
  pageTitle,
  renamePage,
  reportError,
  type DropPosition
} from './actions'
import { usePageTitle } from './linked'
import { PageIcon } from './PageIcon'
import { sidebarPageMenu } from './pageMenu'
import { PrivateLock } from '@/ai/PrivateLock'
import { useSidebarCopy } from './sidebarLayout'

const DRAG_TYPE = 'application/x-sel-page'
/** Left padding of a root row, and how much each level adds, in px. */
const ROW_PADDING = 6
const INDENT = 14
/** Width of the icon slot, which the "No pages inside" note lines up after. */
const LEAD_WIDTH = 46
/** The top and bottom slices of a row that mean "drop before / after" rather than "inside". */
const DROP_EDGE = 0.28

interface DropTarget {
  id: string
  position: DropPosition
}

interface DragState {
  dragId: string | null
  drop: DropTarget | null
}

/*
 * Drag state of the tree (there is one tree per window). A store rather than a context: a
 * row subscribes to the two facts that concern it ("am I being dragged?", "is the drop
 * marker on me?"), so moving the pointer over the tree re-renders two rows, not all of them.
 */
const useDrag = create<DragState>(() => ({ dragId: null, drop: null }))

function setDragId(dragId: string | null): void {
  if (useDrag.getState().dragId !== dragId) useDrag.setState({ dragId })
}

function setDrop(drop: DropTarget | null): void {
  const current = useDrag.getState().drop
  if (current?.id === drop?.id && current?.position === drop?.position) return
  useDrag.setState({ drop })
}

/** The sidebar's two lists of pages: the tree, and Favorites (flat). */
export type TreeScope = 'tree' | 'flat'

interface TreeFocus {
  /** The row of each list that is its one Tab stop (roving tabindex): the one focused last. */
  stop: Record<TreeScope, string | null>
  /** A row moved from the keyboard, to focus again once it is drawn in its new place. */
  pending: string | null
}

const useTreeFocus = create<TreeFocus>(() => ({ stop: { tree: null, flat: null }, pending: null }))

function setStop(scope: TreeScope, id: string | null): void {
  const { stop } = useTreeFocus.getState()
  if (stop[scope] !== id) useTreeFocus.setState({ stop: { ...stop, [scope]: id } })
}

/**
 * The props of a list of rows (`role="tree"`): while none of its rows is the Tab stop (none was
 * focused yet, or that one went away), the list itself is, and hands the focus to the open page's
 * row, or the first.
 */
export function useTreeEntry(scope: TreeScope) {
  const hasStop = useTreeFocus((state) => state.stop[scope] !== null)
  return {
    tabIndex: hasStop ? undefined : 0,
    onFocus: (event: FocusEvent<HTMLElement>): void => {
      if (event.target !== event.currentTarget) return
      const rows = event.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]')
      const row = [...rows].find((r) => r.classList.contains('is-active')) ?? rows[0]
      row?.focus()
    }
  }
}

function RenameInput({ id, initial }: { id: string; initial: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)

  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])

  const finish = (commit: boolean): void => {
    if (done.current) return
    done.current = true
    if (commit && ref.current) void renamePage(id, ref.current.value.trim()).catch(reportError('renomear a nota'))
    setRenaming(null)
  }

  return (
    <input
      ref={ref}
      className="tree-rename"
      defaultValue={initial}
      placeholder="Sem título"
      aria-label="Título da nota"
      onClick={(event) => event.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        event.stopPropagation()
        // Enter and Escape that confirm or cancel an IME composition are not for us.
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter') finish(true)
        else if (event.key === 'Escape') finish(false)
      }}
    />
  )
}

/** What a note is under its name in the narrow list: a database, or when it was last changed. */
function RowSubtitle({ block }: { block: { type: string; updatedAt: number } }) {
  const copy = useSidebarCopy()
  const text =
    block.type === 'database'
      ? copy.database
      : copy.edited(new Date(block.updatedAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', ''))
  return <small className="tree-subtitle">{text}</small>
}

interface PageRowProps {
  id: string
  depth: number
  /** Favourites are shown flat: no nesting, no drag & drop. */
  flat?: boolean
}

export const PageRow = memo(function PageRow({ id, depth, flat }: PageRowProps) {
  const block = useBlock(id)
  // A boolean, so that switching pages re-renders the two rows involved and no other.
  const active = useTabs((state) => tabPage(state.tabs.find((t) => t.id === state.activeId)) === id)
  const expanded = useUi((state) => !flat && !!state.expanded[id])
  const renaming = useUi((state) => !flat && state.renamingId === id)
  const childIds = useTree((state) => state.children[id])
  const dragging = useDrag((state) => !flat && state.dragId === id)
  const dropPosition = useDrag((state) => (!flat && state.drop?.id === id ? state.drop.position : null))
  const [menuAnchor, setMenuAnchor] = useState<PopoverAnchor>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const scope: TreeScope = flat ? 'flat' : 'tree'
  const isStop = useTreeFocus((state) => state.stop[scope] === id)
  const pending = useTreeFocus((state) => !flat && state.pending === id)
  // A linked view goes by its source's title until it is given one of its own.
  const title = usePageTitle(block)

  const expandable = !flat && block?.type === 'page'

  // A row that is the Tab stop and goes away (closed parent, deleted page) gives the stop back to its list.
  useEffect(() => {
    if (!isStop) return
    return () => {
      if (useTreeFocus.getState().stop[scope] === id) setStop(scope, null)
    }
  }, [isStop, scope, id])

  // Moved from the keyboard: the row is drawn again in its new place, and takes the focus back.
  useEffect(() => {
    if (!pending || !rowRef.current) return
    useTreeFocus.setState({ pending: null })
    rowRef.current.focus()
  }, [pending])

  // The notes inside are read even while closed: the disclosure shows only on a note that has some.
  useEffect(() => {
    if (expandable && childIds === undefined) {
      loadTreeChildren(id).catch(expanded ? reportError('carregar as subpáginas') : () => undefined)
    }
  }, [expanded, expandable, childIds, id])

  if (!block || block.trashedAt) return null

  const ownTitle = pageTitle(block)

  const onClick = (event: MouseEvent): void => {
    openPage(id, { newTab: event.ctrlKey || event.metaKey })
    setNarrowView('note')
  }

  const onDragStart = (event: DragEvent): void => {
    event.dataTransfer.setData(DRAG_TYPE, id)
    event.dataTransfer.setData('text/plain', title)
    event.dataTransfer.effectAllowed = 'move'
    setDragId(id)
  }

  const onDragOver = (event: DragEvent<HTMLDivElement>): void => {
    const { dragId } = useDrag.getState()
    if (!dragId) return
    event.stopPropagation()
    if (isAncestorOrSelf(dragId, id)) {
      setDrop(null)
      return
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientY - rect.top) / rect.height
    const canNest = block.type === 'page'
    const position: DropPosition = canNest
      ? ratio < DROP_EDGE
        ? 'before'
        : ratio > 1 - DROP_EDGE
          ? 'after'
          : 'inside'
      : ratio < 0.5
        ? 'before'
        : 'after'
    setDrop({ id, position })
  }

  const onDrop = (event: DragEvent): void => {
    const { dragId, drop: target } = useDrag.getState()
    if (!dragId) return
    event.preventDefault()
    event.stopPropagation()
    setDrop(null)
    setDragId(null)
    if (target?.id !== id) return
    void dropPage(dragId, id, target.position)
      .then((from) => {
        if (!from) return
        playSound('drop')
        const message =
          target.position === 'inside' ? `Agora é subpágina de ${plainText(getBlock(id)?.props.title) || 'Sem título'}` : 'Nota movida'
        toast(message, {
          action: { label: 'Desfazer', run: () => void movePageBack(dragId, from).catch(reportError('mover a nota')) }
        })
      })
      .catch(reportError('mover a nota'))
  }

  /** Alt+Shift+arrows: up or down among its siblings, inside the page above, or out of its parent. */
  const movePage = async (key: string): Promise<void> => {
    const siblings = useTree.getState().children[block.parentId ?? ROOT] ?? []
    const at = siblings.indexOf(id)
    if (at < 0) return
    const copy = a11yCopy()
    let into: string | null = null
    if (key === 'ArrowUp' && at > 0) await dropPage(id, siblings[at - 1], 'before')
    else if (key === 'ArrowDown' && at < siblings.length - 1) await dropPage(id, siblings[at + 1], 'after')
    else if (key === 'ArrowRight' && at > 0 && getBlock(siblings[at - 1])?.type === 'page') {
      into = siblings[at - 1]
      await dropPage(id, into, 'inside')
    } else if (key === 'ArrowLeft' && block.parentId && getBlock(block.parentId)) await dropPage(id, block.parentId, 'after')
    else return
    // Said as it is now, so that a move the tree refused (a built-in database) is not announced.
    const moved = getBlock(id)
    if (!moved) return
    useTreeFocus.setState({ pending: id })
    const parent = moved.parentId ? getBlock(moved.parentId) : undefined
    if (into && moved.parentId === into && parent) announce(copy.pageInside(pageTitle(parent)))
    else {
      const list = useTree.getState().children[moved.parentId ?? ROOT] ?? []
      if (list.includes(id)) announce(copy.pageMoved(list.indexOf(id) + 1, list.length))
    }
  }

  // Rows are operated from the keyboard too; keys typed in a control inside the row are its own.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget || event.nativeEvent.isComposing) return
    const row = event.currentTarget
    const tree = row.closest('[role="tree"]')
    if (takeMenuKey(event)) {
      event.preventDefault()
      setMenuAnchor(keyboardAnchor(row))
    } else if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.key.startsWith('Arrow')) {
      event.preventDefault()
      if (!flat) void movePage(event.key).catch(reportError('mover a nota'))
    } else if (event.altKey || event.ctrlKey || event.metaKey) {
      if (event.key === 'Enter' && !event.altKey) {
        event.preventDefault()
        openPage(id, { newTab: true })
      }
    } else if (tree && moveFocusAmong(tree, '[role="treeitem"]', event.key, 'vertical')) {
      event.preventDefault()
    } else if (event.key === 'ArrowRight' && expandable && expanded) {
      // Already open: to its first page.
      event.preventDefault()
      const group = row.nextElementSibling
      group?.querySelector<HTMLElement>('[role="treeitem"]')?.focus()
    } else if (event.key === 'ArrowLeft' && !(expandable && expanded)) {
      // Closed, or nothing inside: to the page it is in.
      const parent = row.parentElement?.closest('[role="group"]')?.previousElementSibling
      if (parent instanceof HTMLElement) {
        event.preventDefault()
        parent.focus()
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPage(id, { newTab: event.ctrlKey || event.metaKey })
    } else if (event.key === 'ArrowRight' && expandable && !expanded) {
      event.preventDefault()
      setExpanded(id, true)
    } else if (event.key === 'ArrowLeft' && expandable && expanded) {
      event.preventDefault()
      setExpanded(id, false)
    } else if (event.key === 'F2' && !flat) {
      event.preventDefault()
      setRenaming(id)
    }
  }

  const classes = ['tree-row']
  if (active) classes.push('is-active')
  if (menuAnchor) classes.push('is-menu-open')
  if (expandable) classes.push('is-expandable')
  if (dropPosition) classes.push(`is-drop-${dropPosition}`)
  if (dragging) classes.push('is-dragging')

  return (
    <>
      <div
        className={classes.join(' ')}
        role="treeitem"
        aria-selected={active}
        aria-expanded={expandable ? expanded : undefined}
        aria-level={flat ? undefined : depth + 1}
        style={{ paddingLeft: ROW_PADDING + depth * INDENT }}
        draggable={!flat && !renaming}
        ref={rowRef}
        tabIndex={isStop ? 0 : -1}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          if (event.target === event.currentTarget) setStop(scope, id)
        }}
        // A database is about to be opened: have its code ready.
        onPointerEnter={block.type === 'database' ? preloadDatabase : undefined}
        onAuxClick={(event) => {
          if (event.button === 1) openPage(id, { newTab: true })
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          // After the Menu key, which opened the menu already, Windows sends this too.
          if (!isMenuKeyEcho()) setMenuAnchor({ x: event.clientX, y: event.clientY })
        }}
        onDragStart={flat ? undefined : onDragStart}
        onDragEnd={() => {
          setDragId(null)
          setDrop(null)
        }}
        onDragOver={flat ? undefined : onDragOver}
        onDrop={flat ? undefined : onDrop}
      >
        {/* The disclosure triangle, for the pointer: the keyboard opens and closes with Right and Left. */}
        <span className="tree-disc">
          {expandable && (
            <button
              type="button"
              className={`tree-toggle${expanded ? ' is-open' : ''}${childIds?.length === 0 ? ' is-empty' : ''}`}
              tabIndex={-1}
              aria-label={expanded ? 'Recolher' : 'Expandir'}
              onClick={(event) => {
                event.stopPropagation()
                setExpanded(id, !expanded)
              }}
            >
              <ChevronRight size={12} />
            </button>
          )}
        </span>
        <span className="tree-lead">
          <PageIcon block={block} />
        </span>
        {renaming ? (
          <RenameInput id={id} initial={ownTitle === 'Sem título' ? '' : ownTitle} />
        ) : (
          <span className="tree-text">
            <span className="tree-title">{title}</span>
            {/* Only shown on a narrow window, where the list is a grouped list as on iOS. */}
            <RowSubtitle block={block} />
          </span>
        )}
        {!renaming && <PrivateLock id={id} />}
        {!renaming && (
          <span className="tree-actions" onClick={(event) => event.stopPropagation()}>
            <IconButton
              ref={moreRef}
              size="small"
              label="Renomear, duplicar, apagar…"
              // The row's menu is the Menu key (or Shift+F10) from the keyboard: one Tab stop per tree.
              tabIndex={-1}
              aria-haspopup="menu"
              aria-expanded={!!menuAnchor}
              onClick={() => setMenuAnchor(menuAnchor ? null : moreRef.current)}
            >
              <MoreHorizontal />
            </IconButton>
            {block.type === 'page' && (
              <IconButton
                size="small"
                label="Adicionar uma subpágina"
                tabIndex={-1}
                onClick={() => void createPage(id).catch(reportError('criar a nota'))}
              >
                <Plus />
              </IconButton>
            )}
          </span>
        )}
      </div>
      {menuAnchor && (
        <Popover open anchor={menuAnchor} role="none" onClose={() => setMenuAnchor(null)}>
          <Menu items={sidebarPageMenu(block)} onClose={() => setMenuAnchor(null)} autoFocus />
        </Popover>
      )}
      {expanded && expandable && (
        <div role="group">
          {childIds === undefined ? null : childIds.length === 0 ? (
            <div className="tree-empty" style={{ paddingLeft: ROW_PADDING + (depth + 1) * INDENT + LEAD_WIDTH }}>
              Nenhuma subpágina
            </div>
          ) : (
            childIds.map((childId) => <PageRow key={childId} id={childId} depth={depth + 1} />)
          )}
        </div>
      )}
    </>
  )
})

/** The workspace page tree with drag & drop reordering / re-parenting. */
/** The pages to open in the tree so that a note shows: those above it (a database above a row does not open). */
export function ancestorsToOpen(ancestors: readonly Pick<Block, 'id' | 'type'>[]): string[] {
  return ancestors.filter((block) => block.type === 'page').map((block) => block.id)
}

/** Opening a note opens the notes above it in the tree, so that it shows there (as in Notes). */
function useRevealActive(): void {
  const pageId = useTabs((state) => tabPage(state.tabs.find((t) => t.id === state.activeId)))
  useEffect(() => {
    // Screens (Hoje, Calendário) have routes, not block ids.
    if (!pageId || pageId.startsWith('_')) return
    let alive = true
    window.api.pages
      .ancestors(pageId)
      .then((ancestors) => {
        if (alive) for (const id of ancestorsToOpen(ancestors)) setExpanded(id, true)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [pageId])
}

export function PageTree() {
  useRevealActive()
  const rootIds = useTree((state) => state.children[ROOT])
  const loaded = useTree((state) => state.loaded)
  // A drop target with the ROOT id means "append to the workspace root".
  const rootDrop = useDrag((state) => state.drop?.id === ROOT)
  const entry = useTreeEntry('tree')

  return (
    <div
      className={rootDrop ? 'tree is-drop-root' : 'tree'}
      role="tree"
      aria-label="Notas"
      {...entry}
      onDragOver={(event) => {
        // Only reached when not over a row (rows stop propagation).
        if (!useDrag.getState().dragId) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setDrop({ id: ROOT, position: 'inside' })
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(null)
      }}
      onDrop={(event) => {
        const id = useDrag.getState().dragId
        if (!id) return
        event.preventDefault()
        setDragId(null)
        setDrop(null)
        playSound('drop')
        void movePageToRoot(id).catch(reportError('mover a nota'))
      }}
    >
      {(rootIds ?? []).map((id) => (
        <PageRow key={id} id={id} depth={0} />
      ))}
      {loaded && rootIds?.length === 0 && <div className="tree-empty tree-empty-root">Nenhuma nota</div>}
      <div className="tree-tail" />
    </div>
  )
}
