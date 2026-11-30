import { describe, expect, it } from 'vitest'
import { fnv1a, identicon } from './identicon'

describe('fnv1a', () => {
  it('is the 32-bit FNV-1a of the text, as the POC computes it', () => {
    // Reference values of FNV-1a 32 (offset 2166136261, prime 16777619).
    expect(fnv1a('')).toBe(2166136261)
    expect(fnv1a('a')).toBe(0xe40c292c)
    expect(fnv1a('foobar')).toBe(0xbf9cf968)
  })
})

describe('identicon', () => {
  it('draws the same icon for the same id', () => {
    expect(identicon('abc123')).toEqual(identicon('abc123'))
    expect(identicon('abc123').svg).toBe(identicon('abc123').svg)
  })

  it('differs between ids', () => {
    expect(identicon('page-one').svg).not.toBe(identicon('page-two').svg)
  })

  it('takes its hue from the hash of the id', () => {
    const icon = identicon('tarefas')
    expect(icon.hue).toBe(fnv1a('tarefas') % 360)
    expect(icon.color).toBe(`hsl(${icon.hue} 30% 58%)`)
    expect(icon.background).toBe(`color-mix(in srgb, ${icon.color} 20%, var(--sheet))`)
  })

  it('is mirrored on the vertical axis of a 5×5 grid', () => {
    for (const id of ['a', 'tarefas', 'sr', 'aux', 'x9-Kd_02', 'Z']) {
      const { cells } = identicon(id)
      expect(cells).toHaveLength(5)
      for (const row of cells) {
        expect(row).toHaveLength(5)
        expect(row[0]).toBe(row[4])
        expect(row[1]).toBe(row[3])
      }
    }
  })

  it('fills the cells from the bits of a second hash, column by column', () => {
    const bits = fnv1a('tarefas·')
    const { cells } = identicon('tarefas')
    for (let x = 0; x < 3; x++) for (let y = 0; y < 5; y++) expect(cells[y][x]).toBe(((bits >> (x * 5 + y)) & 1) === 1)
  })

  it('writes one square per filled cell', () => {
    const { cells, svg } = identicon('candidaturas')
    const filled = cells.flat().filter(Boolean).length
    expect(svg.match(/<rect /g)?.length ?? 0).toBe(filled)
    expect(svg).toContain('viewBox="0 0 5 5"')
  })
})
