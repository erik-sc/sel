import { memo, useCallback, useMemo, useRef } from 'react'
import type { JSX } from 'react'
import { agendaFields, type AgendaFields } from '@shared/database/agenda'
import { readRecurrence } from '@shared/tasks/recur'
import type { Block, PropertySchema } from '@shared/types'
import { Close, Plus } from '@/ui/icons'
import * as L from '../logic'
import * as actions from '../actions'
import { CellDisplay, hasDisplayValue } from '../cells'
import { colorName, RowTitleInput, rowTitle, type ViewProps } from '../common'
import { useRelated } from '../related'
import { dayTone, shortDay } from './meta'
import { QuickAddRow } from './QuickAddRow'
import { useItemWindow, WINDOW_MIN_ITEMS } from './windowing'

/** A list row's height before it is measured (a title and a line of metadata). */
const ROW_ESTIMATE = 52

/** One value of the grey line under the title: a select as a colour dot and its name, a date in words. */
function MetaValue({ row, prop, done, today }: { row: Block; prop: PropertySchema; done: boolean; today: string }): JSX.Element | null {
  const value = L.getCellValue(row, prop)
  if (prop.type === 'select' || prop.type === 'multi_select') {
    const ids = prop.type === 'select' ? [value] : Array.isArray(value) ? value : []
    const options = ids.map((id) => L.findOption(prop, id)).filter((option) => option !== undefined)
    if (!options.length) return null
    return (
      <>
        {options.map((option) => (
          <span key={option.id} className="db-meta-option">
            <i className="db-meta-dot" style={{ background: `var(--c-${colorName(option.color)})` }} aria-hidden="true" />
            {option.name}
          </span>
        ))}
      </>
    )
  }
  if (prop.type === 'date' && L.isDateValue(value)) {
    const tone = dayTone(value.start, today, done)
    return <span className={tone ? `db-meta-date is-${tone}` : 'db-meta-date'}>{shortDay(value.start, today)}</span>
  }
  return <CellDisplay row={row} prop={prop} />
}

// Memoised: editing one row re-renders that row, not the whole list (a long list
// used to spend a fifth of a second on every edit).
const ListRow = memo(function ListRow({
  databaseId,
  row,
  props,
  check,
  agenda,
  editing,
  measureRef,
  onDoneEditing,
  onOpen,
  onRowMenu
}: {
  databaseId: string
  row: Block
  props: PropertySchema[]
  /** The box to tick, when the database has one. */
  check: PropertySchema | undefined
  /** The database's checkbox and date, when it has both: a repeating row can be skipped. */
  agenda: AgendaFields | null
  editing: boolean
  measureRef: (el: HTMLElement | null) => (() => void) | undefined
  onDoneEditing: () => void
  onOpen: ViewProps['onOpen']
  onRowMenu: ViewProps['onRowMenu']
}): JSX.Element {
  // Reading the context re-renders the row when related rows change (it is memoised on its row).
  const { cells } = useRelated()
  const title = rowTitle(row)
  const done = !!check && L.getCellValue(row, check) === true
  const today = L.todayISO()
  const values = (row.props.values ?? {}) as Record<string, unknown>
  const repeats = !done && !!agenda?.recurrence && readRecurrence(values[agenda.recurrence]) !== null
  const filled = props.filter((p) => hasDisplayValue(row, p, cells))
  const empty = props.filter((p) => !hasDisplayValue(row, p, cells))
  return (
    <div
      ref={measureRef}
      className={done ? 'db-list-row is-done' : 'db-list-row'}
      onClick={(event) => {
        if (!editing) onOpen(row.id, event)
      }}
      onAuxClick={(event) => {
        if (event.button === 1) onOpen(row.id, { button: 1 })
      }}
      onContextMenu={(event) => onRowMenu(event, row.id)}
    >
      {check && (
        <button
          type="button"
          className={done ? 'db-list-check is-checked' : 'db-list-check'}
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Reabrir ${title || 'Sem título'}` : `Concluir ${title || 'Sem título'}`}
          onClick={(event) => {
            event.stopPropagation()
            actions.toggleCheckbox(row.id, check)
          }}
        />
      )}
      <span className="db-list-body">
        {editing ? (
          <RowTitleInput row={row} onDone={onDoneEditing} />
        ) : (
          <span className={title ? 'db-list-title' : 'db-list-title is-muted'}>{title || 'Sem título'}</span>
        )}
        {(filled.length > 0 || empty.length > 0) && (
          <span className="db-list-meta">
            {filled.map((p) => (
              <span key={p.id} className="db-meta-item" title={p.name}>
                <MetaValue row={row} prop={p} done={done} today={today} />
              </span>
            ))}
            {/* An empty field is only named on hover or focus (always on touch). */}
            {empty.map((p) => (
              <span key={p.id} className="db-meta-item is-ghost">
                {p.name}
              </span>
            ))}
          </span>
        )}
      </span>
      <span className="db-list-actions">
        {repeats && (
          <button
            type="button"
            className="db-list-action is-text"
            title="Pular para a próxima vez"
            onClick={(event) => {
              event.stopPropagation()
              actions.skipRow(row.id)
            }}
          >
            Pular
          </button>
        )}
        <button
          type="button"
          className="db-list-action"
          aria-label={`Apagar ${title || 'Sem título'}`}
          title="Apagar"
          onClick={(event) => {
            event.stopPropagation()
            actions.trashRows(databaseId, [row.id])
          }}
        >
          <Close size={12} />
        </button>
      </span>
    </div>
  )
})

export function ListView(p: ViewProps): JSX.Element {
  const { schema, view, rows, editingRowId, setEditingRowId } = p
  const visible = useMemo(() => L.visibleProps(view, schema), [view, schema])
  // The first visible checkbox is the row's circle; the other fields make its grey line.
  const check = useMemo(() => visible.find((prop) => prop.type === 'checkbox'), [visible])
  const props = useMemo(() => visible.filter((prop) => prop.type !== 'title' && prop !== check), [visible, check])
  const onDoneEditing = useCallback(() => setEditingRowId(null), [setEditingRowId])
  // A database with a checkbox and a date: "Novo item" at the top, and repeating rows move on.
  const agenda = useMemo(() => agendaFields(schema), [schema])
  // Long lists draw only the rows near the viewport, and always the one being edited.
  const listRef = useRef<HTMLDivElement>(null)
  const keys = useMemo(() => rows.map((row) => row.id), [rows])
  const pinned = useMemo(() => (editingRowId ? [keys.indexOf(editingRowId)] : []), [keys, editingRowId])
  const { slots, measure } = useItemWindow(listRef, {
    keys,
    estimate: ROW_ESTIMATE,
    gap: 0,
    pinned,
    enabled: rows.length >= WINDOW_MIN_ITEMS
  })
  return (
    <div className="db-list" ref={listRef}>
      {agenda && <QuickAddRow databaseId={p.databaseId} schema={schema} view={view} />}
      {slots.flatMap((slot) =>
        slot.kind === 'spacer' ? (
          <div key={slot.key} className="db-window-spacer" style={{ height: slot.height }} aria-hidden="true" />
        ) : (
          rows
            .slice(slot.start, slot.end)
            .map((row) => (
              <ListRow
                key={row.id}
                databaseId={p.databaseId}
                row={row}
                props={props}
                check={check}
                agenda={agenda}
                editing={editingRowId === row.id}
                measureRef={measure(row.id)}
                onDoneEditing={onDoneEditing}
                onOpen={p.onOpen}
                onRowMenu={p.onRowMenu}
              />
            ))
        )
      )}
      {rows.length === 0 && <div className="db-empty-row">Nada por aqui{view.filters.length ? ' com estes filtros' : ''}</div>}
      <button type="button" className="db-new-row" onClick={() => p.onNewRow()}>
        <Plus size={14} /> Nova linha
      </button>
    </div>
  )
}
