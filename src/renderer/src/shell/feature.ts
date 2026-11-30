// The shell's own commands (CORE_COMMANDS in src/shared/commands.ts): tabs, finding, the panels,
// the theme, settings, and opening a page.
import { openPalette } from '@/commands/store'
import { defineFeature } from '@/feature'
import { openShortcuts } from '@/shortcuts/gate'
import {
  activeTab,
  closeTab,
  cycleTab,
  goBack,
  goForward,
  isBlockId,
  newTab,
  openPage,
  reopenTab,
  selectTabAt,
  tabPage
} from '@/store/tabs'
import { setQuickFindOpen, setSettingsOpen, toggleTheme } from '@/store/ui'
import { createPage, reportError } from './actions'
import { openFind } from './findStore'
import { showOrHideSidebar } from './panels'

export const shellFeature = defineFeature({
  id: 'shell',
  menu: {
    'new-page': { run: () => void createPage(null).catch(reportError('criar a nota')) },
    'new-tab': { run: () => newTab() },
    'close-tab': { run: () => closeTab() },
    'next-tab': { run: () => cycleTab(1) },
    'prev-tab': { run: () => cycleTab(-1) },
    'quick-find': { run: () => setQuickFindOpen(true) },
    'find-in-page': {
      run: () => openFind(window.getSelection()?.toString())
    },
    'command-palette': { run: () => openPalette() },
    'keyboard-shortcuts': { run: () => openShortcuts() },
    'toggle-sidebar': { run: () => showOrHideSidebar() },
    'toggle-theme': { run: () => toggleTheme() },
    'go-back': { run: () => goBack() },
    'go-forward': { run: () => goForward() },
    'open-settings': { run: () => setSettingsOpen(true) },
    'reopen-tab': { run: () => reopenTab() },
    'new-window': {
      run: () => void window.api.app.newWindow(tabPage(activeTab()) ?? undefined).catch(reportError('abrir uma nova janela'))
    },
    'open-page': {
      run: (arg) => {
        if (isBlockId(arg)) openPage(arg)
      }
    },
    'select-tab': {
      run: (arg) => {
        if (typeof arg === 'number') selectTabAt(arg)
      }
    }
  }
})
