// @vitest-environment happy-dom
// Running an item of the `/` menu (typingHooks.runSlash): an empty paragraph is replaced, a
// paragraph with text keeps it and the new block goes after; "Data de hoje" writes the date.
import { act } from 'react'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Block, BlockProps, BlockType } from '@shared/types'
import { fakeApi } from '@/a11y/testing'
import { useQuickAddFocus } from '@/database/quickAddFocus'
import { getBlock, putBlocks } from '@/store/blocks'
import { SLASH_ITEMS, todayInWords, type SlashItem } from './blockTypes'
import { textOf } from './richtext-dom'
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

const item = (id: string): SlashItem => {
  const found = SLASH_ITEMS.find((i) => i.id === id)
  if (!found) throw new Error(id)
  return found
}

beforeAll(() => {
  ;(window as unknown as { api: unknown }).api = fakeApi({ 'blocks.getMany': [], 'blocks.apply': [] })
})

beforeEach(() => useQuickAddFocus.setState({ databaseId: null, serial: 0 }))

/** A note whose second block reads `text`, with the menu open on the `/query` at its end. */
async function typed(text: string, query = ''): Promise<EditorController> {
  const full = `${text}/${query}`
  await act(async () =>
    putBlocks([
      block('pg', 'page', '', { title: [['Nota']] }, ['a', 'b', 'c']),
      block('a', 'text', 'pg', { title: [['Antes']] }),
      block('b', 'text', 'pg', { title: [[full]] }),
      block('c', 'text', 'pg', { title: [['Depois']] })
    ])
  )
  const ctrl = new EditorController('pg')
  ctrl.ui.setState({ slash: { blockId: 'b', from: text.length, hasSlash: true, query, index: 0, rect: new DOMRect() } })
  return ctrl
}

const content = (): string[] => getBlock('pg')?.content ?? []

describe('the / menu in an empty paragraph', () => {
  it('turns it into a heading', async () => {
    const ctrl = await typed('', 'tit')
    ctrl.runSlash(item('title'))
    expect(getBlock('b')?.type).toBe('heading_2')
    expect(getBlock('b')?.props.title).toEqual([])
    expect(ctrl.ui.getState().slash).toBeNull()
  })

  it('replaces it with a task list whose "Novo item" takes the caret', async () => {
    const ctrl = await typed('', 'tarefa')
    ctrl.runSlash(item('tasks'))
    const id = content()[1]
    expect(getBlock('b')).toBeUndefined()
    expect(getBlock(id)?.type).toBe('database')
    expect(Object.values(getBlock(id)?.props.schema ?? {}).map((p) => p.type)).toEqual(['title', 'checkbox', 'date'])
    expect(useQuickAddFocus.getState().databaseId).toBe(id)
  })

  it('replaces it with a table', async () => {
    const ctrl = await typed('')
    ctrl.runSlash(item('table'))
    expect(content()).toHaveLength(3)
    expect(getBlock(content()[1])?.props.views?.[0].type).toBe('table')
  })

  it('replaces it with a sub-page and opens it', async () => {
    const ctrl = await typed('', 'sub')
    const opened: string[] = []
    ctrl.onOpenPage = (id) => opened.push(id)
    ctrl.runSlash(item('subpage'))
    expect(getBlock(content()[1])?.type).toBe('page')
    expect(opened).toEqual([content()[1]])
  })
})

describe('the / menu in the middle of a sentence', () => {
  it('keeps the text and puts the new block after it', async () => {
    const ctrl = await typed('Comprar pão ', 'tab')
    ctrl.runSlash(item('table'))
    expect(textOf(getBlock('b')?.props.title ?? [])).toBe('Comprar pão ')
    expect(content()[2]).not.toBe('c')
    expect(getBlock(content()[2])?.type).toBe('database')
    expect(content()[3]).toBe('c')
  })

  it('adds a heading after instead of turning the paragraph', async () => {
    const ctrl = await typed('Uma frase')
    ctrl.runSlash(item('title'))
    expect(getBlock('b')?.type).toBe('text')
    expect(getBlock(content()[2])?.type).toBe('heading_2')
  })
})

describe('Data de hoje', () => {
  it('writes the date where the slash was', async () => {
    const ctrl = await typed('Reunião em ', 'hoje')
    ctrl.runSlash(item('today'))
    expect(textOf(getBlock('b')?.props.title ?? [])).toBe(`Reunião em ${todayInWords()} `)
    expect(content()).toEqual(['a', 'b', 'c'])
  })

  it('in an empty paragraph, writes just the date', async () => {
    const ctrl = await typed('')
    ctrl.runSlash(item('today'))
    expect(textOf(getBlock('b')?.props.title ?? [])).toBe(`${todayInWords()} `)
  })

  it('leaves a space after a word it follows', async () => {
    const ctrl = await typed('Hoje:')
    ctrl.runSlash(item('today'))
    expect(textOf(getBlock('b')?.props.title ?? [])).toBe(`Hoje: ${todayInWords()} `)
  })
})

describe('the note toolbar', () => {
  it('hands the caret of a new task list to its "Novo item"', async () => {
    const ctrl = await typed('x')
    const id = ctrl.insertFromToolbar('tasks')
    expect(useQuickAddFocus.getState().databaseId).toBe(id)
  })
})
