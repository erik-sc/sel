// 1.0.0 is a notepad: Tasks is a note holding the Tasks database, and a note "Finanças" holds the
// budget table. Both made once, on a real repository, without deleting or moving any row.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { plainText } from '../../shared/richtext'
import { TASK_PROPS, TASKS_DATABASE_ID, TASKS_LIST_VIEW_ID, TASKS_NOTE_ID } from '../../shared/tasks'
import type { DatabaseView } from '../../shared/types'
import type { Repository } from '../db/repository'
import { ensureTasksDatabase } from '../db/tasks'
import { openTestRepository } from '../db/testing'
import { FINANCE_DB, FINANCE_PAGE_ID } from './financeLegacy'
import {
  BUDGET_DATABASE_ID,
  BUDGET_PROPS,
  BUDGET_SUM_MARK,
  budgetGroupOf,
  ensureBudgetSum,
  ensureFinanceNote,
  ensureTasksNote,
  FINANCE_NOTE_ID,
  FINANCE_NOTE_MARK,
  repairTasksHome,
  TASKS_NOTE_MARK
} from './notepad'

let repo: Repository

beforeEach(() => {
  repo = openTestRepository()
})

const titleOf = (id: string): string => plainText(repo.get(id)?.props.title ?? [])

/** A Tasks database as 0.15 made it: at the root, called "Tasks", without the list view. */
function oldTasks(): void {
  repo.create({ type: 'page', parentId: null, props: { title: [['Antes']] } })
  ensureTasksDatabase(repo)
  const views = (repo.get(TASKS_DATABASE_ID)?.props.views as DatabaseView[]).filter((view) => view.id !== TASKS_LIST_VIEW_ID)
  repo.update(TASKS_DATABASE_ID, { props: { title: [['Tasks']], views } })
  repo.create({ type: 'page', parentId: null, props: { title: [['Depois']] } })
  for (const name of ['Pagar conta', 'Ligar']) {
    repo.create({ type: 'page', parentId: TASKS_DATABASE_ID, props: { title: [[name]], values: { [TASK_PROPS.done]: false } } })
  }
}

describe('the Tarefas note', () => {
  it('holds the Tasks database where it was, with every row', () => {
    oldTasks()
    const rows = repo.children(TASKS_DATABASE_ID).map((row) => row.id)
    expect(ensureTasksNote(repo)).toBe(true)
    expect(repo.listRoot().map((block) => plainText(block.props.title ?? []))).toEqual(['Antes', 'Tarefas', 'Depois'])
    const database = repo.get(TASKS_DATABASE_ID)
    expect(database?.parentId).toBe(TASKS_NOTE_ID)
    expect(database?.props.system).toBe('tasks')
    expect(titleOf(TASKS_DATABASE_ID)).toBe('Tarefas')
    expect((database?.props.views as DatabaseView[])[0].id).toBe(TASKS_LIST_VIEW_ID)
    expect((database?.props.views as DatabaseView[]).length).toBe(3)
    expect(repo.children(TASKS_DATABASE_ID).map((row) => row.id)).toEqual(rows)
    expect(repo.listChildren(TASKS_NOTE_ID).map((block) => block.id)).toEqual([TASKS_DATABASE_ID])
  })

  it('is made once, and not again after the user deleted it', () => {
    oldTasks()
    ensureTasksNote(repo)
    expect(ensureTasksNote(repo)).toBe(false)
    repo.delete(TASKS_NOTE_ID)
    repo.deleteForever(TASKS_NOTE_ID)
    expect(repo.get(TASKS_DATABASE_ID)?.parentId).toBeNull()
    expect(ensureTasksNote(repo)).toBe(false)
    expect(repo.get(TASKS_NOTE_ID)).toBeNull()
  })

  it('keeps a name the user gave the database, and a note that came from another device', () => {
    oldTasks()
    repo.update(TASKS_DATABASE_ID, { props: { title: [['Minhas coisas']] } })
    ensureTasksNote(repo)
    expect(titleOf(TASKS_DATABASE_ID)).toBe('Minhas coisas')

    const other = openTestRepository()
    ensureTasksDatabase(other)
    other.create({ id: TASKS_NOTE_ID, type: 'page', parentId: null, props: { title: [['Tarefas']] } })
    expect(ensureTasksNote(other)).toBe(false)
    expect(other.getSetting(TASKS_NOTE_MARK)).not.toBeNull()
  })

  it('is made in one write: a failure leaves nothing half-made', () => {
    oldTasks()
    const fail = (): never => {
      throw new Error('disk full')
    }
    vi.spyOn(repo, 'move').mockImplementation(fail)
    vi.spyOn(repo, 'update').mockImplementation(fail)
    vi.spyOn(repo, 'apply').mockImplementation(fail)
    expect(() => ensureTasksNote(repo)).toThrow(/disk full/)
    vi.restoreAllMocks()
    expect(repo.get(TASKS_NOTE_ID)).toBeNull()
    expect(repo.get(TASKS_DATABASE_ID)?.parentId).toBeNull()
    expect(repo.getSetting(TASKS_NOTE_MARK)).toBeNull()
    expect(ensureTasksNote(repo)).toBe(true)
    expect(repo.get(TASKS_DATABASE_ID)?.parentId).toBe(TASKS_NOTE_ID)
  })

  it('takes the Tasks database out of the trash or a database at start, to the nearest live note', () => {
    ensureTasksDatabase(repo)
    ensureTasksNote(repo)
    expect(repairTasksHome(repo)).toBe(false)
    const note = repo.get(TASKS_NOTE_ID)
    if (!note) throw new Error('no note')
    repo.applySync({ put: [{ ...note, trashedAt: 5 }], remove: [], snapshots: [], foreign: [], resetPages: [], settings: {} })
    expect(repairTasksHome(repo)).toBe(true)
    expect(repo.get(TASKS_DATABASE_ID)?.parentId).toBeNull()
    expect(repo.get(TASKS_DATABASE_ID)?.trashedAt).toBeNull()
    expect(repairTasksHome(repo)).toBe(false)
  })

  it('is made in a new workspace too', () => {
    ensureTasksDatabase(repo)
    expect(ensureTasksNote(repo)).toBe(true)
    expect(repo.get(TASKS_DATABASE_ID)?.parentId).toBe(TASKS_NOTE_ID)
  })
})

/** The old Finance page's budget, with a group select and monthly limits. */
function oldBudget(): void {
  repo.create({ id: FINANCE_PAGE_ID, type: 'page', parentId: null, props: { title: [['Finanças (antigo)']] } })
  repo.create({
    id: FINANCE_DB.budget,
    type: 'database',
    parentId: FINANCE_PAGE_ID,
    props: {
      title: [['Orçamento']],
      schema: {
        title: { id: 'title', name: 'Categoria', type: 'title' },
        'fin.limit': { id: 'fin.limit', name: 'Limite por mês', type: 'number' },
        'fin.group': {
          id: 'fin.group',
          name: 'Grupo',
          type: 'select',
          options: [
            { id: 'g1', name: 'Fixos', color: 'blue' },
            { id: 'g2', name: 'Receitas', color: 'green' },
            { id: 'g3', name: 'Lazer', color: 'red' }
          ]
        }
      }
    }
  })
  const rows: [string, number | null, string | null][] = [
    ['Aluguel', 2500, 'g1'],
    ['Salário', 9000, 'g2'],
    ['Cinema', 120.5, 'g3'],
    ['Sem limite', null, null]
  ]
  for (const [name, limit, group] of rows) {
    const values: Record<string, unknown> = {}
    if (limit !== null) values['fin.limit'] = limit
    if (group) values['fin.group'] = group
    repo.create({ type: 'page', parentId: FINANCE_DB.budget, props: { title: [[name]], values: values as never } })
  }
}

describe('the Finanças note', () => {
  it('holds the budget table, seeded from the old budget, which stays', () => {
    oldBudget()
    expect(ensureFinanceNote(repo)).toBe(true)
    expect(titleOf(FINANCE_NOTE_ID)).toBe('Finanças')
    const table = repo.get(BUDGET_DATABASE_ID)
    expect(table?.parentId).toBe(FINANCE_NOTE_ID)
    expect(titleOf(BUDGET_DATABASE_ID)).toBe('Orçamento mensal')
    const schema = table?.props.schema ?? {}
    expect(Object.values(schema).map((p) => [p.name, p.type])).toEqual([
      ['Nome', 'title'],
      ['Grupo', 'select'],
      ['Valor mensal', 'number']
    ])
    expect(schema[BUDGET_PROPS.group]?.options?.map((o) => o.name)).toEqual(['Renda', 'Fixo', 'Variável', 'Reserva'])
    const rows = repo.children(BUDGET_DATABASE_ID).map((row) => [plainText(row.props.title ?? []), row.props.values ?? {}])
    expect(rows).toEqual([
      ['Aluguel', { [BUDGET_PROPS.group]: 'orcamento.grupo.fixo', [BUDGET_PROPS.amount]: -2500 }],
      ['Salário', { [BUDGET_PROPS.group]: 'orcamento.grupo.renda', [BUDGET_PROPS.amount]: 9000 }],
      ['Cinema', { [BUDGET_PROPS.amount]: -120.5 }],
      ['Sem limite', {}]
    ])
    // The old budget is untouched.
    expect(repo.children(FINANCE_DB.budget)).toHaveLength(4)
  })

  it('is empty without an old budget, and made once', () => {
    expect(ensureFinanceNote(repo)).toBe(true)
    expect(repo.children(BUDGET_DATABASE_ID)).toEqual([])
    expect(ensureFinanceNote(repo)).toBe(false)
    repo.delete(FINANCE_NOTE_ID)
    repo.deleteForever(FINANCE_NOTE_ID)
    expect(ensureFinanceNote(repo)).toBe(false)
    expect(repo.get(FINANCE_NOTE_ID)).toBeNull()
  })

  it('is not made twice when another device made it first', () => {
    repo.create({ id: FINANCE_NOTE_ID, type: 'page', parentId: null, props: { title: [['Finanças']] } })
    expect(ensureFinanceNote(repo)).toBe(false)
    expect(repo.getSetting(FINANCE_NOTE_MARK)).not.toBeNull()
    expect(repo.get(BUDGET_DATABASE_ID)).toBeNull()
  })

  it('gives two devices the same rows', () => {
    oldBudget()
    const ids = repo.children(FINANCE_DB.budget).map((row) => `orc-${row.id}`)
    ensureFinanceNote(repo)
    expect(repo.children(BUDGET_DATABASE_ID).map((row) => row.id)).toEqual(ids)
  })

  it('sums Valor mensal in the footer, from the start', () => {
    ensureFinanceNote(repo)
    const view = (repo.get(BUDGET_DATABASE_ID)?.props.views as DatabaseView[])[0]
    expect(view.footer).toEqual({ [BUDGET_PROPS.amount]: 'sum' })
    expect(ensureBudgetSum(repo)).toBe(false)
    expect(repo.getSetting(BUDGET_SUM_MARK)).not.toBeNull()
  })

  it('adds the sum once to a budget made before the footer existed', () => {
    ensureFinanceNote(repo)
    const views = repo.get(BUDGET_DATABASE_ID)?.props.views as DatabaseView[]
    repo.update(BUDGET_DATABASE_ID, { props: { views: views.map(({ footer: _gone, ...view }) => view) } })
    expect(ensureBudgetSum(repo)).toBe(true)
    expect((repo.get(BUDGET_DATABASE_ID)?.props.views as DatabaseView[])[0].footer).toEqual({ [BUDGET_PROPS.amount]: 'sum' })
    // Taken away by the user: it stays away.
    repo.update(BUDGET_DATABASE_ID, { props: { views: views.map((view) => ({ ...view, footer: {} })) } })
    expect(ensureBudgetSum(repo)).toBe(false)
    expect((repo.get(BUDGET_DATABASE_ID)?.props.views as DatabaseView[])[0].footer).toEqual({})
  })

  it('waits for a budget that is not here yet', () => {
    expect(ensureBudgetSum(repo)).toBe(false)
    expect(repo.getSetting(BUDGET_SUM_MARK)).toBeNull()
  })

  it('reads old group names', () => {
    expect(budgetGroupOf('Receitas')?.name).toBe('Renda')
    expect(budgetGroupOf('variáveis')?.name).toBe('Variável')
    expect(budgetGroupOf('Poupança')?.name).toBe('Reserva')
    expect(budgetGroupOf('Lazer')).toBeNull()
    expect(budgetGroupOf(null)).toBeNull()
  })
})
