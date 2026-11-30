import { plainText } from '../../shared/richtext'
import { TASKS_DATABASE_ID, TASKS_LIST_VIEW_ID, TASKS_NOTE_ID, tasksListView } from '../../shared/tasks'
import type { DatabaseView, Op, PropertySchema, PropertyValue } from '../../shared/types'
import type { Repository } from '../db/repository'
import { FINANCE_DB } from './financeLegacy'

/**
 * The notepad (1.0.0): everything is a note. Two changes to the workspace, each made once, at
 * start, after the Tasks database is ensured (../index.ts):
 *
 *  - the Tasks database goes into a note "Tarefas" (there is no Tasks screen any more);
 *  - a note "Finanças" holds the table "Orçamento mensal", seeded from the old budget.
 *
 * Both are written with fixed ids, so two devices that make them before they sync write the same
 * blocks. A local mark says each was done: a note the user deleted for good is not made again.
 * Nothing is deleted, and no row moves.
 */

export const TASKS_NOTE_MARK = 'notepad.tasksNoteAt'
export const FINANCE_NOTE_MARK = 'notepad.financeNoteAt'
export const BUDGET_SUM_MARK = 'notepad.budgetSumAt'

export const FINANCE_NOTE_ID = 'f17a2ce0-f17a-4f17-8f17-f17a2ce00010'
export const BUDGET_DATABASE_ID = 'f17a2ce0-f17a-4f17-8f17-f17a2ce00011'

export const BUDGET_PROPS = { title: 'title', group: 'orcamento.grupo', amount: 'orcamento.valor' } as const
export const BUDGET_VIEW_ID = 'orcamento.view.table'

/** The groups of the budget, in their order: income first, then where the money goes. */
export const BUDGET_GROUPS = [
  { id: 'orcamento.grupo.renda', name: 'Renda', color: 'green' },
  { id: 'orcamento.grupo.fixo', name: 'Fixo', color: 'blue' },
  { id: 'orcamento.grupo.variavel', name: 'Variável', color: 'orange' },
  { id: 'orcamento.grupo.reserva', name: 'Reserva', color: 'purple' }
] as const

/** The app's names for the Tasks database: a name the user gave it stays. */
const TASKS_TITLES = new Set(['Tasks', 'Tarefas'])

/**
 * Puts the Tasks database in a note "Tarefas", where the database was in the tree. Its rows,
 * views and properties stay; it gains the list view (where "Novo item" is) and the pt-BR name if
 * it still had the app's. True when it changed something.
 */
export function ensureTasksNote(repo: Repository, now: () => number = Date.now): boolean {
  if (repo.getSetting(TASKS_NOTE_MARK) != null) return false
  const database = repo.get(TASKS_DATABASE_ID)
  // Made on another device and synced here, or never: either way there is nothing more to do here.
  if (repo.get(TASKS_NOTE_ID) || !database || database.trashedAt !== null) {
    if (database) repo.setSetting(TASKS_NOTE_MARK, now())
    return false
  }
  const views = Array.isArray(database.props.views) ? (database.props.views as DatabaseView[]) : []
  const props: Record<string, unknown> = {}
  if (!views.some((view) => view.id === TASKS_LIST_VIEW_ID)) props.views = [tasksListView(), ...views]
  if (TASKS_TITLES.has(plainText(database.props.title ?? []).trim())) props.title = [['Tarefas']]
  // One write: a failure leaves neither a note without the database nor a half-renamed database.
  const ops: Op[] = [
    {
      op: 'create',
      input: { id: TASKS_NOTE_ID, type: 'page', parentId: database.parentId, afterId: database.id, props: { title: [['Tarefas']] } }
    },
    { op: 'move', id: TASKS_DATABASE_ID, parentId: TASKS_NOTE_ID }
  ]
  if (Object.keys(props).length) ops.push({ op: 'update', id: TASKS_DATABASE_ID, patch: { props } })
  repo.apply(ops)
  repo.setSetting(TASKS_NOTE_MARK, now())
  return true
}

/**
 * Start-up repair (1.0.0), every start, idempotent: the Tasks database found in the trash (a note
 * above it was trashed, here or by an older version on another device) or inside a database moves
 * out to the nearest live note above it, or the root. Nothing is deleted. True when it moved.
 */
export function repairTasksHome(repo: Repository): boolean {
  if (!repo.get(TASKS_DATABASE_ID)) return false
  return repo.rehomeSystem(TASKS_DATABASE_ID)
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .trim()
}

/** The group an old budget group's name stands for, or null. */
export function budgetGroupOf(name: string | null | undefined): (typeof BUDGET_GROUPS)[number] | null {
  if (!name) return null
  const word = fold(name)
  if (/^(renda|rendas|receita|receitas|entrada|entradas|salario|income)$/.test(word)) return BUDGET_GROUPS[0]
  if (/^(fixo|fixos|fixa|fixas|fixed)$/.test(word)) return BUDGET_GROUPS[1]
  if (/^(variavel|variaveis|variable)$/.test(word)) return BUDGET_GROUPS[2]
  if (/^(reserva|reservas|poupanca|investimento|investimentos|savings)$/.test(word)) return BUDGET_GROUPS[3]
  return null
}

function budgetSchema(): Record<string, PropertySchema> {
  return {
    [BUDGET_PROPS.title]: { id: BUDGET_PROPS.title, name: 'Nome', type: 'title' },
    [BUDGET_PROPS.group]: { id: BUDGET_PROPS.group, name: 'Grupo', type: 'select', options: BUDGET_GROUPS.map((group) => ({ ...group })) },
    [BUDGET_PROPS.amount]: { id: BUDGET_PROPS.amount, name: 'Valor mensal', type: 'number', numberFormat: 'currency' }
  }
}

/** One row of the new budget from one of the old: its category, its group, its monthly limit (an expense: negative). */
interface Seed {
  id: string
  title: string
  group: string | null
  amount: number | null
}

function oldBudget(repo: Repository): Seed[] {
  const old = repo.get(FINANCE_DB.budget)
  if (!old || old.type !== 'database' || old.trashedAt !== null) return []
  const schema = (old.props.schema ?? {}) as Record<string, PropertySchema | undefined>
  const groupOptions = schema['fin.group']?.options ?? []
  const seeds: Seed[] = []
  for (const row of repo.children(FINANCE_DB.budget)) {
    if (row.type !== 'page' || row.trashedAt !== null) continue
    const values = (row.props.values ?? {}) as Record<string, PropertyValue>
    const optionId = values['fin.group']
    const group = budgetGroupOf(groupOptions.find((option) => option.id === optionId)?.name ?? null)
    const limit = values['fin.limit']
    const amount =
      typeof limit === 'number' && Number.isFinite(limit) ? (group?.id === BUDGET_GROUPS[0].id ? Math.abs(limit) : -Math.abs(limit)) : null
    // The same id on every device: two devices that seed before they sync write the same rows.
    seeds.push({ id: `orc-${row.id}`.slice(0, 64), title: plainText(row.props.title ?? []).trim(), group: group?.id ?? null, amount })
  }
  return seeds
}

/**
 * Makes the note "Finanças" with the table "Orçamento mensal" (Nome, Grupo, Valor mensal), its
 * rows the old budget's categories when "Finanças (antigo)" has them (a limit is an expense, so
 * negative; a category of the group Renda positive). True when it made them.
 */
export function ensureFinanceNote(repo: Repository, now: () => number = Date.now): boolean {
  if (repo.getSetting(FINANCE_NOTE_MARK) != null) return false
  if (repo.get(FINANCE_NOTE_ID) || repo.get(BUDGET_DATABASE_ID)) {
    repo.setSetting(FINANCE_NOTE_MARK, now())
    return false
  }
  const seeds = oldBudget(repo)
  repo.apply([
    { op: 'create', input: { id: FINANCE_NOTE_ID, type: 'page', parentId: null, props: { title: [['Finanças']] } } },
    {
      op: 'create',
      input: {
        id: BUDGET_DATABASE_ID,
        type: 'database',
        parentId: FINANCE_NOTE_ID,
        props: {
          title: [['Orçamento mensal']],
          schema: budgetSchema(),
          views: [
            {
              id: BUDGET_VIEW_ID,
              name: 'Tabela',
              type: 'table',
              visibleProperties: [BUDGET_PROPS.title, BUDGET_PROPS.group, BUDGET_PROPS.amount],
              filters: [],
              sorts: [],
              footer: { [BUDGET_PROPS.amount]: 'sum' }
            } satisfies DatabaseView
          ]
        }
      }
    },
    ...seeds.map((seed): Op => {
      const values: Record<string, PropertyValue> = {}
      if (seed.group) values[BUDGET_PROPS.group] = seed.group
      if (seed.amount !== null) values[BUDGET_PROPS.amount] = seed.amount
      return { op: 'create', input: { id: seed.id, type: 'page', parentId: BUDGET_DATABASE_ID, props: { title: [[seed.title]], values } } }
    })
  ])
  repo.setSetting(FINANCE_NOTE_MARK, now())
  return true
}

/**
 * "Soma" under "Valor mensal" in the budget's table, for a budget made before the footer existed.
 * Once per device (the mark): a sum the user takes away later is not put back. True when it
 * changed the view.
 */
export function ensureBudgetSum(repo: Repository, now: () => number = Date.now): boolean {
  if (repo.getSetting(BUDGET_SUM_MARK) != null) return false
  const budget = repo.get(BUDGET_DATABASE_ID)
  // Not here (yet): it may come with a sync, so the mark waits for it.
  if (!budget || budget.type !== 'database') return false
  const views = Array.isArray(budget.props.views) ? (budget.props.views as DatabaseView[]) : []
  const table = views.find((view) => view?.id === BUDGET_VIEW_ID)
  let changed = false
  if (budget.trashedAt === null && table && table.footer?.[BUDGET_PROPS.amount] === undefined) {
    const next = views.map((view) =>
      view === table ? { ...view, footer: { ...(view.footer ?? {}), [BUDGET_PROPS.amount]: 'sum' as const } } : view
    )
    repo.update(BUDGET_DATABASE_ID, { props: { views: next } })
    changed = true
  }
  repo.setSetting(BUDGET_SUM_MARK, now())
  return changed
}
