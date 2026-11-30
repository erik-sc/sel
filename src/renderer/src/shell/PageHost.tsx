import { Component, memo, useEffect, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import type { Block } from '@shared/types'
import { bootMark } from '@/boot'
import { DatabaseView } from '@/database/lazy'
import { PageEditor } from '@/editor/lazy'
import { fetchBlocks, useBlock, useBlockStatus } from '@/store/blocks'
import { closeTab, openPage, useTabs } from '@/store/tabs'
import { setQuickFindOpen } from '@/store/ui'
import { Button } from '@/ui/Button'
import { Archive, Home, Plus, Search, Trash, Undo } from '@/ui/icons'
import { isArchived, unarchivePage } from '@/archive/actions'
import { useArchiveCopy } from '@/archive/locale'
import { goHome, useHomeCopy, useHomeStatus } from '@/home/store'
import { PageSkeleton } from '@/ui/Skeleton'
import { createPage, deletePageForever, logError, pageTitle, reportError, restorePage } from './actions'
import { isLinkedView } from './linked'
import { PageIcon } from './PageIcon'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('page failed to render', error, info.componentStack)
  }

  override render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page-state">
        <h2>Algo deu errado ao mostrar esta nota</h2>
        <p>{this.state.error.message}</p>
        <Button onClick={() => this.setState({ error: null })}>Tentar de novo</Button>
      </div>
    )
  }
}

function TrashBanner({ block }: { block: Block }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="trash-banner" role="status">
      <span>Esta nota está na lixeira.</span>
      <Button icon={<Undo />} onClick={() => void restorePage(block.id).catch(reportError('restaurar a nota'))}>
        Restaurar
      </Button>
      <Button
        variant="danger"
        icon={<Trash />}
        onBlur={() => setConfirming(false)}
        onClick={() => {
          if (!confirming) {
            setConfirming(true)
            return
          }
          void deletePageForever(block.id)
            .then(() => closeTab())
            .catch(reportError('apagar a nota'))
        }}
      >
        {confirming ? 'Clique de novo para apagar para sempre' : 'Apagar para sempre'}
      </Button>
    </div>
  )
}

/** Over an archived page: only a notice, the page stays editable (the Trash banner wins when both apply). */
function ArchiveBanner({ block }: { block: Block }) {
  const copy = useArchiveCopy()
  return (
    <div className="archive-banner" role="status">
      <Archive />
      <span>{copy.banner}</span>
      <Button icon={<Undo />} onClick={() => void unarchivePage(block.id)}>
        {copy.unarchive}
      </Button>
    </div>
  )
}

function NotFound() {
  return (
    <div className="page-state">
      <h2>Nota não encontrada</h2>
      <p>Esta nota não existe mais. Pode ter sido apagada para sempre.</p>
      <div className="page-state-actions">
        <Button icon={<Search />} onClick={() => setQuickFindOpen(true)}>
          Buscar notas
        </Button>
        <Button onClick={() => closeTab()}>Fechar aba</Button>
      </div>
    </div>
  )
}

/** Recently edited pages offered on the empty state. */
const RECENT_PAGES = 6

export function EmptyState() {
  const [recent, setRecent] = useState<Block[]>([])
  const homeCopy = useHomeCopy()
  const home = useHomeStatus()
  const noTabs = useTabs((state) => state.tabs.length === 0)

  // A window with nothing open shows the home, when there is one it can open.
  useEffect(() => {
    if (noTabs && home.status === 'ready') goHome()
  }, [noTabs, home.status])

  useEffect(() => {
    let alive = true
    bootMark('first-page')
    const load = (): void => {
      fetchBlocks(() => window.api.pages.listRecent(RECENT_PAGES))
        .then((pages) => {
          if (alive) setRecent(pages.filter((p) => !p.trashedAt && !isLinkedView(p)))
        })
        .catch(logError('list recent'))
    }
    load()
    const off = window.api.onChange(load)
    return () => {
      alive = false
      off()
    }
  }, [])

  return (
    <div className="empty-state">
      <div className="empty-state-inner">
        <h1>sel</h1>
        <p>Abra uma nota na barra lateral, ou comece algo novo.</p>
        <div className="page-state-actions">
          <Button variant="primary" icon={<Plus />} onClick={() => void createPage(null).catch(reportError('criar a nota'))}>
            Nova nota
          </Button>
          {home.home !== null && (
            <Button icon={<Home />} disabled={home.status !== 'ready'} onClick={goHome}>
              {homeCopy.openHome}
            </Button>
          )}
          <Button icon={<Search />} onClick={() => setQuickFindOpen(true)}>
            Buscar
          </Button>
        </div>
        {recent.length > 0 && (
          <div className="empty-recent">
            <div className="empty-recent-title">Editadas há pouco</div>
            <div className="empty-recent-list">
              {recent.map((page) => (
                <button
                  type="button"
                  key={page.id}
                  className="empty-recent-row"
                  onClick={(event) => openPage(page.id, { newTab: event.ctrlKey || event.metaKey })}
                >
                  <PageIcon block={page} />
                  <span>{pageTitle(page)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Renders the routed block: a page editor, a full-page database, or a fallback state. */
export const PageHost = memo(function PageHost({ pageId }: { pageId: string }) {
  const block = useBlock(pageId)
  const status = useBlockStatus(pageId)

  if (status === 'loading') {
    return (
      <div className="page-host" aria-busy="true">
        <div className="page-scroll">
          <PageSkeleton />
        </div>
      </div>
    )
  }
  if (!block || (block.type !== 'page' && block.type !== 'database')) {
    return (
      <div className="page-host">
        <NotFound />
      </div>
    )
  }

  const banner = block.trashedAt ? <TrashBanner block={block} /> : isArchived(block) && <ArchiveBanner block={block} />
  return (
    <div className="page-host">
      {banner}
      <div className="page-scroll" key={pageId}>
        <ErrorBoundary>
          {block.type === 'database' ? (
            <DatabaseView databaseId={pageId} onOpenPage={openPage} />
          ) : (
            <PageEditor pageId={pageId} onOpenPage={openPage} />
          )}
        </ErrorBoundary>
      </div>
    </div>
  )
})
