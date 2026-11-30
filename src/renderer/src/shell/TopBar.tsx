import { Fragment, memo, useEffect, useRef, useState } from 'react'
import { fetchBlocks, useBlock } from '@/store/blocks'
import { canGoBack, canGoForward, goBack, goForward, openPage, tabPage, useActiveTab } from '@/store/tabs'
import { IconButton } from '@/ui/Button'
import { Menu } from '@/ui/Menu'
import { Popover } from '@/ui/Popover'
import { ChevronLeft, ChevronRight, MoreHorizontal, Star, StarFilled } from '@/ui/icons'
import { logError, reportError, toggleFavorite } from './actions'
import { usePageTitle } from './linked'
import { PageIcon } from './PageIcon'
import { topBarPageMenu } from './pageMenu'
import { WordCount } from './WordCount'
import { setNarrowView, toggleSidebar, useUi } from '@/store/ui'
import { useSidebarCopy } from './sidebarLayout'

/** Where an open note puts its toolbar (editor/NoteToolbar.tsx), at the right of the top bar. */
export const NOTE_TOOLS_ID = 'note-tools'

function Crumb({ id, current }: { id: string; current?: boolean }) {
  const block = useBlock(id)
  const title = usePageTitle(block)
  if (!block) return <span className="crumb is-placeholder">…</span>
  return (
    <button
      type="button"
      className={current ? 'crumb is-current' : 'crumb'}
      onClick={(event) => {
        if (!current || event.ctrlKey || event.metaKey) {
          openPage(id, { newTab: event.ctrlKey || event.metaKey })
        }
      }}
      onAuxClick={(event) => {
        if (event.button === 1) openPage(id, { newTab: true })
      }}
    >
      <PageIcon block={block} size={14} />
      <span className="crumb-title">{title}</span>
    </button>
  )
}

/**
 * "Notas", the first crumb: the list of notes. On a narrow window it goes back to the list; on a
 * wide one it shows the sidebar (if it was hidden) and puts the focus in the tree.
 */
function NotesCrumb() {
  return (
    <button
      type="button"
      className="crumb is-root"
      onClick={() => {
        setNarrowView('list')
        if (useUi.getState().sidebarCollapsed) toggleSidebar()
        requestAnimationFrame(() => document.querySelector<HTMLElement>('.tree[role="tree"]')?.focus())
      }}
    >
      <span className="crumb-title">Notas</span>
    </button>
  )
}

/** Ancestors shown in full before the middle of the trail collapses. */
const MAX_VISIBLE_ANCESTORS = 3

function Breadcrumb({ pageId }: { pageId: string }) {
  const block = useBlock(pageId)
  const parentId = block?.parentId
  const [trail, setTrail] = useState<{ pageId: string; ids: string[] }>({ pageId, ids: [] })
  const [hiddenAnchor, setHiddenAnchor] = useState<HTMLElement | null>(null)

  useEffect(() => {
    let alive = true
    fetchBlocks(() => window.api.pages.ancestors(pageId))
      .then((ancestors) => {
        if (alive) setTrail({ pageId, ids: ancestors.map((a) => a.id) })
      })
      .catch(logError('ancestors'))
    return () => {
      alive = false
    }
  }, [pageId, parentId])

  const ids = trail.pageId === pageId ? trail.ids : []
  // Long trails keep the root and the direct parent; the middle collapses into "…".
  const long = ids.length > MAX_VISIBLE_ANCESTORS
  const head = long ? ids.slice(0, 1) : ids
  const hidden = long ? ids.slice(1, -1) : []
  const tail = long ? ids.slice(-1) : []

  return (
    <nav className="breadcrumb" aria-label="Caminho">
      <NotesCrumb />
      <span className="crumb-sep">/</span>
      {head.map((id) => (
        <Fragment key={id}>
          <Crumb id={id} />
          <span className="crumb-sep">/</span>
        </Fragment>
      ))}
      {hidden.length > 0 && (
        <>
          <button
            type="button"
            className="crumb is-more"
            aria-label="Mostrar as notas escondidas"
            aria-haspopup="dialog"
            aria-expanded={!!hiddenAnchor}
            onClick={(event) => setHiddenAnchor(hiddenAnchor ? null : event.currentTarget)}
          >
            …
          </button>
          <span className="crumb-sep">/</span>
          <Popover open={!!hiddenAnchor} anchor={hiddenAnchor} label="Notas acima" onClose={() => setHiddenAnchor(null)}>
            <div className="crumb-menu" onClick={() => setHiddenAnchor(null)}>
              {hidden.map((id) => (
                <Crumb key={id} id={id} />
              ))}
            </div>
          </Popover>
        </>
      )}
      {tail.map((id) => (
        <Fragment key={id}>
          <Crumb id={id} />
          <span className="crumb-sep">/</span>
        </Fragment>
      ))}
      <Crumb id={pageId} current />
    </nav>
  )
}

// Memoised: the shell re-renders on every frame of a sidebar resize; its panels need not.
export const TopBar = memo(function TopBar() {
  const tab = useActiveTab()
  const pageId = tabPage(tab)
  const block = useBlock(pageId)
  const moreRef = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const isPage = !!block && (block.type === 'page' || block.type === 'database')
  const copy = useSidebarCopy()

  return (
    <div className="topbar">
      {/* Only on a narrow window: back from the note to the list of notes. */}
      <button type="button" className="topbar-back" onClick={() => setNarrowView('list')}>
        <ChevronLeft size={18} />
        {copy.back}
      </button>
      <div className="topbar-nav">
        <IconButton label="Voltar" disabled={!canGoBack(tab)} onClick={goBack}>
          <ChevronLeft />
        </IconButton>
        <IconButton label="Avançar" disabled={!canGoForward(tab)} onClick={goForward}>
          <ChevronRight />
        </IconButton>
      </div>
      {pageId && isPage ? <Breadcrumb pageId={pageId} /> : <div className="breadcrumb" />}
      {pageId && block?.type === 'page' && <WordCount pageId={pageId} />}
      <div className="topbar-tools" id={NOTE_TOOLS_ID} />
      {pageId && isPage && block && (
        <div className="topbar-actions">
          <IconButton
            label={block.props.favorite ? 'Tirar dos favoritos' : 'Adicionar aos favoritos'}
            className={block.props.favorite ? 'is-favorite' : undefined}
            onClick={() => void toggleFavorite(pageId).catch(reportError('atualizar os favoritos'))}
          >
            {block.props.favorite ? <StarFilled /> : <Star />}
          </IconButton>
          <IconButton
            ref={moreRef}
            label="Mais"
            active={menuOpen}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal />
          </IconButton>
          <Popover open={menuOpen} anchor={moreRef.current} placement="bottom-end" role="none" onClose={() => setMenuOpen(false)}>
            <Menu items={topBarPageMenu(block)} onClose={() => setMenuOpen(false)} autoFocus />
          </Popover>
        </div>
      )}
    </div>
  )
})
