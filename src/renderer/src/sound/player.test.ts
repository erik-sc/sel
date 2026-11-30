// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HAS_SOUNDS, playSound, SOUND_VOLUME, useSound } from './player'

afterEach(() => {
  useSound.setState({ enabled: false })
  vi.restoreAllMocks()
})

describe('playSound', () => {
  it('is quiet', () => {
    expect(SOUND_VOLUME).toBeGreaterThan(0)
    expect(SOUND_VOLUME).toBeLessThanOrEqual(0.4)
  })

  it('plays nothing while Sons is off', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    playSound('done')
    expect(play).not.toHaveBeenCalled()
  })

  it('never throws, with or without files', () => {
    useSound.setState({ enabled: true })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      throw new Error('no audio device')
    })
    for (const event of ['done', 'delete', 'sync', 'add', 'drop', 'error'] as const) expect(() => playSound(event)).not.toThrow()
  })

  it('stays silent when this build has no files (the repository ships none)', () => {
    if (HAS_SOUNDS) return
    useSound.setState({ enabled: true })
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    playSound('done')
    expect(play).not.toHaveBeenCalled()
  })
})
