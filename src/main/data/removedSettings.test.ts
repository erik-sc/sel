// The settings of the features 1.0.0 removed are dropped once the database opens; the rest stays,
// including what is data the user may want back (who they share bills with) and what a kept part
// still reads. Settings that arrive by sync from a device still on 0.15 are read without them.
import { describe, expect, it } from 'vitest'
import { openTestDatabase } from '../db/testing'
import { parseHome, parseSidebar } from '../sync/format'
import { sidebarOrder } from '../../shared/sidebar'
import { dropRemovedSettings, REMOVED_SETTING_PREFIXES } from './removedSettings'

describe('the settings of removed features', () => {
  it('drops every removed feature’s setting and keeps the rest', () => {
    const { repo, db } = openTestDatabase()
    const gone = [
      'herman.enabled',
      'sky.enabled',
      'ai.language',
      'pomodoro.focus',
      'alarms.tray',
      'meetings.model',
      'notebook.bell',
      'activity.enabled',
      'briefing.phraseDay',
      'briefing.traditions',
      'tasks.refineTime',
      'shell.focusDim'
    ]
    const kept = [
      'sync.remoteUrl',
      'home',
      'appearance',
      'history.enabled',
      'finance.household',
      'briefing.phrasesDatabaseId',
      'briefing.name',
      'tasks.refineMark',
      'shell.startup'
    ]
    for (const key of [...gone, ...kept]) repo.setSetting(key, key === 'home' ? { kind: 'screen', route: '_today' } : 'x')
    expect(dropRemovedSettings(db)).toBe(gone.length)
    for (const key of gone) expect(repo.getSetting(key), key).toBeNull()
    for (const key of kept) expect(repo.getSetting(key), key).not.toBeNull()
    expect(dropRemovedSettings(db)).toBe(0)
  })

  it('names every removed feature', () => {
    for (const prefix of ['herman.', 'ai.', 'sky.', 'notebook.', 'pomodoro.', 'alarms.', 'meetings.', 'activity.']) {
      expect(REMOVED_SETTING_PREFIXES).toContain(prefix)
    }
  })

  it('reads the synced settings of a device still on 0.15 without the removed parts', () => {
    // Its home was the Meditations: here it is Today.
    expect(parseHome('{"format":1,"updatedAt":5,"value":{"kind":"screen","route":"_notebook"}}').value).toEqual({
      kind: 'screen',
      route: '_today'
    })
    // Its sidebar names items 1.0.0 does not have: the layout is accepted and they are not shown.
    const sidebar = parseSidebar(
      '{"format":1,"updatedAt":5,"value":{"order":["sky","meditations","search","pages"],"hidden":["pomodoro"]}}'
    )
    expect(sidebar.value?.order).toContain('sky')
    expect(sidebarOrder(sidebar.value)).not.toContain('sky')
  })
})
