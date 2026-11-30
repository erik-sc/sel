// The language sel speaks: Brazilian Portuguese since 1.0.0, whatever the system's. Pure.

/** The `Intl` locale of every word, date and number the windows write. */
export const APP_LOCALE = 'pt-BR'

let displayLocale: string | undefined

/**
 * Sets the locale the database formatters (shared/database/dates.ts, values.ts) use when a caller
 * names none. The windows set it to `APP_LOCALE` at start; the main process leaves it unset, so
 * what MCP and the export write keeps the system's format.
 */
export function setDisplayLocale(locale: string | undefined): void {
  displayLocale = locale
}

/** The locale a caller named, else the one set for this process (undefined: the system's). */
export function localeOr(locale: string | undefined): string | undefined {
  return locale ?? displayLocale
}
