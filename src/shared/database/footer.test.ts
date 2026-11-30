// The footer of a table: what a column offers, how a click moves on, and what is added up.
import { describe, expect, it } from 'vitest'
import type { Block, DatabaseView, PropertySchema, PropertyValue } from '../types'
import * as L from '.'

const title: PropertySchema = { id: 't', name: 'Nome', type: 'title' }
const amount: PropertySchema = { id: 'v', name: 'Valor mensal', type: 'number', numberFormat: 'currency' }
const plain: PropertySchema = { id: 'n', name: 'Quantidade', type: 'number' }
const done: PropertySchema = { id: 'ok', name: 'Feito', type: 'checkbox' }
const notes: PropertySchema = { id: 'x', name: 'Notas', type: 'text' }
const schema: L.Schema = { t: title, v: amount, n: plain, ok: done, x: notes }

function row(id: string, name: string, values: Record<string, PropertyValue>): Block {
  return {
    id,
    type: 'page',
    parentId: 'db',
    content: [],
    props: { title: [[name]], values },
    createdAt: 0,
    updatedAt: 0,
    trashedAt: null
  } as unknown as Block
}

const rows = [
  row('a', 'Salário', { v: 5000, n: 1, ok: true, x: 'mensal' }),
  row('b', 'Aluguel', { v: -1800.1, n: 2 }),
  row('c', 'Mercado', { v: -900.2, x: '' }),
  row('d', '', {})
]

describe('footer choices', () => {
  it('offers sums for numbers and counts for anything else', () => {
    expect(L.footerChoices(amount, schema)).toEqual(['sum', 'average', 'min', 'max', 'count'])
    expect(L.footerChoices(notes, schema)).toEqual(['count', 'empty', 'filled'])
    expect(L.footerChoices(title, schema)).toEqual(['count', 'empty', 'filled'])
  })

  it('cycles through them and back to none', () => {
    const seen: (L.FooterCalc | null)[] = []
    let current: L.FooterCalc | null = null
    for (let i = 0; i < 6; i++) {
      current = L.nextFooterCalc(amount, current, schema)
      seen.push(current)
    }
    expect(seen).toEqual(['sum', 'average', 'min', 'max', 'count', null])
    expect(L.nextFooterCalc(notes, null, schema)).toBe('count')
    expect(L.nextFooterCalc(notes, 'filled', schema)).toBeNull()
    // A choice the column no longer offers (its type changed) starts over.
    expect(L.nextFooterCalc(notes, 'sum', schema)).toBe('count')
  })
})

describe('computing the footer', () => {
  it('adds up numbers, skipping the empty ones', () => {
    expect(L.computeFooter(rows, amount, 'sum')).toBeCloseTo(2299.7, 6)
    expect(L.computeFooter(rows, amount, 'sum')).toBe(2299.7)
    expect(L.computeFooter(rows, amount, 'average')).toBeCloseTo(766.5667, 3)
    expect(L.computeFooter(rows, amount, 'min')).toBe(-1800.1)
    expect(L.computeFooter(rows, amount, 'max')).toBe(5000)
    expect(L.computeFooter(rows, amount, 'count')).toBe(4)
  })

  it('has nothing to add up without numbers', () => {
    expect(L.computeFooter([], amount, 'sum')).toBeNull()
    expect(L.computeFooter([rows[3]], plain, 'max')).toBeNull()
    expect(L.computeFooter([], amount, 'count')).toBe(0)
  })

  it('counts empty and filled cells; a ticked box is filled', () => {
    expect(L.computeFooter(rows, notes, 'filled')).toBe(1)
    expect(L.computeFooter(rows, notes, 'empty')).toBe(3)
    expect(L.computeFooter(rows, title, 'empty')).toBe(1)
    expect(L.computeFooter(rows, done, 'filled')).toBe(1)
    expect(L.computeFooter(rows, done, 'empty')).toBe(3)
  })

  it('writes values in the column format, in pt-BR', () => {
    const nbsp = (text: string): string => text.replace(/\s/g, ' ')
    expect(nbsp(L.footerText(2299.7, 'sum', amount, schema))).toBe('R$ 2.299,70')
    expect(nbsp(L.footerText(-1800.1, 'min', amount, schema))).toBe('-R$ 1.800,10')
    expect(L.footerText(1234.5, 'average', plain, schema)).toBe('1.234,5')
    expect(L.footerText(1200, 'count', amount, schema)).toBe('1.200')
    expect(L.footerText(null, 'sum', amount, schema)).toBe('—')
  })
})

describe('the footer in a view', () => {
  const view = (footer: unknown): DatabaseView =>
    ({ id: 'v1', name: 'Tabela', type: 'table', visibleProperties: ['t', 'v'], filters: [], sorts: [], footer }) as DatabaseView

  it('keeps choices the columns offer and drops the rest', () => {
    const [clean] = L.sanitizeViews([view({ v: 'sum', x: 'sum', gone: 'count', ok: 'filled', t: 'nope' })], schema)
    expect(clean.footer).toEqual({ v: 'sum', ok: 'filled' })
  })

  it('leaves a clean view as it was', () => {
    const source = view({ v: 'sum' })
    expect(L.sanitizeViews([source], schema)[0]).toBe(source)
    const none = view(undefined)
    delete none.footer
    expect(L.sanitizeViews([none], schema)[0]).toBe(none)
  })

  it('sets and clears one column', () => {
    const base = view({ v: 'sum' })
    expect(L.setFooterCalc(base, 'n', 'max').footer).toEqual({ v: 'sum', n: 'max' })
    expect(L.setFooterCalc(base, 'v', null).footer).toEqual({})
  })
})
