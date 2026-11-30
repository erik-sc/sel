import { randomUUID } from 'node:crypto'
import type { BlockProps, BlockType, DatabaseView, Op, PropertySchema, RichText } from '../../shared/types'
import type { Repository } from './repository'

const SEEDED_KEY = 'seeded'

/** Creates the welcome content the first time the database is opened. Returns the page id. */
export function seedIfEmpty(repo: Repository): string | null {
  if (repo.getSetting(SEEDED_KEY) || !repo.isEmpty()) return null
  const id = seed(repo)
  repo.setSetting(SEEDED_KEY, true)
  repo.drainChanges()
  return id
}

function seed(repo: Repository): string {
  const ops: Op[] = []
  const add = (type: BlockType, parentId: string | null, props: BlockProps = {}): string => {
    const id = randomUUID()
    ops.push({ op: 'create', input: { id, type, parentId, props } })
    return id
  }
  const t = (text: string): RichText => [[text]]

  const page = add('page', null, { title: t('Primeiros passos') })
  add('text', page, {
    title: [
      ['Boas-vindas ao '],
      ['sel', [['b']]],
      [': um bloco de notas que guarda tudo num arquivo no '],
      ['seu', [['i']]],
      [' computador. Tudo aqui é nota, e uma nota pode ter outras dentro.']
    ]
  })
  add('text', page, {
    title: [
      ['Digite '],
      ['/', [['c']]],
      [' numa linha vazia para inserir texto, um título, uma lista de tarefas, uma tabela ou uma subpágina.']
    ]
  })

  add('heading_2', page, { title: t('O básico') })
  add('bulleted_list', page, {
    title: [['# ', [['c']]], [' e um espaço viram um título; '], ['[] ', [['c']]], [' e um espaço, uma lista de tarefas.']]
  })
  add('bulleted_list', page, { title: [['Aperte '], ['Ctrl+P', [['c']]], [' para buscar qualquer nota.']] })
  add('bulleted_list', page, { title: t('Arraste a alça à esquerda de um bloco para mudar a ordem.') })
  add('bulleted_list', page, {
    title: [
      ['O texto pode ser '],
      ['negrito', [['b']]],
      [', '],
      ['itálico', [['i']]],
      [', '],
      ['sublinhado', [['u']]],
      [', '],
      ['tachado', [['s']]],
      [' ou '],
      ['código', [['c']]],
      ['.']
    ]
  })

  add('heading_2', page, { title: t('Lista de tarefas') })
  add('text', page, { title: t('O que tem data e ainda não foi marcado aparece em Hoje e no Calendário.') })

  const schema: Record<string, PropertySchema> = {
    title: { id: 'title', name: 'Nome', type: 'title' },
    done: { id: 'done', name: 'Feito', type: 'checkbox' },
    due: { id: 'due', name: 'Data', type: 'date' }
  }
  const order = ['title', 'done', 'due']
  const views: DatabaseView[] = [{ id: randomUUID(), name: 'Lista', type: 'list', visibleProperties: order, filters: [], sorts: [] }]
  const database = add('database', page, { title: t('Primeiras tarefas'), schema, views })

  const day = (offset: number): string => {
    const d = new Date(Date.now() + offset * 86_400_000)
    const pad = (n: number): string => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  add('page', database, { title: t('Ler esta nota'), values: { done: true, due: { start: day(0) } } })
  add('page', database, { title: t('Escrever a primeira nota'), values: { done: false, due: { start: day(0) } } })
  add('page', database, { title: t('Ligar a sincronização em Ajustes'), values: { done: false, due: { start: day(7) } } })

  repo.apply(ops)
  return page
}
