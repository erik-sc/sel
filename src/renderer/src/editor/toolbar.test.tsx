// @vitest-environment happy-dom
// The note toolbar (NoteToolbar.tsx): text, heading, task list, table and sub-page, inserted at
// the end of the note when nothing is being edited.
import { act } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Block, BlockProps, BlockType } from '@shared/types'
import { fakeApi } from '@/a11y/testing'
import { getBlock, putBlocks } from '@/store/blocks'
import { EditorController } from './controller'

const block = (id: string, type: BlockType, parentId: string, props: BlockProps = {}, content: string[] = []): Block => ({
  id,
  type,
  parentId,
  content,
  props,
  createdAt: 0,
  updatedAt: 0,
  trashedAt: null
})

beforeAll(() => {
  ;(window as unknown as { api: unknown }).api = fakeApi({ 'blocks.getMany': [], 'blocks.apply': [] })
})

async function note(): Promise<EditorController> {
  await act(async () => putBlocks([block('pg', 'page', '', { title: [['Nota']] }, ['a']), block('a', 'text', 'pg', { title: [['Um']] })]))
  return new EditorController('pg')
}

describe('the note toolbar', () => {
  it('adds a heading at the end of the note', async () => {
    const ctrl = await note()
    const id = ctrl.insertFromToolbar('heading')
    expect(id).toBeTruthy()
    expect(getBlock(id as string)?.type).toBe('heading_2')
    expect(getBlock('pg')?.content.at(-1)).toBe(id)
  })

  it('adds a task list: a database whose rows have a box and a date', async () => {
    const ctrl = await note()
    const id = ctrl.insertFromToolbar('tasks') as string
    const db = getBlock(id)
    expect(db?.type).toBe('database')
    const types = Object.values(db?.props.schema ?? {}).map((p) => p.type)
    expect(types).toEqual(['title', 'checkbox', 'date'])
    expect(db?.props.views?.[0].type).toBe('list')
  })

  it('adds a table', async () => {
    const ctrl = await note()
    const id = ctrl.insertFromToolbar('table') as string
    expect(getBlock(id)?.props.views?.[0].type).toBe('table')
  })

  it('adds a sub-page and opens it', async () => {
    const ctrl = await note()
    const opened: string[] = []
    ctrl.onOpenPage = (id) => opened.push(id)
    const id = ctrl.insertFromToolbar('subpage') as string
    expect(getBlock(id)?.type).toBe('page')
    expect(getBlock(id)?.parentId).toBe('pg')
    expect(opened).toEqual([id])
  })
})
