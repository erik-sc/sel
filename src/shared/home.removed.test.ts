import { describe, expect, it } from 'vitest'
import { cleanHome } from './home'

describe('a home on a screen 1.0.0 removed', () => {
  it('a stored home of _notebook reads as Today', () => {
    expect(cleanHome({ kind: 'screen', route: '_notebook' })).toEqual({ kind: 'screen', route: '_today' })
  })
})
