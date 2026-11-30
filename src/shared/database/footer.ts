// The footer of a table (1.0.0): under every column, one calculation the user picks by clicking it
// (numbers: soma, média, mín, máx, contagem; anything else: contagem, vazios, preenchidos). The
// choice is the view's (`DatabaseView.footer`, property id → calculation). Pure: free of Electron,
// React and the store.
import type { Block, DatabaseView, PropertySchema } from '../types'
import { filterTypeOf, numberFormatOf, readCell } from './cell'
import type { CellContext } from './relation'
import { formatNumber, isEmptyValue, type Schema } from './values'

export const FOOTER_CALCS = ['sum', 'average', 'min', 'max', 'count', 'empty', 'filled'] as const
export type FooterCalc = (typeof FOOTER_CALCS)[number]

/** What a number column offers, in the order a click goes through them. */
export const NUMBER_CALCS: readonly FooterCalc[] = ['sum', 'average', 'min', 'max', 'count']
/** What any other column offers. */
export const OTHER_CALCS: readonly FooterCalc[] = ['count', 'empty', 'filled']

/** The word above the value, pt-BR. */
export const FOOTER_LABELS: Record<FooterCalc, string> = {
  sum: 'Soma',
  average: 'Média',
  min: 'Mín',
  max: 'Máx',
  count: 'Contagem',
  empty: 'Vazios',
  filled: 'Preenchidos'
}

export function isFooterCalc(value: unknown): value is FooterCalc {
  return typeof value === 'string' && (FOOTER_CALCS as readonly string[]).includes(value)
}

/** Whether a column adds up as numbers: a number, or a formula or rollup that gives one. */
export function isNumberColumn(prop: PropertySchema, schema?: Schema): boolean {
  return filterTypeOf(prop, schema) === 'number'
}

/** The calculations a column offers. */
export function footerChoices(prop: PropertySchema, schema?: Schema): readonly FooterCalc[] {
  return isNumberColumn(prop, schema) ? NUMBER_CALCS : OTHER_CALCS
}

/** The calculation a click on the footer moves to: the next one, and after the last none (null). */
export function nextFooterCalc(prop: PropertySchema, current: FooterCalc | null | undefined, schema?: Schema): FooterCalc | null {
  const choices = footerChoices(prop, schema)
  const at = current ? choices.indexOf(current) : -1
  return at + 1 < choices.length ? choices[at + 1] : null
}

/**
 * The value of a calculation over `rows`: a number, or null when there is nothing to add up (a
 * sum, an average, a smallest or a largest of no numbers). Counting counts rows; a checkbox is
 * "filled" when ticked.
 */
export function computeFooter(rows: readonly Block[], prop: PropertySchema, calc: FooterCalc, ctx?: CellContext): number | null {
  if (calc === 'count') return rows.length
  if (calc === 'empty' || calc === 'filled') {
    let filled = 0
    for (const row of rows) {
      const value = readCell(row, prop, ctx)
      if (prop.type === 'checkbox' ? value === true : !isEmptyValue(value)) filled++
    }
    return calc === 'filled' ? filled : rows.length - filled
  }
  const numbers: number[] = []
  for (const row of rows) {
    const value = readCell(row, prop, ctx)
    if (typeof value === 'number' && Number.isFinite(value)) numbers.push(value)
  }
  if (!numbers.length) return null
  switch (calc) {
    case 'sum':
      return addUp(numbers)
    case 'average':
      return addUp(numbers) / numbers.length
    case 'min':
      return Math.min(...numbers)
    case 'max':
      return Math.max(...numbers)
  }
}

/** A sum that does not show binary noise: 0.1 + 0.2 is 0.3. */
function addUp(numbers: readonly number[]): number {
  const sum = numbers.reduce((total, n) => total + n, 0)
  return Number.parseFloat(sum.toPrecision(12))
}

/**
 * The value as the footer writes it: counts as whole numbers, the rest in the column's own
 * format (a currency column in reais for pt-BR), "—" when there is nothing to add up.
 */
export function footerText(
  value: number | null,
  calc: FooterCalc,
  prop: PropertySchema,
  schema: Schema,
  ctx?: CellContext,
  locale = 'pt-BR'
): string {
  if (value === null) return '—'
  if (calc === 'count' || calc === 'empty' || calc === 'filled') return formatNumber(value, 'number', { locale })
  return formatNumber(value, numberFormatOf(prop, schema, ctx), { locale })
}

/** The view's footer as stored, kept only where the property exists and offers the calculation. */
export function cleanFooter(raw: unknown, schema: Schema): Record<string, FooterCalc> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, FooterCalc> = {}
  for (const id of Object.keys(raw)) {
    const calc: unknown = (raw as Record<string, unknown>)[id]
    const prop = Object.hasOwn(schema, id) ? schema[id] : undefined
    if (prop && isFooterCalc(calc) && footerChoices(prop, schema).includes(calc)) out[id] = calc
  }
  return out
}

/** The view with `calc` under the column `propertyId` (none: null). */
export function setFooterCalc(view: DatabaseView, propertyId: string, calc: FooterCalc | null): DatabaseView {
  const footer = { ...(view.footer ?? {}) }
  if (calc) footer[propertyId] = calc
  else delete footer[propertyId]
  return { ...view, footer }
}
