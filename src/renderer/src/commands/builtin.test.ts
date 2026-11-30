import { describe, expect, it, vi } from 'vitest'
import { COMMANDS } from '@shared/commands'

// The commands' modules read the platform and listen for changes as they load.
vi.stubGlobal('window', { api: { clientId: 'w', onChange: () => () => {}, app: { platform: 'win32' } } })
const { BUILTIN_COMMANDS } = await import('./builtin')

describe('the built-in commands', () => {
  it('list the commands with a palette entry and the shell’s own, in this order with no query', () => {
    expect(BUILTIN_COMMANDS.map((command) => command.id)).toEqual([
      'new-page',
      'quick-find',
      'find-in-page',
      'go-home',
      'open-today',
      'open-calendar',
      'open-tasks',
      'add-task',
      'refine-tasks',
      'select-all-tasks',
      'new-tab',
      'close-tab',
      'reopen-tab',
      'next-tab',
      'prev-tab',
      'go-back',
      'go-forward',
      'new-window',
      'toggle-sidebar',
      'customize-sidebar',
      'open-trash',
      'open-archive',
      'toggle-theme',
      'theme-light',
      'theme-dark',
      'theme-system',
      'page-export-markdown',
      'import-markdown',
      'page-duplicate',
      'page-favorite',
      'page-unfavorite',
      'page-archive',
      'page-unarchive',
      'page-full-width',
      'page-normal-width',
      'page-new-window',
      'open-settings',
      'settings-general',
      'settings-sidebar',
      'settings-sync',
      'settings-today',
      'settings-mcp',
      'keyboard-shortcuts'
    ])
  })

  it('give each command with a palette entry its spec’s title and its shortcut', () => {
    const byId = new Map(BUILTIN_COMMANDS.map((command) => [command.id, command]))
    for (const spec of COMMANDS) {
      if (!('palette' in spec)) continue
      expect(byId.get(spec.id)?.title, spec.id).toBe(spec.palette.title)
      expect(byId.get(spec.id)?.shortcut, spec.id).toBe('shortcut' in spec ? spec.shortcut.accelerator : undefined)
    }
  })
})
