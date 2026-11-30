import { describe, expect, it } from 'vitest'
import type { Block } from '@shared/types'
import { pageLinkSubtitle } from './pageLinkSubtitle'

const block = (id: string, type: Block['type'], title = '', trashed = false): Block =>
  ({
    id,
    type,
    parentId: 'p',
    content: [],
    props: { title: title ? [[title]] : [] },
    createdAt: 0,
    updatedAt: 0,
    trashedAt: trashed ? 1 : null
  }) as Block

describe('the subtitle of a subpage link', () => {
  it('counts the subpages', () => {
    expect(pageLinkSubtitle([block('a', 'page'), block('b', 'text', 'Olá'), block('c', 'database')])).toBe('2 subpáginas')
    expect(pageLinkSubtitle([block('a', 'page')])).toBe('1 subpágina')
    expect(pageLinkSubtitle([block('a', 'page', '', true), block('b', 'text', 'Olá  mundo')])).toBe('Olá mundo')
  })

  it('says what the note starts with, or that it is empty', () => {
    expect(pageLinkSubtitle([block('a', 'text'), block('b', 'heading_1', 'Plano')])).toBe('Plano')
    expect(pageLinkSubtitle([])).toBe('Nota vazia')
    expect(pageLinkSubtitle([undefined])).toBe('')
  })
})
