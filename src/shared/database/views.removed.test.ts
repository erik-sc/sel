import { describe, expect, it } from 'vitest'
import type { DatabaseView, PropertySchema } from '../types'
import { ensureDatabaseProps, sanitizeViews } from './normalize'

const schema = { title: { id: 'title', name: 'Name', type: 'title' } } as unknown as Record<string, PropertySchema>

describe('views 1.0.0 removed', () => {
  it('a stored chart, gallery or calc view opens as a table', () => {
    const views = ['chart', 'gallery', 'calc'].map((type, i) => ({ id: `v${i}`, name: type, type })) as unknown as DatabaseView[]
    expect(sanitizeViews(views, schema).map((v) => v.type)).toEqual(['table', 'table', 'table'])
  })

  it('is not a change to write back: the stored view keeps its type', () => {
    const stored = [
      { id: 'c', name: 'Chart', type: 'chart', visibleProperties: ['title'], filters: [], sorts: [], chart: { kind: 'bar' } }
    ] as unknown as DatabaseView[]
    const result = ensureDatabaseProps({ schema, views: stored })
    expect(result.views[0].type).toBe('table')
    expect(result.changed).toBe(false)
  })
})
