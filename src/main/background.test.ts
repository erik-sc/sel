import { describe, expect, it } from 'vitest'
import { windowBackground } from './background'

describe('windowBackground', () => {
  it('uses the wallpaper base of the theme about to be rendered', () => {
    expect(windowBackground(false)).toBe('#f0ede6')
    expect(windowBackground(true)).toBe('#171614')
  })
})
