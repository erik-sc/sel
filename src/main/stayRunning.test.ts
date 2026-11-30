// Agreed for 1.0.0 (plan of stage 1, 2026-11-30): what the alarms did for the phone connector is
// kept on its own, without any alarm: sel stays in the notification area when its windows close,
// and starts with the computer, hidden, when `mcp.stayRunning` is on.
import { describe, expect, it } from 'vitest'
import { openTestDatabase } from './db/testing'
import { dropRemovedSettings } from './data/removedSettings'
import { HIDDEN_FLAG, loginItemFor, startsHidden, staysRunning } from './stayRunning'
import { MCP_STAY_KEY, cleanMcpSetting } from '../shared/mcp'

describe('staying running for the phone connector', () => {
  it('reads the setting, off unless it is true', () => {
    expect(staysRunning(() => true)).toBe(true)
    for (const value of [false, null, 'yes', 1]) expect(staysRunning(() => value)).toBe(false)
    expect(cleanMcpSetting(MCP_STAY_KEY, true)).toBe(true)
    expect(cleanMcpSetting(MCP_STAY_KEY, 'on')).toBeUndefined()
  })

  it('starts hidden only when asked at login and still on', () => {
    expect(startsHidden(['sel.exe', HIDDEN_FLAG], true)).toBe(true)
    expect(startsHidden(['sel.exe', HIDDEN_FLAG], false)).toBe(false)
    expect(startsHidden(['sel.exe'], true)).toBe(false)
  })

  it('registers the login item only for the installed app, with the hidden flag', () => {
    expect(loginItemFor(true, { packaged: true, platform: 'win32' })).toEqual({ openAtLogin: true, args: [HIDDEN_FLAG] })
    expect(loginItemFor(false, { packaged: true, platform: 'win32' })).toEqual({ openAtLogin: false, args: [HIDDEN_FLAG] })
    expect(loginItemFor(true, { packaged: false, platform: 'win32' })).toBeNull()
    expect(loginItemFor(true, { packaged: true, platform: 'linux' })).toBeNull()
  })

  it('keeps the choice made in 0.15 (the alarms’ tray) when their settings are dropped', () => {
    const { repo, db } = openTestDatabase()
    repo.setSetting('alarms.tray', true)
    dropRemovedSettings(db)
    expect(repo.getSetting(MCP_STAY_KEY)).toBe(true)
    expect(repo.getSetting('alarms.tray')).toBeNull()
    const other = openTestDatabase()
    other.repo.setSetting('alarms.tray', false)
    dropRemovedSettings(other.db)
    expect(other.repo.getSetting(MCP_STAY_KEY)).toBeNull()
  })
})
