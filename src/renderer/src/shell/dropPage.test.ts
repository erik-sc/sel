// @vitest-environment happy-dom
// Sidebar drag & drop (actions.dropPage): the edges of a note reorder among its siblings, the middle
// makes the dragged note its subpage, never into the dragged note's own subpages, and the old place
// is kept for "Desfazer".
import { act } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Block } from '@shared/types'
import { fakeApi } from '@/a11y/testing'
import { getBlock, putBlocks } from '@/store/blocks'
import { ROOT, useTree } from '@/store/tree'
import { dropPage, movePageBack } from './actions'

vi.mock('@/store/tree', async (original) => ({
  ...(await original<typeof import('@/store/tree')>()),
  refreshTree: () => Promise.resolve()
}))

const page = (id: string, parentId: string | null, content: string[] = []): Block => ({
  id,
  type: 'page',
  parentId,
  content,
  props: { title: [[id]] },
  createdAt: 0,
  updatedAt: 0,
  trashedAt: null
})

beforeAll(() => {
  ;(window as unknown as { api: unknown }).api = fakeApi({ 'blocks.getMany': [], 'blocks.apply': [] })
})

beforeEach(async () => {
  // Notas: p1 (with c1 inside), p2, p3.
  await act(async () => putBlocks([page('p1', null, ['c1']), page('c1', 'p1'), page('p2', null), page('p3', null)]))
  useTree.setState({ children: { [ROOT]: ['p1', 'p2', 'p3'], p1: ['c1'] } })
})

describe('dropping a note in the sidebar', () => {
  it('in the middle of another note makes it a subpage, at the end of that note', async () => {
    const from = await dropPage('p3', 'p1', 'inside')
    expect(from).toEqual({ parentId: null, afterId: 'p2' })
    expect(getBlock('p3')?.parentId).toBe('p1')
    expect(getBlock('p1')?.content).toEqual(['c1', 'p3'])
  })

  it('on an edge puts it among the target note siblings, in the target parent', async () => {
    const from = await dropPage('c1', 'p2', 'before')
    expect(from).toEqual({ parentId: 'p1', afterId: null })
    expect(getBlock('c1')?.parentId).toBeNull()
    expect(getBlock('p1')?.content).toEqual([])
  })

  it('never into its own subpage, nor into itself', async () => {
    expect(await dropPage('p1', 'c1', 'inside')).toBeNull()
    expect(await dropPage('p1', 'c1', 'after')).toBeNull()
    expect(await dropPage('p1', 'p1', 'inside')).toBeNull()
    expect(getBlock('p1')?.parentId).toBeNull()
    expect(getBlock('c1')?.parentId).toBe('p1')
  })

  it('dropped where it already is, nothing moves', async () => {
    expect(await dropPage('p2', 'p1', 'after')).toBeNull()
    expect(await dropPage('p2', 'p3', 'before')).toBeNull()
    expect(await dropPage('c1', 'p1', 'inside')).toBeNull()
  })

  it('the Tasks database goes into any live note, never into a database, a row or the trash', async () => {
    const tasks: Block = { ...page('tasks', null), type: 'database', props: { title: [['Tarefas']], system: 'tasks' } }
    const table: Block = { ...page('table', null, ['row']), type: 'database' }
    const trashed: Block = { ...page('gone', null), trashedAt: 1 }
    await act(async () => putBlocks([tasks, table, page('row', 'table'), trashed]))
    useTree.setState({ children: { [ROOT]: ['p1', 'p2', 'p3', 'tasks', 'table'], p1: ['c1'] } })
    expect(await dropPage('tasks', 'row', 'inside')).toBeNull()
    expect(await dropPage('tasks', 'gone', 'inside')).toBeNull()
    expect(getBlock('tasks')?.parentId).toBeNull()
    expect(await dropPage('tasks', 'c1', 'inside')).not.toBeNull()
    expect(getBlock('tasks')?.parentId).toBe('c1')
    expect(await dropPage('tasks', 'p2', 'inside')).not.toBeNull()
    expect(getBlock('tasks')?.parentId).toBe('p2')
  })

  it('"Desfazer" puts it back where it was', async () => {
    const from = await dropPage('c1', 'p3', 'inside')
    expect(getBlock('c1')?.parentId).toBe('p3')
    if (!from) throw new Error('expected a move')
    await movePageBack('c1', from)
    expect(getBlock('c1')?.parentId).toBe('p1')
    expect(getBlock('p1')?.content).toEqual(['c1'])
    expect(getBlock('p3')?.content).toEqual([])
  })
})
