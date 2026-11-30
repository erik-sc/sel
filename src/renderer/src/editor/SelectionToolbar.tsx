import { useCallback, useEffect, useRef, useState } from 'react'
import type { JSX, KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from 'zustand'
import type { Mark } from '@shared/types'
import { getBlock } from '@/store/blocks'
import { Code as CodeIcon, Link as LinkIcon, ChevronDown } from '@/ui/icons'
import { useEditor } from './context'
import { LinkPanel } from './LinkPanel'
import { TURN_INTO } from './blockTypes'
import { COLOR_LABELS } from '@shared/database/values'
import { COLOR_NAMES, markValueAt, rangeHasMark, selectionRect } from './richtext-dom'
import { useA11yCopy } from '@/a11y/announce'
import { moveFocusAmong } from '@/a11y/keys'

/** Space the toolbar needs above the selection (its height plus a gap), in px. */
const TOOLBAR_OFFSET = 44
/** Gap kept from the viewport edge and, when flipped, below the selection. */
const TOOLBAR_GAP = 8
/** Half the toolbar's width: keeps the centred bar inside the viewport. */
const TOOLBAR_HALF_WIDTH = 190
interface Target {
  id: string
  start: number
  end: number
  rect: DOMRect
}

type Panel = 'link' | 'color' | 'turn' | null

function sameTarget(a: Target, b: Target): boolean {
  return (
    a.id === b.id &&
    a.start === b.start &&
    a.end === b.end &&
    a.rect.top === b.rect.top &&
    a.rect.left === b.rect.left &&
    a.rect.width === b.rect.width &&
    a.rect.bottom === b.rect.bottom
  )
}

/** Floating formatting toolbar shown above a non-empty text selection. */
export function SelectionToolbar(): JSX.Element | null {
  const { ctrl } = useEditor()
  const [target, setTarget] = useState<Target | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [url, setUrl] = useState('')
  const [urlInvalid, setUrlInvalid] = useState(false)
  const barRef = useRef<HTMLDivElement>(null)
  const mouseDown = useRef(false)
  const linkRequest = useStore(ctrl.ui, (s) => s.linkRequest)
  const toolbarRequest = useStore(ctrl.ui, (s) => s.toolbarRequest)
  const a11y = useA11yCopy()
  // What the keyboard is to land on once the bar (or a menu of it) is drawn: its first button,
  // the first item of the menu just opened, or the item a submenu was opened from.
  const focusNext = useRef<string | null>(null)

  const read = useCallback((): Target | null => {
    const key = ctrl.focusedKey()
    const f = key ? ctrl.focusable(key) : undefined
    if (!key || !f?.rich) return null
    const o = f.getSel()
    if (!o || o.end <= o.start) return null
    const rect = selectionRect(f.el)
    return rect ? { id: key, start: o.start, end: o.end, rect } : null
  }, [ctrl])

  const compute = useCallback(() => {
    // Focus is in the toolbar itself (link input): keep the stored range.
    if (barRef.current?.contains(document.activeElement)) return
    const next = mouseDown.current ? null : read()
    // Same range in the same place: keep the object, so nothing re-renders.
    setTarget((prev) => (prev && next && sameTarget(prev, next) ? prev : next))
    if (!next) setPanel(null)
  }, [read])

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      if (e.target instanceof Node && barRef.current?.contains(e.target)) return
      mouseDown.current = true
      setTarget(null)
      setPanel(null)
    }
    let upTimer = 0
    const onUp = (): void => {
      if (!mouseDown.current) return
      mouseDown.current = false
      window.clearTimeout(upTimer)
      upTimer = window.setTimeout(compute, 0)
    }
    // Scroll does not bubble: capture it on the document so any scrolling ancestor repositions the bar.
    // One measurement per frame, however many scroll events arrive.
    let frame = 0
    const onScroll = (): void => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        compute()
      })
    }
    const scrollOpts = { capture: true, passive: true }
    document.addEventListener('selectionchange', compute)
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('mouseup', onUp, true)
    document.addEventListener('scroll', onScroll, scrollOpts)
    return () => {
      window.clearTimeout(upTimer)
      if (frame) cancelAnimationFrame(frame)
      document.removeEventListener('selectionchange', compute)
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('mouseup', onUp, true)
      document.removeEventListener('scroll', onScroll, scrollOpts)
    }
  }, [compute])

  const openLink = useCallback((t: Target) => {
    setUrl(markValueAt(getBlock(t.id)?.props.title, t.start, t.end, 'a') ?? '')
    setUrlInvalid(false)
    setPanel('link')
  }, [])

  // Ctrl+K
  useEffect(() => {
    if (!linkRequest) return
    const t = read()
    if (!t) return
    setTarget(t)
    openLink(t)
  }, [linkRequest, read, openLink])

  // Alt+F10
  useEffect(() => {
    if (!toolbarRequest) return
    const t = read()
    if (!t) return
    setTarget(t)
    focusNext.current = '.pe-tb-row > .pe-tb-btn'
  }, [toolbarRequest, read])

  useEffect(() => {
    const selector = focusNext.current
    const bar = barRef.current
    if (!selector || !bar) return
    const el = bar.querySelector<HTMLElement>(selector)
    if (!el) return
    focusNext.current = null
    el.focus({ preventScroll: true })
  })

  if (!target) return null
  const title = getBlock(target.id)?.props.title
  const has = (kind: string): boolean => rangeHasMark(title, target.start, target.end, kind)
  const range = { id: target.id, start: target.start, end: target.end }
  const above = target.rect.top - TOOLBAR_OFFSET
  const top = above < TOOLBAR_GAP ? target.rect.bottom + TOOLBAR_GAP : above
  const centre = target.rect.left + target.rect.width / 2
  const half = TOOLBAR_HALF_WIDTH
  const left = Math.max(half, Math.min(centre, window.innerWidth - half))

  /** Back to the text the bar is for, its selection as it was. */
  const backToText = (): void => {
    setPanel(null)
    ctrl.focusBlock(range.id, range.start, range.end)
  }

  const openPanel = (next: Panel, focus: string): void => {
    setPanel(next)
    focusNext.current = focus
  }

  const onBarKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.nativeEvent.isComposing) return
    const target = e.target as HTMLElement
    const menu = target.closest<HTMLElement>('[role="menu"]')
    let handled = true
    if (menu) {
      // Up and Down in a menu; Escape comes back from it.
      if (moveFocusAmong(menu, '[role="menuitem"]', e.key, 'vertical')) {
        /* moved */
      } else if (e.key === 'Escape') {
        openPanel(null, '.pe-tb-row > .pe-tb-btn')
      } else handled = false
    } else if (target.parentElement?.classList.contains('pe-tb-row')) {
      if (moveFocusAmong(target.parentElement, ':scope > .pe-tb-btn', e.key, 'horizontal')) {
        /* moved */
      } else if (e.key === 'Escape') {
        backToText()
      } else handled = false
    } else if (e.key === 'Escape' && panel) {
      openPanel(null, '.pe-tb-row > .pe-tb-btn')
    } else handled = false
    if (handled) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const markButton = (kind: string, mark: Mark, label: string, content: ReactNode, cls = ''): JSX.Element => (
    <button
      type="button"
      title={label}
      aria-pressed={has(kind)}
      className={`pe-tb-btn ${cls}${has(kind) ? ' is-active' : ''}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => ctrl.toggleMark(mark, range)}
    >
      {content}
    </button>
  )

  const applyLink = (value: string | null): void => {
    // A url that is not allowed changes nothing (it must not silently remove an existing link).
    if (ctrl.setLink(range, value)) setPanel(null)
    else setUrlInvalid(true)
  }

  return createPortal(
    <div
      ref={barRef}
      className="pe-toolbar"
      style={{ top, left }}
      role="toolbar"
      aria-label={a11y.toolbar}
      onKeyDown={onBarKeyDown}
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
      }}
    >
      <div className="pe-tb-row">
        <button type="button" className="pe-tb-btn pe-tb-wide" onClick={() => setPanel(panel === 'turn' ? null : 'turn')}>
          Transformar em <ChevronDown size={12} />
        </button>
        <span className="pe-tb-sep" />
        {markButton('b', ['b'], 'Negrito (Ctrl+B)', 'B', 'pe-tb-b')}
        {markButton('i', ['i'], 'Itálico (Ctrl+I)', 'I', 'pe-tb-i')}
        {markButton('u', ['u'], 'Sublinhado (Ctrl+U)', 'U', 'pe-tb-u')}
        {markButton('s', ['s'], 'Tachado (Ctrl+Shift+S)', 'S', 'pe-tb-s')}
        {markButton('c', ['c'], 'Código (Ctrl+E)', <CodeIcon size={14} />)}
        <button
          type="button"
          title="Link (Ctrl+K)"
          className={`pe-tb-btn${has('a') ? ' is-active' : ''}`}
          onClick={() => (panel === 'link' ? setPanel(null) : openLink(target))}
        >
          <LinkIcon size={14} />
        </button>
        <span className="pe-tb-sep" />
        <button type="button" title="Cor" className="pe-tb-btn pe-tb-wide" onClick={() => setPanel(panel === 'color' ? null : 'color')}>
          A <ChevronDown size={12} />
        </button>
      </div>
      {panel === 'link' && (
        <LinkPanel
          value={url}
          invalid={urlInvalid}
          hasLink={has('a')}
          pageId={ctrl.pageId}
          onChange={(value) => {
            setUrl(value)
            setUrlInvalid(false)
          }}
          onApply={applyLink}
          onCancel={() => {
            setPanel(null)
            ctrl.focusBlock(range.id, range.start, range.end)
          }}
        />
      )}
      {panel === 'color' && (
        <div className="pe-tb-panel pe-tb-colors">
          <div className="pe-tb-heading">Texto</div>
          <div className="pe-tb-swatches">
            <button type="button" className="pe-swatch" title="Padrão" onClick={() => ctrl.setMark(range, 'h', null)}>
              A
            </button>
            {COLOR_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                title={COLOR_LABELS[name]}
                className={`pe-swatch rt-fg-${name}`}
                onClick={() => ctrl.setMark(range, 'h', ['h', name])}
              >
                A
              </button>
            ))}
          </div>
          <div className="pe-tb-heading">Fundo</div>
          <div className="pe-tb-swatches">
            <button type="button" className="pe-swatch" title="Padrão" onClick={() => ctrl.setMark(range, 'hb', null)}>
              A
            </button>
            {COLOR_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                title={`Fundo ${COLOR_LABELS[name].toLowerCase()}`}
                className={`pe-swatch rt-bg-${name}`}
                onClick={() => ctrl.setMark(range, 'hb', ['h', `${name}_background`])}
              >
                A
              </button>
            ))}
          </div>
        </div>
      )}
      {panel === 'turn' && (
        <div className="pe-tb-panel pe-tb-turn">
          {TURN_INTO.map((t) => (
            <button
              key={t.id}
              type="button"
              className="pe-tb-turn-item"
              onClick={() => {
                setPanel(null)
                ctrl.turnInto([range.id], t.type)
              }}
            >
              <span className="pe-menu-glyph">{t.glyph}</span>
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  )
}
