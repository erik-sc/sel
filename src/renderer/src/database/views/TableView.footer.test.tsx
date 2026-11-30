// @vitest-environment happy-dom
// The table's footer (1.0.0): a click under a column goes through its calculations, which the view keeps.
import { act } from 'react'
import type { JSX } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Block, DatabaseView, Op } from '@shared/types'
import { cleanup, fakeApi, render, seriousViolations, settle } from '@/a11y/testing'
import { useHome } from '@/home/store'
import { getBlock, putBlocks, useBlock } from '@/store/blocks'

vi.mock('../lazyParts', () => ({
  PartFallback: () => null,
  RelationTargetPicker: ({ onPick }: { onPick: (id: string) => void }) => (
    <button type="button" data-testid="pick-target" onClick={() => onPick('db')}>
      Books
    </button>
  ),
  FormulaEditor: () => null
}))

import * as L from '../logic'
import { TableView } from './TableView'

/** Every batch the store sends to main, to count the writes an action makes. */
const writes: Op[][] = []

beforeAll(() => {
  const api = fakeApi() as { blocks: Record<string, unknown> }
  const blocks = new Proxy(api.blocks, {
    get: (target, key) =>
      key === 'apply'
        ? (ops: Op[]) => {
            writes.push(ops)
            return Promise.resolve([])
          }
        : Reflect.get(target, key)
  })
  ;(window as unknown as { api: unknown }).api = new Proxy(api, {
    get: (target, key) => (key === 'blocks' ? blocks : Reflect.get(target, key))
  })
})

const VIEW: DatabaseView = {
  id: 'view-1',
  name: 'Reading list',
  type: 'table',
  visibleProperties: ['title', 'author', 'pages'],
  filters: [],
  sorts: []
}

function database(content: string[]): Block {
  return {
    id: 'db',
    type: 'database',
    parentId: null,
    content,
    props: {
      title: [['Reading list']],
      schema: {
        title: { id: 'title', name: 'Name', type: 'title' },
        author: { id: 'author', name: 'Author', type: 'text' },
        pages: { id: 'pages', name: 'Pages', type: 'number' }
      },
      views: [VIEW]
    },
    createdAt: 0,
    updatedAt: 0,
    trashedAt: null
  }
}

function row(id: string, title: string): Block {
  return {
    id,
    type: 'page',
    parentId: 'db',
    content: [],
    props: { title: [[title]], values: title === 'Middlemarch' ? { pages: 880 } : { pages: 1234.5 } },
    createdAt: 0,
    updatedAt: 0,
    trashedAt: null
  }
}

/** A table that draws what the store holds, as the database block does. */
function Table(): JSX.Element {
  const block = useBlock('db')
  const { schema, views } = L.normalizeDatabase(block)
  const rows = L.contentOf(block)
    .map((id) => getBlock(id))
    .filter((b): b is Block => !!b)
  return (
    <TableView
      databaseId="db"
      schema={schema}
      view={views[0]}
      rows={rows}
      inline={false}
      canReorder
      editingRowId={null}
      setEditingRowId={() => undefined}
      onOpen={() => undefined}
      onRowMenu={() => undefined}
      onNewRow={() => 'new'}
      onAddFilter={() => undefined}
    />
  )
}

beforeEach(() => {
  useHome.setState({ locale: 'en' })
  writes.length = 0
  putBlocks([database(['r1', 'r2']), row('r1', 'Middlemarch'), row('r2', 'Persuasion')])
})

afterEach(cleanup)

const calcOf = (name: string): HTMLButtonElement =>
  [...document.querySelectorAll<HTMLButtonElement>('.db-calc')].find((el) =>
    el.getAttribute('aria-label')?.includes(name)
  ) as HTMLButtonElement

describe('the footer of calculations', () => {
  it('says Calcular under every column until one is chosen', async () => {
    await render(<Table />)
    expect([...document.querySelectorAll('.db-calc')].map((el) => el.textContent)).toEqual(['Calcular', 'Calcular', 'Calcular'])
    expect(await seriousViolations()).toEqual([])
  })

  it('cycles a number column through soma, média, mín, máx, contagem and none, stored in the view', async () => {
    await render(<Table />)
    const seen: string[] = []
    for (let i = 0; i < 6; i++) {
      await act(async () => calcOf('Pages').click())
      await settle()
      seen.push(calcOf('Pages').textContent ?? '')
    }
    expect(seen).toEqual(['Soma 2.114,5', 'Média 1.057,25', 'Mín 880', 'Máx 1.234,5', 'Contagem 2', 'Calcular'])
    expect(L.normalizeDatabase(getBlock('db')).views[0].footer).toEqual({})
  })

  it('counts filled cells of a text column', async () => {
    await render(<Table />)
    for (let i = 0; i < 3; i++) await act(async () => calcOf('Author').click())
    await settle()
    expect(L.normalizeDatabase(getBlock('db')).views[0].footer).toEqual({ author: 'filled' })
    expect(calcOf('Author').textContent).toBe('Preenchidos 0')
  })
})
