import { describe, expect, it } from 'vitest'
import { ancestorsToOpen } from './PageTree'

describe('opening a note', () => {
  it('opens the notes above it in the tree, not a database above a row', () => {
    expect(
      ancestorsToOpen([
        { id: 'casa', type: 'page' },
        { id: 'afazeres', type: 'database' }
      ])
    ).toEqual(['casa'])
    expect(ancestorsToOpen([])).toEqual([])
  })
})
