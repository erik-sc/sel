// The words of the home, in English and in Brazilian Portuguese: the stored language when it is
// one of the two (the AI's answer language, until 1.0.0), else the system's.
// Pure: no React, no DOM.
import type { HomeScreen, StartupMode } from '../../../shared/home'

export type HomeLocale = 'en' | 'pt-BR'

export interface HomeCopy {
  home: string
  /** The Home button when no home is chosen yet. */
  choose: string
  /** The Home button when the home page is in the Trash. */
  trashed: string
  /** When the home page is not on this device: deleted, or not synced here yet. */
  missing: string
  setAsHome: string
  removeAsHome: string
  /** Settings → General → Pages. */
  homeLabel: string
  /** Takes the shortcut, as this platform writes it. */
  homeHelp: (shortcut: string) => string
  none: string
  screensGroup: string
  pagesGroup: string
  untitled: string
  startupLabel: string
  startupHelp: string
  startup: Record<StartupMode, string>
  screens: Record<HomeScreen, string>
  /** On the empty state. */
  openHome: string
  saveFailed: string
}

export const HOME_COPY: Record<HomeLocale, HomeCopy> = {
  en: {
    home: 'Home',
    choose: 'Choose a home in Settings',
    trashed: 'The home went to the Trash',
    missing: 'The home page is not on this device',
    setAsHome: 'Set as home',
    removeAsHome: 'Stop being the home',
    homeLabel: 'Home',
    homeHelp: (shortcut) => `What the Home button opens (${shortcut}). The same on every synced device.`,
    none: 'None',
    screensGroup: 'Screens',
    pagesGroup: 'Pages',
    untitled: 'Untitled',
    startupLabel: 'When sel opens',
    startupHelp: 'On this device only.',
    startup: { tabs: 'Restore tabs', home: 'Open the home', both: 'Both, home first' },
    screens: { _today: 'Today', _calendar: 'Calendar' },
    openHome: 'Open the home',
    saveFailed: 'The home could not be saved.'
  },
  'pt-BR': {
    home: 'Início',
    choose: 'Escolha um início em Ajustes',
    trashed: 'A nota de início foi para a lixeira',
    missing: 'A nota de início não está neste dispositivo',
    setAsHome: 'Definir como início',
    removeAsHome: 'Deixar de ser o início',
    homeLabel: 'Início',
    homeHelp: (shortcut) => `O que o botão Início abre (${shortcut}). O mesmo em todos os dispositivos sincronizados.`,
    none: 'Nenhuma',
    screensGroup: 'Telas',
    pagesGroup: 'Notas',
    untitled: 'Sem título',
    startupLabel: 'Ao abrir o sel',
    startupHelp: 'Só neste dispositivo.',
    startup: { tabs: 'Restaurar abas', home: 'Abrir o início', both: 'Os dois (início primeiro)' },
    screens: { _today: 'Hoje', _calendar: 'Calendário' },
    openHome: 'Abrir o início',
    saveFailed: 'Não foi possível salvar o início.'
  }
}

/** sel speaks Brazilian Portuguese since 1.0.0, whatever the system's language; the arguments are kept for the callers. */
export function homeLocale(_aiLanguage: unknown, _systemLocale: string | undefined): HomeLocale {
  return 'pt-BR'
}
