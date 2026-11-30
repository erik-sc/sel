// The Finance block was removed in 1.0.0. Its page and databases are the user's: they stay, every
// row and value, and the page shows in the tree as an ordinary page named "Finanças (antigo)".
import { beforeEach, describe, expect, it } from 'vitest'
import { plainText } from '../../shared/richtext'
import type { Repository } from '../db/repository'
import { openTestRepository } from '../db/testing'
import { FINANCE_DB, FINANCE_PAGE_ID, revealFinance } from './financeLegacy'

let repo: Repository

beforeEach(() => {
  repo = openTestRepository()
})

/** The page the Finance block made, its five databases and three entries in the ledger. */
function seedFinance(title = 'Finanças'): void {
  repo.create({ id: FINANCE_PAGE_ID, type: 'page', parentId: null, props: { title: [[title]] } })
  for (const [name, id] of Object.entries(FINANCE_DB)) {
    repo.create({
      id,
      type: 'database',
      parentId: FINANCE_PAGE_ID,
      props: {
        title: [[name]],
        schema: {
          title: { id: 'title', name: 'Name', type: 'title' },
          'fin.amount': { id: 'fin.amount', name: 'Amount', type: 'number' }
        }
      }
    })
  }
  for (const [name, amount] of [
    ['Rent', 2500],
    ['Groceries', 640.5],
    ['Salary', 9000]
  ] as const) {
    repo.create({ type: 'page', parentId: FINANCE_DB.ledger, props: { title: [[name]], values: { 'fin.amount': amount } } })
  }
}

describe('the old Finance page', () => {
  it('is renamed "Finanças (antigo)" and keeps every database and row', () => {
    seedFinance()
    expect(revealFinance(repo)).toBe(true)
    const page = repo.get(FINANCE_PAGE_ID)
    expect(plainText(page?.props.title ?? [])).toBe('Finanças (antigo)')
    expect(page?.parentId).toBeNull()
    for (const id of Object.values(FINANCE_DB)) expect(repo.get(id)?.parentId).toBe(FINANCE_PAGE_ID)
    const rows = repo.children(FINANCE_DB.ledger)
    expect(rows.map((row) => [plainText(row.props.title ?? []), row.props.values?.['fin.amount']])).toEqual([
      ['Rent', 2500],
      ['Groceries', 640.5],
      ['Salary', 9000]
    ])
  })

  it('is renamed once', () => {
    seedFinance()
    revealFinance(repo)
    expect(revealFinance(repo)).toBe(false)
    expect(plainText(repo.get(FINANCE_PAGE_ID)?.props.title ?? [])).toBe('Finanças (antigo)')
  })

  it('keeps a name the user gave it', () => {
    seedFinance('Meu dinheiro')
    expect(revealFinance(repo)).toBe(false)
    expect(plainText(repo.get(FINANCE_PAGE_ID)?.props.title ?? [])).toBe('Meu dinheiro')
  })

  it('does nothing when there was never a Finance page', () => {
    expect(revealFinance(repo)).toBe(false)
    expect(repo.get(FINANCE_PAGE_ID)).toBeNull()
  })
})
