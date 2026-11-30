import type { Block } from '@shared/types'
import type { MenuItem } from '@/ui/Menu'
import { Archive, ArrowUpRight, Check, Copy, Home, Lock, Page, Plus, Star, StarFilled, Text, Trash, Type } from '@/ui/icons'
import { archivePage, canArchive, isArchived, unarchivePage } from '@/archive/actions'
import { archiveCopy } from '@/archive/locale'
import { HOME_COPY } from '@/home/copy'
import { setHome, useHome } from '@/home/store'
import { PRIVACY_COPY } from '@/ai/privacyCopy'
import { aiPrivacyNow, toggleAiPrivate } from '@/ai/privacy'
import { notifyError, toast } from '@/ui/toast'
import { openPage } from '@/store/tabs'
import { setRenaming } from '@/store/ui'
import { isSystemBlock } from '@shared/system'
import { sourceIdOf } from './linked'
import { createPage, duplicatePage, exportMarkdown, reportError, toggleFavorite, toggleFullWidth, trashPage } from './actions'

/**
 * The last item of both menus. A linked view is not moved to the Trash: it holds no
 * data, so it is simply removed (its source database and rows stay where they are).
 * A built-in database has none: it is part of the app.
 */
function removeItems(block: Block): MenuItem[] {
  return isSystemBlock(block) ? [] : [{ separator: true }, removeItem(block)]
}

function removeItem(block: Block): MenuItem {
  const linked = sourceIdOf(block) !== null
  return {
    id: 'trash',
    label: linked ? 'Remover visualização vinculada' : 'Mover para a lixeira',
    icon: <Trash />,
    danger: true,
    disabled: !!block.trashedAt,
    onSelect: () => void trashPage(block.id).catch(reportError(linked ? 'remover a visualização vinculada' : 'mover a nota para a lixeira'))
  }
}

/** "Archive" for a page of the tree, "Unarchive" once it is archived; nothing for what cannot be archived. */
function archiveItems(block: Block): MenuItem[] {
  if (!canArchive(block)) return []
  const copy = archiveCopy()
  const archived = isArchived(block)
  return [
    {
      id: archived ? 'unarchive' : 'archive',
      label: archived ? copy.unarchive : copy.archive,
      icon: <Archive />,
      onSelect: () => void (archived ? unarchivePage(block.id) : archivePage(block.id))
    }
  ]
}

/** "Set as home", or, on the page that is the home, the way back. */
function homeItem(block: Block): MenuItem {
  const { home, locale } = useHome.getState()
  const copy = HOME_COPY[locale]
  const isHome = home?.kind === 'page' && home.id === block.id
  return {
    id: 'home',
    label: isHome ? copy.removeAsHome : copy.setAsHome,
    icon: <Home />,
    disabled: !isHome && !!block.trashedAt,
    onSelect: () => void setHome(isHome ? null : { kind: 'page', id: block.id })
  }
}

/**
 * "Private from AI": nothing of the page (or database) and what is under it reaches the AI or the
 * connected apps (shared/aiPrivate.ts). Checked when it is; when a page above it is (or its project,
 * or its source database), checked and greyed out: the mark to take off is there.
 */
function privateItem(block: Block): MenuItem {
  const copy = PRIVACY_COPY[useHome.getState().locale]
  const privacy = aiPrivacyNow(block.id)
  const inherited = privacy !== null && privacy.reason !== 'self'
  return {
    id: 'ai-private',
    label: inherited ? copy.privateWhy[privacy.reason] : copy.private,
    icon: privacy ? <Check /> : <Lock />,
    disabled: inherited || !!block.trashedAt,
    onSelect: () =>
      void toggleAiPrivate(block.id).then(
        (now) => toast(now ? copy.privateOn : copy.privateOff, { kind: 'info', duration: 3000 }),
        (error: unknown) => notifyError(copy.privateFailed, error)
      )
  }
}

function openSourceItems(block: Block): MenuItem[] {
  const sourceId = sourceIdOf(block)
  if (sourceId === null) return []
  return [{ id: 'open-source', label: 'Abrir o banco de dados de origem', icon: <ArrowUpRight />, onSelect: () => openPage(sourceId) }]
}

/** Menu shown for a page in the sidebar ("⋯" and right-click). */
export function sidebarPageMenu(block: Block): MenuItem[] {
  const id = block.id
  const items: MenuItem[] = [
    ...openSourceItems(block),
    { id: 'open-tab', label: 'Abrir em nova aba', icon: <Plus />, onSelect: () => openPage(id, { newTab: true }) },
    {
      id: 'open-window',
      label: 'Abrir em nova janela',
      icon: <ArrowUpRight />,
      onSelect: () => void window.api.app.newWindow(id).catch(reportError('abrir uma nova janela'))
    },
    { separator: true },
    { id: 'rename', label: 'Renomear', icon: <Type />, onSelect: () => setRenaming(id) },
    {
      id: 'duplicate',
      label: 'Duplicar',
      icon: <Copy />,
      onSelect: () => void duplicatePage(id).catch(reportError('duplicar a nota'))
    },
    {
      id: 'favorite',
      label: block.props.favorite ? 'Tirar dos favoritos' : 'Adicionar aos favoritos',
      icon: block.props.favorite ? <StarFilled /> : <Star />,
      onSelect: () => void toggleFavorite(id).catch(reportError('atualizar os favoritos'))
    },
    homeItem(block),
    privateItem(block)
  ]
  if (block.type === 'page') {
    items.push({
      id: 'add-subpage',
      label: 'Adicionar uma subpágina',
      icon: <Page />,
      onSelect: () => void createPage(id).catch(reportError('criar a nota'))
    })
  }
  items.push(...archiveItems(block), ...removeItems(block))
  return items
}

/** Menu behind the "⋯" button in the top bar. */
export function topBarPageMenu(block: Block): MenuItem[] {
  const id = block.id
  const items: MenuItem[] = [...openSourceItems(block)]
  if (block.type === 'page') {
    items.push(
      {
        id: 'full-width',
        label: 'Largura total',
        icon: block.props.fullWidth ? <Check /> : <span />,
        onSelect: () => void toggleFullWidth(id).catch(reportError('mudar a largura da nota'))
      },
      { separator: true }
    )
    // "Private from AI" keeps connected apps (MCP) out of the page.
    if (!block.trashedAt) items.push(privateItem(block), { separator: true })
  } else if (!block.trashedAt && block.type === 'database') {
    items.push(privateItem(block), { separator: true })
  }
  items.push(
    {
      id: 'favorite',
      label: block.props.favorite ? 'Tirar dos favoritos' : 'Adicionar aos favoritos',
      icon: block.props.favorite ? <StarFilled /> : <Star />,
      onSelect: () => void toggleFavorite(id).catch(reportError('atualizar os favoritos'))
    },
    homeItem(block),
    {
      id: 'duplicate',
      label: 'Duplicar',
      icon: <Copy />,
      onSelect: () => void duplicatePage(id, { open: true }).catch(reportError('duplicar a nota'))
    },
    {
      id: 'export',
      label: 'Exportar como Markdown…',
      icon: <Text />,
      onSelect: () => void exportMarkdown(id).catch(reportError('exportar a nota'))
    },
    {
      id: 'open-window',
      label: 'Abrir em nova janela',
      icon: <ArrowUpRight />,
      onSelect: () => void window.api.app.newWindow(id).catch(reportError('abrir uma nova janela'))
    },
    ...archiveItems(block),
    ...removeItems(block)
  )
  return items
}
