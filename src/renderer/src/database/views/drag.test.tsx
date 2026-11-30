// @vitest-environment happy-dom
// Rows of a list keep a manual order: a grip on hover drags them, each drop says "Linha movida" with
// "Desfazer". A sorted view has no grip.
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Block, DatabaseView, PropertySchema } from '@shared/types'
import { cleanup, fakeApi, render } from '@/a11y/testing'
import { getBlock, putBlocks } from '@/store/blocks'
import { useToasts } from '@/ui/toast'
import type { ViewProps } from '../common'
import { BoardView } from './BoardView'
import { CalendarView } from './CalendarView'
import { ListView } from './ListView'

beforeAll(() => {
  ;(window as unknown as { api: unknown }).api = fakeApi({ 'blocks.getMany': [], 'blocks.apply': [] })
})

beforeEach(() => useToasts.setState({ toasts: [] }))
afterEach(cleanup)

const schema: Record<string, PropertySchema> = { title: { id: 'title', name: 'Nome', type: 'title' } }
const view = (sorted = false): DatabaseView => ({
  id: 'v',
  name: 'Lista',
  type: 'list',
  visibleProperties: ['title'],
  filters: [],
  sorts: sorted ? [{ propertyId: 'title', direction: 'asc' }] : []
})

const row = (id: string): Block => ({
  id,
  type: 'page',
  parentId: 'db',
  content: [],
  props: { title: [[id.toUpperCase()]] },
  createdAt: 0,
  updatedAt: 0,
  trashedAt: null
})

const database: Block = {
  id: 'db',
  type: 'database',
  parentId: 'pg',
  content: ['a', 'b', 'c'],
  props: { title: [['Lista']], schema, views: [view()] },
  createdAt: 0,
  updatedAt: 0,
  trashedAt: null
}

function props(sorted = false): ViewProps {
  const rows = ['a', 'b', 'c'].map((id) => getBlock(id) as Block)
  return {
    databaseId: 'db',
    schema,
    view: view(sorted),
    rows,
    inline: true,
    canReorder: !sorted,
    editingRowId: null,
    setEditingRowId: () => undefined,
    onOpen: () => undefined,
    onRowMenu: () => undefined,
    onNewRow: () => 'new',
    onAddFilter: () => undefined
  }
}

/** A drag event as the browser sends it, with a data transfer and a pointer height. */
function fire(target: Element, type: string, clientY = 0): void {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clientY', { value: clientY })
  Object.defineProperty(event, 'dataTransfer', {
    value: { setData: () => undefined, setDragImage: () => undefined, effectAllowed: 'all', dropEffect: 'none' }
  })
  target.dispatchEvent(event)
}

const rowEl = (id: string): Element => document.querySelector(`.db-list-row[data-row-id="${id}"]`) as Element

describe('dragging list rows', () => {
  beforeEach(async () => {
    await act(async () => putBlocks([database, row('a'), row('b'), row('c')]))
  })

  it('moves a row by its grip and offers to undo', async () => {
    await render(<ListView {...props()} />)
    const grip = rowEl('a').querySelector('.db-list-grip') as Element
    expect(grip.getAttribute('draggable')).toBe('true')
    await act(async () => fire(grip, 'dragstart'))
    // happy-dom lays nothing out: every row is 0px high, so the pointer is below the middle ("after").
    await act(async () => fire(rowEl('c'), 'dragover', 5))
    expect(rowEl('c').classList.contains('drop-after')).toBe(true)
    await act(async () => fire(rowEl('c'), 'drop', 5))
    expect(getBlock('db')?.content).toEqual(['b', 'c', 'a'])
    const [shown] = useToasts.getState().toasts
    expect(shown.message).toBe('Linha movida')
    expect(shown.action?.label).toBe('Desfazer')
    await act(async () => shown.action?.run())
    expect(getBlock('db')?.content).toEqual(['a', 'b', 'c'])
  })

  it('has no grip while the view is sorted', async () => {
    await render(<ListView {...props(true)} />)
    expect(document.querySelector('.db-list-grip')).toBeNull()
  })
})

describe('dragging board cards', () => {
  const status: PropertySchema = {
    id: 'status',
    name: 'Status',
    type: 'select',
    options: [
      { id: 'todo', name: 'A fazer', color: 'gray' },
      { id: 'done', name: 'Feito', color: 'green' }
    ]
  }
  const boardSchema = { ...schema, status }
  const board: DatabaseView = {
    id: 'b',
    name: 'Quadro',
    type: 'board',
    visibleProperties: ['title'],
    filters: [],
    sorts: [],
    groupBy: 'status'
  }
  const card = (id: string, state: string): Block => ({ ...row(id), props: { title: [[id]], values: { status: state } } })

  it('takes the value of the column it is dropped in, and "Desfazer" brings it back', async () => {
    await act(async () =>
      putBlocks([
        { ...database, props: { ...database.props, schema: boardSchema, views: [board] } },
        card('a', 'todo'),
        card('b', 'done'),
        card('c', 'todo')
      ])
    )
    const rows = ['a', 'b', 'c'].map((id) => getBlock(id) as Block)
    await render(<BoardView {...props()} schema={boardSchema} view={board} rows={rows} />)
    const a = document.querySelector('[data-card-id="a"]') as Element
    await act(async () => fire(a, 'dragstart'))
    const columns = document.querySelectorAll('.db-board-column')
    const done = columns[columns.length - 1]
    await act(async () => fire(done, 'dragover'))
    await act(async () => fire(done, 'drop'))
    expect(getBlock('a')?.props.values?.status).toBe('done')
    // At the end of its new column: after "b".
    expect(getBlock('db')?.content).toEqual(['b', 'a', 'c'])
    const [shown] = useToasts.getState().toasts
    expect(shown.message).toBe('Movido para Feito')
    await act(async () => shown.action?.run())
    expect(getBlock('a')?.props.values?.status).toBe('todo')
    expect(getBlock('db')?.content).toEqual(['a', 'b', 'c'])
  })
})

describe('dragging calendar items', () => {
  const due: PropertySchema = { id: 'due', name: 'Data', type: 'date' }
  const calSchema = { ...schema, due }
  const calendar: DatabaseView = {
    id: 'c',
    name: 'Calendário',
    type: 'calendar',
    visibleProperties: ['title'],
    filters: [],
    sorts: [],
    groupBy: 'due'
  }
  const now = new Date()
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  it('moves an item to the day it is dropped on, and "Desfazer" brings it back', async () => {
    await act(async () =>
      putBlocks([
        { ...database, props: { ...database.props, schema: calSchema, views: [calendar] } },
        { ...row('a'), props: { title: [['A']], values: { due: { start: `${month}-10` } } } },
        row('b'),
        row('c')
      ])
    )
    const rows = ['a', 'b', 'c'].map((id) => getBlock(id) as Block)
    await render(<CalendarView {...props()} schema={calSchema} view={calendar} rows={rows} />)
    await act(async () => fire(document.querySelector('[data-event-id="a"]') as Element, 'dragstart'))
    const target = document.querySelector(`[data-day="${month}-12"]`) as Element
    await act(async () => fire(target, 'dragover'))
    await act(async () => fire(target, 'drop'))
    expect(getBlock('a')?.props.values?.due).toEqual({ start: `${month}-12` })
    const [shown] = useToasts.getState().toasts
    expect(shown.message).toMatch(/^Movido para /)
    await act(async () => shown.action?.run())
    expect(getBlock('a')?.props.values?.due).toEqual({ start: `${month}-10` })
  })
})
