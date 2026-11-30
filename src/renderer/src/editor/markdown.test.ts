import { describe, expect, it } from 'vitest'
import {
  applyInlineShortcut,
  detectBlockShortcut,
  detectInlineShortcut,
  isTaskListShortcut,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  parseMarkdownNodes
} from './markdown'
import {
  defaultDatabaseProps,
  taskListDatabaseProps,
  filterSlashItems,
  isCssCover,
  COVER_PRESETS,
  PLACEHOLDERS,
  SLASH_ITEMS,
  TURN_INTO,
  todayInWords
} from './blockTypes'

describe('detectBlockShortcut', () => {
  it('detects headings', () => {
    // "# " makes the note's one heading, "Título" (heading 2), as the menu and the toolbar do.
    expect(detectBlockShortcut('# ')).toEqual({ type: 'heading_2' })
    expect(detectBlockShortcut('## ')).toEqual({ type: 'heading_2' })
    expect(detectBlockShortcut('### ')).toEqual({ type: 'heading_3' })
    expect(detectBlockShortcut('#### ')).toBeNull()
  })

  it('detects lists', () => {
    expect(detectBlockShortcut('- ')?.type).toBe('bulleted_list')
    expect(detectBlockShortcut('* ')?.type).toBe('bulleted_list')
    expect(detectBlockShortcut('1. ')?.type).toBe('numbered_list')
    expect(detectBlockShortcut('12. ')?.type).toBe('numbered_list')
  })

  it('leaves "[] " to the task list and no longer makes the retired types', () => {
    expect(isTaskListShortcut('[] ')).toBe(true)
    expect(isTaskListShortcut('[ ] ')).toBe(true)
    expect(isTaskListShortcut('[x] ')).toBe(false)
    expect(isTaskListShortcut('a[] ')).toBe(false)
    for (const s of ['[] ', '[ ] ', '[x] ', '> ', '" ', '>> ']) expect(detectBlockShortcut(s)).toBeNull()
  })

  it('detects code and divider', () => {
    expect(detectBlockShortcut('```')?.type).toBe('code')
    expect(detectBlockShortcut('---')?.type).toBe('divider')
  })

  it('ignores anything that is not exactly a trigger', () => {
    for (const s of ['', '#', '-', '--', 'a# ', ' # ', '1.', '1) ', 'x- ', '``', '> x']) {
      expect(detectBlockShortcut(s)).toBeNull()
    }
  })
})

describe('detectInlineShortcut', () => {
  const at = (s: string) => detectInlineShortcut(s, s.length)

  it('detects bold, italic, code and strike at the caret', () => {
    expect(at('say **hi**')).toEqual({ start: 4, end: 10, delimLength: 2, mark: ['b'] })
    expect(at('say *hi*')).toEqual({ start: 4, end: 8, delimLength: 1, mark: ['i'] })
    expect(at('say `hi`')).toEqual({ start: 4, end: 8, delimLength: 1, mark: ['c'] })
    expect(at('say ~~hi~~')).toEqual({ start: 4, end: 10, delimLength: 2, mark: ['s'] })
    expect(at('_hi_')?.mark).toEqual(['i'])
  })

  it('does not fire while a bold is still being typed', () => {
    expect(at('**bold*')).toBeNull()
    expect(at('**')).toBeNull()
    expect(at('***')).toBeNull()
    expect(at('****')).toBeNull()
  })

  it('requires content without surrounding whitespace', () => {
    expect(at('a * b *')).toBeNull()
    expect(at('** x**')).toBeNull()
    expect(at('``')).toBeNull()
    expect(at('2 * 3 * 4*')).toBeNull()
  })

  it('leaves snake_case alone', () => {
    expect(at('my_var_')).toBeNull()
    expect(at('a _b_')?.start).toBe(2)
  })

  it('only looks at text before the caret', () => {
    expect(detectInlineShortcut('*a* tail', 3)).toEqual({ start: 0, end: 3, delimLength: 1, mark: ['i'] })
    expect(detectInlineShortcut('*a* tail', 8)).toBeNull()
  })
})

describe('applyInlineShortcut', () => {
  it('removes the delimiters and marks the inner text', () => {
    const text = 'say **hi** now'
    const m = detectInlineShortcut(text, 10)
    expect(m).not.toBeNull()
    const r = applyInlineShortcut([[text]], m!)
    expect(r.rt).toEqual([['say '], ['hi', [['b']]], [' now']])
    expect(r.caret).toBe(6)
  })

  it('keeps marks that were already inside', () => {
    const m = detectInlineShortcut('*ab*', 4)!
    const r = applyInlineShortcut([['*a'], ['b', [['b']]], ['*']], m)
    expect(r.rt).toEqual([
      ['a', [['i']]],
      ['b', [['b'], ['i']]]
    ])
    expect(r.caret).toBe(2)
  })
})

describe('parseInlineMarkdown', () => {
  it('parses the basic inline marks', () => {
    expect(parseInlineMarkdown('a **b** *c* `d` ~~e~~')).toEqual([
      ['a '],
      ['b', [['b']]],
      [' '],
      ['c', [['i']]],
      [' '],
      ['d', [['c']]],
      [' '],
      ['e', [['s']]]
    ])
  })

  it('parses safe links and leaves unsafe ones as text', () => {
    expect(parseInlineMarkdown('[site](https://x.dev)')).toEqual([['site', [['a', 'https://x.dev']]]])
    expect(parseInlineMarkdown('[x](javascript:alert(1))')).toEqual([['[x](javascript:alert(1))']])
  })

  it('returns plain text untouched', () => {
    expect(parseInlineMarkdown('2 * 3 = 6')).toEqual([['2 * 3 = 6']])
    expect(parseInlineMarkdown('')).toEqual([])
  })

  it('reads underscore emphasis, but not inside snake_case words', () => {
    expect(parseInlineMarkdown('__forte__ e _leve_')).toEqual([['forte', [['b']]], [' e '], ['leve', [['i']]]])
    expect(parseInlineMarkdown('call my_var_name now')).toEqual([['call my_var_name now']])
    expect(parseInlineMarkdown('ação_x_y')).toEqual([['ação_x_y']])
  })
})

describe('parseMarkdownBlocks', () => {
  it('creates one block per non-empty line with block detection', () => {
    const blocks = parseMarkdownBlocks(
      ['# Title', '', 'plain', '- item', '* item2', '1. one', '2) two', '- [ ] todo', '[x] done', '> quote', '---'].join('\r\n')
    )
    expect(blocks.map((b) => b.type)).toEqual([
      'heading_1',
      'text',
      'bulleted_list',
      'bulleted_list',
      'numbered_list',
      'numbered_list',
      'to_do',
      'to_do',
      'quote',
      'divider'
    ])
    expect(blocks[0].title).toEqual([['Title']])
    expect(blocks[6].props).toEqual({ checked: false })
    expect(blocks[7].props).toEqual({ checked: true })
    expect(blocks[7].title).toEqual([['done']])
  })

  it('collects fenced code into a single code block', () => {
    const blocks = parseMarkdownBlocks('before\n```ts\nconst a = 1\n\n  b()\n```\nafter')
    expect(blocks).toEqual([
      { type: 'text', title: [['before']] },
      { type: 'code', title: [['const a = 1\n\n  b()']], props: { language: 'ts' } },
      { type: 'text', title: [['after']] }
    ])
  })

  it('handles an unterminated fence and empty input', () => {
    expect(parseMarkdownBlocks('```\nx')).toEqual([{ type: 'code', title: [['x']], props: undefined }])
    expect(parseMarkdownBlocks(' \n\n')).toEqual([])
  })

  it('applies inline marks inside lines', () => {
    expect(parseMarkdownBlocks('## a **b**')[0]).toEqual({ type: 'heading_2', title: [['a '], ['b', [['b']]]] })
  })

  it('joins consecutive quote lines and maps deeper headings to the smallest', () => {
    expect(parseMarkdownBlocks('> one\n> two\n>\n> three\nafter')).toEqual([
      { type: 'quote', title: [['one\ntwo\n\nthree']] },
      { type: 'text', title: [['after']] }
    ])
    expect(parseMarkdownBlocks('#### four\n###### six').map((b) => b.type)).toEqual(['heading_3', 'heading_3'])
  })
})

describe('parseMarkdownNodes', () => {
  const outline = (nodes: ReturnType<typeof parseMarkdownNodes>): unknown[] =>
    nodes.map((n) => {
      const head = `${n.type}: ${(n.props.title ?? []).map((s) => s[0]).join('')}`
      return n.children.length ? [head, outline(n.children)] : head
    })

  it('nests indented list items under the item above', () => {
    const nodes = parseMarkdownNodes(['- one', '  - one.a', '    1. deep', '  - one.b', '- two', '\t- tabbed', '- [x] done'].join('\n'))
    expect(outline(nodes)).toEqual([
      ['bulleted_list: one', [['bulleted_list: one.a', ['numbered_list: deep']], 'bulleted_list: one.b']],
      ['bulleted_list: two', ['bulleted_list: tabbed']],
      'to_do: done'
    ])
    expect(nodes[2].props.checked).toBe(true)
  })

  it('keeps a code fence inside a list item, without the item indentation', () => {
    const nodes = parseMarkdownNodes(['1. step', '   ```sh', '   npm test', '     --watch', '   ```', '2. next'].join('\n'))
    expect(outline(nodes)).toEqual([['numbered_list: step', ['code: npm test\n  --watch']], 'numbered_list: next'])
    expect(nodes[0].children[0].props.language).toBe('sh')
  })

  it('leaves plain lines, headings and indented text outside of lists flat', () => {
    const nodes = parseMarkdownNodes(['- item', '## Heading', '  indented', 'Rua A, 1', 'São Paulo'].join('\n'))
    expect(outline(nodes)).toEqual(['bulleted_list: item', 'heading_2: Heading', 'text: indented', 'text: Rua A, 1', 'text: São Paulo'])
  })

  it('stays within the clipboard depth on absurd indentation', () => {
    const lines = Array.from({ length: 200 }, (_, i) => `${' '.repeat(i)}- level ${i}`)
    let depth = 0
    for (let n = parseMarkdownNodes(lines.join('\n')); n.length; n = n[0].children) depth++
    expect(depth).toBeLessThanOrEqual(32)
  })
})

describe('block catalogue', () => {
  it('offers the notepad set first, then the kept block types, in Portuguese', () => {
    expect(SLASH_ITEMS.map((i) => i.label)).toEqual([
      'Texto',
      'Título',
      'Lista de tarefas',
      'Tabela',
      'Subpágina',
      'Data de hoje',
      'Lista com marcadores',
      'Lista numerada',
      'Imagem',
      'Código',
      'Divisor',
      'Visualização vinculada'
    ])
    for (const item of SLASH_ITEMS) expect(item.hint.length).toBeGreaterThan(3)
    // Retired types are not offered (they still render when a note has them).
    const types = SLASH_ITEMS.map((i) => i.type)
    for (const retired of ['toggle', 'quote', 'callout', 'to_do', 'bookmark', 'heading_1', 'heading_3', 'equation'])
      expect(types).not.toContain(retired)
    expect(SLASH_ITEMS.find((i) => i.id === 'title')?.type).toBe('heading_2')
    expect(SLASH_ITEMS.find((i) => i.id === 'tasks')?.make).toBe('tasks')
    expect(SLASH_ITEMS.find((i) => i.id === 'today')?.make).toBe('today')
    expect(TURN_INTO.map((i) => i.type)).toEqual(['text', 'heading_2', 'bulleted_list', 'numbered_list', 'code'])
  })

  it('filters as you type, in Portuguese or English, accents and case aside', () => {
    const ids = (query: string): string[] => filterSlashItems(query).map((i) => i.id)
    expect(filterSlashItems('')).toHaveLength(SLASH_ITEMS.length)
    expect(ids('ta')[0]).toBe('table')
    expect(ids('tabela')).toEqual(['table'])
    expect(ids('titulo')[0]).toBe('title')
    expect(ids('Título')[0]).toBe('title')
    expect(ids('tarefa')[0]).toBe('tasks')
    expect(ids('todo')[0]).toBe('tasks')
    expect(ids('data')[0]).toBe('today')
    expect(ids('hoje')).toEqual(['today'])
    expect(ids('sub')[0]).toBe('subpage')
    expect(ids('imagem')).toEqual(['image'])
    expect(ids('codigo')).toEqual(['code'])
    expect(ids('heading')[0]).toBe('title')
    expect(ids('lista').slice(0, 3)).toEqual(['tasks', 'bullet', 'number'])
    expect(ids('vinculada')).toEqual(['db-linked'])
    expect(ids('zzzz')).toEqual([])
  })

  it('writes today in words, as Brazilians do', () => {
    expect(todayInWords(new Date(2026, 10, 30))).toBe('30 de novembro de 2026')
    expect(todayInWords(new Date(2027, 0, 1))).toBe('1 de janeiro de 2027')
  })

  it('invites to write in an empty paragraph', () => {
    expect(PLACEHOLDERS.text).toBe('Escreva, ou digite / para inserir')
    expect(PLACEHOLDERS.heading_2).toBe('Título')
  })

  it('builds a default database schema', () => {
    let n = 0
    const props = defaultDatabaseProps('board', () => `id${++n}`)
    const schema = Object.values(props.schema ?? {})
    expect(schema.map((p) => [p.name, p.type])).toEqual([
      ['Nome', 'title'],
      ['Status', 'select']
    ])
    const status = schema[1]
    expect(status.options?.map((o) => o.name)).toEqual(['A fazer', 'Fazendo', 'Feito'])
    expect(props.views).toHaveLength(1)
    expect(props.views?.[0]).toMatchObject({ type: 'board', groupBy: status.id, visibleProperties: ['title', status.id] })
    expect(defaultDatabaseProps('table', () => `x${++n}`).views?.[0].groupBy).toBeUndefined()
  })

  it('builds a task list: a list with a box to tick and a date, so its rows reach Today', () => {
    let n = 0
    const props = taskListDatabaseProps(() => `t${++n}`)
    const schema = Object.values(props.schema ?? {})
    expect(schema.map((p) => [p.name, p.type])).toEqual([
      ['Nome', 'title'],
      ['Feito', 'checkbox'],
      ['Data', 'date']
    ])
    expect(props.views?.[0]).toMatchObject({ type: 'list', visibleProperties: ['title', schema[1].id, schema[2].id] })
  })

  it('recognises token-based covers only', () => {
    for (const preset of COVER_PRESETS) expect(isCssCover(preset)).toBe(true)
    expect(isCssCover('sel-file://a.png')).toBe(false)
    expect(isCssCover('url(https://evil.example/x.png)')).toBe(false)
    expect(isCssCover('var(--c-blue-bg); background: url(x)')).toBe(false)
  })
})
