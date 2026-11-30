// Parts of the database feature that most sessions never open: the non-default views, the
// filter / sort / properties panels, the linked-view pickers, the date and repeat pickers and the formula editor. Each loads on demand and is
// preloaded when the pointer or the focus reaches its trigger.
import { lazy } from 'react'
import type { JSX } from 'react'
import type { ViewType } from '@shared/types'
import { SkeletonLines } from '@/ui/Skeleton'

const loadPanels = (): Promise<typeof import('./panels')> => import('./panels')
const loadDatePicker = (): Promise<typeof import('./DatePicker')> => import('./DatePicker')
const loadRecurrencePicker = (): Promise<typeof import('./RecurrencePicker')> => import('./RecurrencePicker')
const loadFormulaEditor = (): Promise<typeof import('./FormulaEditor')> => import('./FormulaEditor')
const loadLinkedPanels = (): Promise<typeof import('./linkedPanels')> => import('./linkedPanels')
const loadBoard = (): Promise<typeof import('./views/BoardView')> => import('./views/BoardView')
const loadCalendar = (): Promise<typeof import('./views/CalendarView')> => import('./views/CalendarView')

export const FilterPanel = lazy(() => loadPanels().then((module) => ({ default: module.FilterPanel })))
export const SortPanel = lazy(() => loadPanels().then((module) => ({ default: module.SortPanel })))
export const PropertiesPanel = lazy(() => loadPanels().then((module) => ({ default: module.PropertiesPanel })))
export const LocationsPanel = lazy(() => loadLinkedPanels().then((module) => ({ default: module.LocationsPanel })))
export const PagePicker = lazy(() => loadLinkedPanels().then((module) => ({ default: module.PagePicker })))
export const RelationTargetPicker = lazy(() => loadLinkedPanels().then((module) => ({ default: module.RelationTargetPicker })))
export const DatePicker = lazy(() => loadDatePicker().then((module) => ({ default: module.DatePicker })))
export const RecurrencePicker = lazy(() => loadRecurrencePicker().then((module) => ({ default: module.RecurrencePicker })))
export const FormulaEditor = lazy(() => loadFormulaEditor().then((module) => ({ default: module.FormulaEditor })))
export const BoardView = lazy(() => loadBoard().then((module) => ({ default: module.BoardView })))
export const CalendarView = lazy(() => loadCalendar().then((module) => ({ default: module.CalendarView })))

function quiet(load: () => Promise<unknown>): void {
  load().catch(() => undefined)
}

export function preloadPanels(): void {
  quiet(loadPanels)
}

export function preloadLinkedPanels(): void {
  quiet(loadLinkedPanels)
}

export function preloadDatePicker(): void {
  quiet(loadDatePicker)
}

/** Table and list views ship with the database itself; the others are fetched here. */
export function preloadView(type: ViewType): void {
  if (type === 'board') quiet(loadBoard)
  else if (type === 'calendar') quiet(loadCalendar)
}

/** Holds the place of a view, panel or picker while its code loads. */
export function PartFallback({ kind }: { kind: 'view' | 'popover' }): JSX.Element {
  return (
    <div className={kind === 'view' ? 'db-part-loading is-view' : 'db-part-loading'} aria-busy="true">
      <SkeletonLines />
    </div>
  )
}
