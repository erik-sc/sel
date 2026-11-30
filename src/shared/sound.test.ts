import { describe, expect, it } from 'vitest'
import { syncedAtOf } from './settings'
import { SOUND_SETTING, soundsOn, withSounds } from './sound'

describe('the Sons setting', () => {
  it('is off unless explicitly on', () => {
    expect(soundsOn(null)).toBe(false)
    expect(soundsOn(undefined)).toBe(false)
    expect(soundsOn({})).toBe(false)
    expect(soundsOn({ sounds: 'yes' })).toBe(false)
    expect(soundsOn([true])).toBe(false)
    expect(soundsOn({ sounds: true })).toBe(true)
  })

  it('keeps the rest of the stored appearance (a 0.15 device still reads it)', () => {
    const stored = { light: { '--accent': '#000' }, presetId: 'zen' }
    expect(withSounds(stored, true)).toEqual({ light: { '--accent': '#000' }, presetId: 'zen', sounds: true })
    expect(withSounds(withSounds(stored, true), false)).toEqual({ light: { '--accent': '#000' }, presetId: 'zen', sounds: false })
    expect(withSounds('junk', true)).toEqual({ sounds: true })
  })

  it('syncs: writing it stamps the time of the change', () => {
    expect(syncedAtOf(SOUND_SETTING)).toBe('sync.appearanceAt')
  })
})
