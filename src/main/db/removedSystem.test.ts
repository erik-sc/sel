// The Meditations and the Sky were built-in pages until 1.0.0 removed them (`props.system`
// 'notebook' and 'sky'). Their pages stay in the workspace, mark and all, and are ordinary pages
// now: they can be renamed, moved, archived and trashed, and what they hold can be edited.
import { beforeEach, describe, expect, it } from 'vitest'
import type { Repository } from './repository'
import { openTestRepository } from './testing'

let repo: Repository
let t = 0

beforeEach(() => {
  t = Date.UTC(2026, 10, 30)
  repo = openTestRepository(':memory:', { clock: () => ++t })
})

describe('pages that were built in before 1.0.0', () => {
  for (const [id, system] of [
    ['sel-notebook', 'notebook'],
    ['sel-sky', 'sky']
  ] as const) {
    it(`treats the old ${system} page as an ordinary page`, () => {
      const page = repo.create({ id, type: 'page', parentId: null, props: { title: [['Old']], system } })
      const line = repo.create({ type: 'text', parentId: page.id, props: { title: [['A line from long ago']] } })
      repo.update(page.id, { props: { title: [['Renamed']] } })
      repo.update(line.id, { props: { title: [['Edited']] } })
      const home = repo.create({ type: 'page', parentId: null, props: { title: [['Home']] } })
      repo.move(page.id, home.id, null)
      expect(repo.get(page.id)).toMatchObject({ parentId: home.id, props: { title: [['Renamed']], system } })
      expect(repo.get(line.id)?.props.title).toEqual([['Edited']])
      repo.delete(page.id)
      expect(repo.get(page.id)?.trashedAt).not.toBeNull()
    })
  }
})
