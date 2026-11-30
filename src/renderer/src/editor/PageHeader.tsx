import { useCallback, useEffect, useState } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import type { Block } from '@shared/types'
import { Popover } from '@/ui/Popover'
import { Image as ImageIcon, Trash } from '@/ui/icons'
import { PrivateLock } from '@/ai/PrivateLock'
import { useEditor } from './context'
import { getBlock } from '@/store/blocks'
import { COVER_PRESETS } from './blockTypes'
import { EditableText } from './EditableText'
import { getSelectionOffsets } from './richtext-dom'
import { coverStyle } from './sanitize'
import { caretLine } from './keyboard'
import { NoteToolbar } from './NoteToolbar'

/** When the note was last changed, as Notes says it above the title: "30 de novembro de 2026 às 13:54". */
export function noteStamp(time: number): string {
  const date = new Date(time)
  const day = date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
  const hour = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return `${day} às ${hour}`
}

export function PageHeader({ page }: { page: Block }): JSX.Element {
  const { ctrl } = useEditor()
  const id = page.id
  const [coverOpen, setCoverOpen] = useState(false)
  const [coverEl, setCoverEl] = useState<HTMLButtonElement | null>(null)
  const style = coverStyle(page.props.cover)

  // A brand-new page starts with the caret in its title. Runs once per page: the
  // block is read from the store so later edits to it do not re-trigger the effect.
  useEffect(() => {
    const p = getBlock(id)
    if (p && !p.props.title?.length && p.content.length === 0) ctrl.focusOrSelect(id, 'start')
  }, [ctrl, id])

  const setCover = (cover: string | null): void => ctrl.update(id, { cover }, { silent: true })

  const onTitleKey = useCallback(
    (e: KeyboardEvent<HTMLDivElement>, el: HTMLDivElement) => {
      if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      const o = getSelectionOffsets(el)
      const atEnd = !!o && o.start === o.end && o.start === (el.textContent?.length ?? 0)
      const down = e.key === 'ArrowDown' && !e.shiftKey && caretLine(el).last
      if (e.key === 'Enter' || down || (e.key === 'ArrowRight' && !e.shiftKey && atEnd)) {
        e.preventDefault()
        ctrl.flush(id)
        const first = ctrl.nextVisible(id)
        if (first) ctrl.focusOrSelect(first, 'start')
        else ctrl.insertAfter(null, 'text')
      } else if (e.key === 'Tab') e.preventDefault()
    },
    [ctrl, id]
  )

  return (
    <>
      {style && (
        <div className="pe-cover" style={style}>
          <div className="pe-cover-actions">
            <button ref={setCoverEl} type="button" onClick={() => setCoverOpen((v) => !v)}>
              Trocar capa
            </button>
            <button type="button" onClick={() => setCover(null)}>
              Remover
            </button>
          </div>
        </div>
      )}
      <NoteToolbar />
      <div className={`pe-content pe-head${style ? ' has-cover' : ''}`}>
        <div className="pe-head-actions">
          {!style && (
            <button type="button" onClick={() => setCover(COVER_PRESETS[Math.floor(Math.random() * COVER_PRESETS.length)])}>
              <ImageIcon size={14} /> Adicionar capa
            </button>
          )}
        </div>
        <p className="pe-stamp">{noteStamp(page.updatedAt)}</p>
        <EditableText
          blockId={id}
          mode="title"
          value={page.props.title}
          placeholder="Sem título"
          label="Título da nota"
          className="pe-title"
          onKeyDown={onTitleKey}
        />
        <PrivateLock id={id} withLabel className="pe-private" />
      </div>
      <Popover open={coverOpen && !!style} anchor={coverEl} label="Capa" onClose={() => setCoverOpen(false)} placement="bottom-end">
        <div className="pe-cover-menu">
          <div className="pe-cover-grid">
            {COVER_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={preset === page.props.cover ? 'pe-cover-swatch is-active' : 'pe-cover-swatch'}
                style={{ background: preset }}
                aria-label="Capa pronta"
                onClick={() => setCover(preset)}
              />
            ))}
          </div>
          <button
            type="button"
            className="pe-cover-menu-item"
            onClick={() => {
              setCoverOpen(false)
              void window.api.files
                .pickImage()
                .then((url) => {
                  if (url) setCover(url)
                })
                .catch((err) => console.error('[editor] pickImage failed', err))
            }}
          >
            <ImageIcon size={14} /> Enviar imagem
          </button>
          <button
            type="button"
            className="pe-cover-menu-item"
            onClick={() => {
              setCoverOpen(false)
              setCover(null)
            }}
          >
            <Trash size={14} /> Remover capa
          </button>
        </div>
      </Popover>
    </>
  )
}
