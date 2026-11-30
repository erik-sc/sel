// @vitest-environment happy-dom
// Pages written before 1.0.0 may hold blocks it no longer offers: an equation (LaTeX) and blocks
// set side by side in columns (`beside`). They open and show what they hold, as plain content.
import { act } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { Block, BlockProps, BlockType } from '@shared/types'
import { cleanup, fakeApi, render } from '@/a11y/testing'
import { putBlocks } from '@/store/blocks'
import { BlockList } from './BlockView'
import { EditorContext } from './context'
import { EditorController } from './controller'
import { detectBlockShortcut, parseMarkdownBlocks } from './markdown'
import { isEditable } from './structure'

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

const PAGE: Block[] = [
  block('pg', 'page', '', { title: [['Old page']] }, ['e', 'r1', 'r2', 'r3']),
  block('e', 'equation', 'pg', { title: [['E = mc^2']] }),
  block('r1', 'text', 'pg', { title: [['One']] }),
  block('r2', 'text', 'pg', { title: [['Two']], beside: true }, ['k']),
  block('k', 'text', 'r2', { title: [['Inside two']] }),
  block('r3', 'text', 'pg', { title: [['Three']], beside: true })
]

beforeAll(() => {
  ;(window as unknown as { api: unknown }).api = fakeApi({ 'blocks.getMany': [], 'blocks.apply': [] })
})

afterEach(async () => {
  await cleanup()
})

async function page(): Promise<HTMLElement> {
  await act(async () => putBlocks(PAGE))
  const ctrl = new EditorController('pg')
  return render(
    <EditorContext.Provider value={{ ctrl, onOpenPage: () => undefined }}>
      <BlockList ids={['e', 'r1', 'r2', 'r3']} top />
    </EditorContext.Provider>
  )
}

describe('blocks 1.0.0 no longer offers', () => {
  it('shows an equation as its source text', async () => {
    const host = await page()
    const equation = host.querySelector('[data-block-id="e"]')
    expect(equation?.querySelector('pre.blk-legacy-source')?.textContent).toBe('E = mc^2')
  })

  it('shows blocks that were side by side one after another, children and all', async () => {
    const host = await page()
    expect(host.querySelector('.blk-beside')).toBeNull()
    const order = [...host.querySelectorAll('[data-block-id]')].map((el) => el.getAttribute('data-block-id'))
    expect(order).toEqual(['e', 'r1', 'r2', 'k', 'r3'])
    expect(host.textContent).toContain('Inside two')
  })

  it('makes no new equation: $$ is no shortcut, pasted display math is LaTeX code', () => {
    expect(detectBlockShortcut('$$')).toBeNull()
    expect(parseMarkdownBlocks('$$\nx^2\n$$').map((b) => [b.type, b.props?.language])).toEqual([['code', 'latex']])
  })

  it('does not put the caret in an old equation', () => {
    expect(isEditable(PAGE[1])).toBe(false)
  })
})
