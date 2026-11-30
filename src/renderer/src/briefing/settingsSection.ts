// The Calendário section of Settings (see shell/settingsSections.ts). Leaf data: the panel is fetched
// when shown. The id stays 'today' (the section a stored link or Hoje's "Calendários…" opens).
import { settingsSection } from '@/shell/sectionSpec'
import { lazyPanel } from '@/ui/lazyPanel'

export const TODAY_SECTION = settingsSection({
  id: 'today',
  label: 'Calendário',
  keywords: ['calendar', 'calendário', 'google', 'agenda', 'hoje', 'today', 'ical'],
  order: 90,
  Section: lazyPanel(() => import('./CalendarSettings').then((module) => module.CalendarSection)),
  withDialog: true
})
