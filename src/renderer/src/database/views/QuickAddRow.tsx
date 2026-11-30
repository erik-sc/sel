// "Novo item": the quick add of a database that has a checkbox and a date (an agenda database,
// shared/database/agenda.ts), at the top of its list view. It reads the words as the Tasks quick
// add did: dates ("amanhã", "seg", "dia 5"), `#projeto` when the database has a project, and a
// repetition ("todo dia", "toda semana", "todo mês"), which the database keeps in a hidden
// property it gains the first time. What it understood shows under the line before Enter adds it.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { JSX } from 'react'
import { agendaFields, quickAddValues } from '@shared/database/agenda'
import { ruleText } from '@shared/rrule'
import { TASKS_DATABASE_ID } from '@shared/tasks'
import { parseTask, type ParsedTask } from '@shared/tasks/parse'
import type { DatabaseView } from '@shared/types'
import { Plus } from '@/ui/icons'
import { findOption, localeDayFirst, taskValues } from '@/tasks/addTask'
import { playSound } from '@/sound/player'
import * as actions from '../actions'
import * as L from '../logic'
import { quickAddServed, useQuickAddFocus } from '../quickAddFocus'
import { shortDay } from './meta'

const DAY_FIRST = localeDayFirst()

/** Reads a line, leaving as text what this database cannot keep (a project it has no place for, a priority or label outside Tasks). */
export function readQuickAdd(
  text: string,
  options: { projects: readonly string[]; labels: readonly string[]; hasProject: boolean; isTasks: boolean; now?: Date }
): ParsedTask {
  const base = { now: options.now ?? new Date(), dayFirst: DAY_FIRST, projects: options.projects, labels: options.labels }
  const first = parseTask(text, base)
  const kept = (kind: string): boolean =>
    kind === 'date' || kind === 'time' || kind === 'recurrence' || (kind === 'project' && options.hasProject) || options.isTasks
  const ignored = first.tokens.filter((token) => !kept(token.kind)).map((token) => ({ start: token.start, text: token.text }))
  return ignored.length ? parseTask(text, { ...base, ignored }) : first
}

export function QuickAddRow({
  databaseId,
  schema,
  view
}: {
  databaseId: string
  schema: L.Schema
  view: DatabaseView
}): JSX.Element | null {
  const fields = useMemo(() => agendaFields(schema), [schema])
  const [value, setValue] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const sourceId = actions.rowsOwnerId(databaseId)
  const isTasks = sourceId === TASKS_DATABASE_ID
  const projectProp = fields?.project ? L.propOf(schema, fields.project) : undefined
  const labelProp = isTasks ? L.propOf(schema, 'tasks.labels') : undefined
  const projects = useMemo(() => L.optionsOf(projectProp).map((option) => option.name), [projectProp])
  const labels = useMemo(() => L.optionsOf(labelProp).map((option) => option.name), [labelProp])
  const parsed = useMemo(
    () => readQuickAdd(value, { projects, labels, hasProject: !!projectProp, isTasks }),
    [value, projects, labels, projectProp, isTasks]
  )

  // "Nova tarefa…" asks for the caret, maybe before the note was on screen.
  const asked = useQuickAddFocus((state) => (state.databaseId === sourceId || state.databaseId === databaseId ? state.serial : 0))
  useEffect(() => {
    if (!asked) return
    input.current?.focus()
    input.current?.scrollIntoView?.({ block: 'nearest' })
    quickAddServed(asked)
  }, [asked])

  if (!fields) return null

  const optionId = (propertyId: string, options: ReturnType<typeof L.optionsOf>, name: string): string | null =>
    findOption(options, name)?.id ?? actions.addOption(databaseId, propertyId, name) ?? null

  const add = (): void => {
    const text = value.trim()
    if (!text) return
    const title = parsed.title.trim() || text
    let values: L.Values
    if (isTasks) {
      const project = parsed.project && projectProp ? optionId(projectProp.id, L.optionsOf(projectProp), parsed.project) : null
      const labelIds = labelProp
        ? parsed.labels.map((name) => optionId(labelProp.id, L.optionsOf(labelProp), name)).filter((id): id is string => !!id)
        : []
      values = taskValues(parsed, { project, labels: labelIds })
    } else {
      if (parsed.recurrence && !fields.recurrence) actions.ensureRecurrenceProperty(databaseId)
      const current = agendaFields(actions.snapshot(databaseId).schema) ?? fields
      const project = parsed.project && projectProp ? optionId(projectProp.id, L.optionsOf(projectProp), parsed.project) : null
      values = quickAddValues(parsed, current, project)
    }
    actions.createRow(databaseId, { title, values, view })
    playSound('add')
    setValue('')
  }

  const today = L.todayISO()
  const chips: string[] = []
  if (value.trim()) {
    if (parsed.due) chips.push(`Data: ${shortDay(parsed.due, today)}`)
    if (parsed.project && projectProp) chips.push(`Projeto: ${parsed.project}`)
    if (parsed.recurrence) chips.push(`Repete: ${ruleText(parsed.recurrence.rule, 'pt-BR')}`)
  }

  return (
    <div className="db-quick-add">
      <label className="db-quick-add-line">
        <span className="db-quick-add-plus" aria-hidden="true">
          <Plus size={12} />
        </span>
        <input
          ref={input}
          value={value}
          placeholder="Novo item"
          aria-label="Novo item"
          title="Entende datas, #projeto e repetição: “revisar PR amanhã #Estudos toda semana”"
          autoComplete="off"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              add()
            } else if (event.key === 'Escape' && value) {
              event.preventDefault()
              event.stopPropagation()
              setValue('')
            }
          }}
        />
      </label>
      {chips.length > 0 && (
        <div className="db-quick-add-preview" aria-live="polite">
          {chips.map((chip) => (
            <span key={chip} className="db-quick-add-chip">
              {chip}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
