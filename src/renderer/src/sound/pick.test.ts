import { describe, expect, it } from 'vitest'
import { pickVariant } from './pick'

/** An RNG that returns the given values in turn. */
function sequence(...values: number[]): () => number {
  let i = 0
  return () => values[i++ % values.length]
}

describe('pickVariant', () => {
  it('has nothing to pick from an empty list', () => {
    expect(pickVariant(0, null, Math.random)).toBe(-1)
  })

  it('always picks the only variant, even twice in a row', () => {
    expect(pickVariant(1, null, sequence(0.9))).toBe(0)
    expect(pickVariant(1, 0, sequence(0.9))).toBe(0)
  })

  it('picks by the random number among all variants the first time', () => {
    expect(pickVariant(3, null, sequence(0))).toBe(0)
    expect(pickVariant(3, null, sequence(0.5))).toBe(1)
    expect(pickVariant(3, null, sequence(0.99))).toBe(2)
  })

  it('never repeats the last variant when there are two or more', () => {
    expect(pickVariant(2, 0, sequence(0))).toBe(1)
    expect(pickVariant(2, 1, sequence(0.99))).toBe(0)
    expect(pickVariant(3, 1, sequence(0))).toBe(0)
    expect(pickVariant(3, 1, sequence(0.6))).toBe(2)
    expect(pickVariant(3, 0, sequence(0))).toBe(1)
  })

  it('reaches every variant over many plays without immediate repeats', () => {
    let state = 7
    const rng = (): number => {
      state = (state * 16807) % 2147483647
      return (state - 1) / 2147483646
    }
    const seen = new Set<number>()
    let last: number | null = null
    for (let i = 0; i < 500; i++) {
      const next = pickVariant(4, last, rng)
      expect(next).not.toBe(last)
      seen.add(next)
      last = next
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3])
  })

  it('stays in range when the RNG returns its upper edge or a forgotten last', () => {
    expect(pickVariant(3, null, sequence(1))).toBe(2)
    expect(pickVariant(3, 9, sequence(0.4))).toBe(1)
  })
})
