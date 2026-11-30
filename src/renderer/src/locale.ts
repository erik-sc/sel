// The windows speak Brazilian Portuguese (shared/locale.ts). Imported first by main.tsx, so the
// database formatters write dates and numbers the pt-BR way before any module formats one.
import { APP_LOCALE, setDisplayLocale } from '@shared/locale'

setDisplayLocale(APP_LOCALE)
if (typeof document !== 'undefined') document.documentElement.lang = APP_LOCALE
