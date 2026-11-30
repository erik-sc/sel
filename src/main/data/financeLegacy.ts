import { plainText } from '../../shared/richtext'
import type { Repository } from '../db/repository'

/**
 * The Finance block ("Finanças") and the shared bills ("Divisão de contas"), removed in 1.0.0.
 * Their data is the user's and stays where it is: a page made by the app with five databases
 * under it (the ledger, recurring bills, the budget, accounts and boxes), whose ids were fixed so
 * that two devices wrote the same blocks. The shared bills were entries of the same ledger.
 *
 * Until 1.0.0 the page was hidden from the sidebar (the screens stood for it). Now it is an
 * ordinary page, and the app's name for it is changed once so that it reads as what it is.
 */

export const FINANCE_PAGE_ID = 'f17a2ce0-f17a-4f17-8f17-f17a2ce00001'

export const FINANCE_DB = {
  ledger: 'f17a2ce0-f17a-4f17-8f17-f17a2ce00002',
  recurring: 'f17a2ce0-f17a-4f17-8f17-f17a2ce00003',
  budget: 'f17a2ce0-f17a-4f17-8f17-f17a2ce00004',
  accounts: 'f17a2ce0-f17a-4f17-8f17-f17a2ce00005',
  boxes: 'f17a2ce0-f17a-4f17-8f17-f17a2ce00006'
} as const

/** The names the app gave the page, in either language. */
const APP_TITLES = new Set(['Finanças', 'Finances'])
export const OLD_FINANCE_TITLE = 'Finanças (antigo)'

/**
 * Renames the old Finance page to "Finanças (antigo)" when it still has the app's name. True when
 * it changed something; a second call, a page the user renamed or no page at all change nothing.
 * Touches no other block.
 */
export function revealFinance(repo: Repository): boolean {
  const page = repo.get(FINANCE_PAGE_ID)
  if (!page || page.type !== 'page' || page.trashedAt !== null) return false
  if (!APP_TITLES.has(plainText(page.props.title ?? []).trim())) return false
  repo.update(FINANCE_PAGE_ID, { props: { title: [[OLD_FINANCE_TITLE]] } })
  return true
}
