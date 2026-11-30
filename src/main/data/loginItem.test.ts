// The alarms (removed in 1.0.0) could start sel with the computer, hidden in the tray. Nothing
// turns that off in the app any more, so 1.0.0 takes it back once it finds it on.
import { describe, expect, it } from 'vitest'
import { clearOldLoginItem, OLD_HIDDEN_FLAG } from './loginItem'

function fakeApp(on: boolean) {
  const calls: unknown[] = []
  return {
    calls,
    getLoginItemSettings: (options: { args: string[] }) => ({ openAtLogin: on && options.args[0] === OLD_HIDDEN_FLAG }),
    setLoginItemSettings: (settings: unknown) => void calls.push(settings)
  }
}

describe('the login item of the removed alarms', () => {
  it('is turned off when it is on', () => {
    const app = fakeApp(true)
    expect(clearOldLoginItem(app)).toBe(true)
    expect(app.calls).toEqual([{ openAtLogin: false, args: [OLD_HIDDEN_FLAG] }])
  })

  it('is left alone when it is off', () => {
    const app = fakeApp(false)
    expect(clearOldLoginItem(app)).toBe(false)
    expect(app.calls).toEqual([])
  })
})
