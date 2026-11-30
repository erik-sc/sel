import { isRelationId } from '../../shared/relation'
import { plainText } from '../../shared/richtext'
import type { Block, SearchResult } from '../../shared/types'

/**
 * What a question is asked against, beyond the page in front: where that page sits, what else
 * is in the workspace, which databases exist and how they are shaped, and the pages that seem
 * to bear on the question. All of it is read here, in the main process, from what is stored;
 * a renderer sends none of it. In the prompt it is data like the page itself: fenced, and
 * never instructions.
 *
 * Ids are shown in square brackets after a title. They are what a proposal to build something
 * (shared/actions.ts) refers to; the window checks every one of them before it acts.
 */

/** What this module needs of the repository and the Markdown exporter. */
export interface WorkspaceSource {
  get(id: string): Block | null
  ancestors(id: string): Block[]
  listRoot(): Block[]
  listChildren(pageId: string): Block[]
  listRecent(limit: number): Block[]
  listDatabases(): Block[]
  search(text: string, limit: number): SearchResult[]
  /** A page as Markdown; `hidden` names the pages, databases and rows inside it to leave out. */
  pageToMarkdown(id: string, hidden?: (id: string) => boolean): { title: string; markdown: string }
}

export const CONTEXT_CAPS = {
  title: 80,
  /** Lines of the page outline, and how deep it goes. */
  outline: 70,
  depth: 2,
  children: 40,
  databases: 12,
  properties: 16,
  options: 12,
  recent: 8,
  /** Words of the question that are searched for, and pages offered as related. */
  keywords: 6,
  related: 4,
  excerpt: 2400,
  workspace: 14_000,
  relatedSection: 12_000
} as const

/** A title as one line of the outline. */
function title(block: Block | null | undefined): string {
  const text = plainText(block?.props.title)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return 'Untitled'
  return text.length > CONTEXT_CAPS.title ? `${text.slice(0, CONTEXT_CAPS.title - 1)}…` : text
}

function oneLine(value: unknown, max: number): string {
  return typeof value === 'string'
    ? value
        .replace(/[\u0000-\u001f\u007f]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : ''
}

/**
 * "Name (title), Status (select: To do, Doing, Done), Due (date), Projects (relation to Projects)":
 * the shape of a database, from its stored schema. `source` names the databases relations point at.
 */
export function describeSchema(database: Block, source?: Pick<WorkspaceSource, 'get'>): string {
  const schema = database.props.schema
  if (!schema || typeof schema !== 'object') return ''
  const parts: string[] = []
  for (const property of Object.values(schema)) {
    if (parts.length >= CONTEXT_CAPS.properties) break
    if (!property || typeof property !== 'object') continue
    const name = oneLine(property.name, 60)
    const type = oneLine(property.type, 20)
    // Computed values (times, rollups, formulas) are never written by a proposal.
    if (!name || !type || type === 'created_time' || type === 'last_edited_time' || type === 'rollup' || type === 'formula') continue
    if (type === 'relation') {
      const target = isRelationId(property.relation?.databaseId) ? source?.get(property.relation.databaseId) : null
      parts.push(`${name} (relation${target && target.type === 'database' ? ` to ${title(target)}` : ''})`)
      continue
    }
    const options = Array.isArray(property.options)
      ? property.options
          .map((option) => oneLine(option?.name, 40))
          .filter(Boolean)
          .slice(0, CONTEXT_CAPS.options)
      : []
    parts.push(`${name} (${type}${options.length ? `: ${options.join(', ')}` : ''})`)
  }
  return parts.join(', ')
}

/** Text cut in the middle to `max` characters, with a marker saying how much was left out. */
export function truncateMiddle(text: string, max: number): string {
  if (text.length <= max) return text
  const marker = (omitted: number): string => `\n\n[… ${omitted} characters left out here …]\n\n`
  const room = Math.max(0, max - marker(text.length).length)
  const head = Math.ceil(room * 0.6)
  const tail = room - head
  const omitted = text.length - head - tail
  return `${text.slice(0, head)}${marker(omitted)}${tail > 0 ? text.slice(text.length - tail) : ''}`
}
