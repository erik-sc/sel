import { describe, expect, it } from 'vitest'
import { dayTone, shortDay } from './meta'

describe('shortDay', () => {
  const today = '2026-11-30'
  it('says today, tomorrow and yesterday in words', () => {
    expect(shortDay('2026-11-30', today)).toBe('Hoje')
    expect(shortDay('2026-12-01', today)).toBe('Amanhã')
    expect(shortDay('2026-11-29', today)).toBe('Ontem')
  })
  it('says other days as a short weekday, day and month', () => {
    expect(shortDay('2026-11-28', today)).toBe('sáb, 28 de nov')
    expect(shortDay('2026-12-25', today)).toBe('sex, 25 de dez')
  })
  it('adds the year when it is not this one', () => {
    expect(shortDay('2027-02-19', today)).toBe('sex, 19 de fev de 2027')
  })
})

describe('dayTone', () => {
  const today = '2026-11-30'
  it('is late before today unless done, today on today, nothing after', () => {
    expect(dayTone('2026-11-28', today, false)).toBe('late')
    expect(dayTone('2026-11-28', today, true)).toBe(null)
    expect(dayTone('2026-11-30', today, false)).toBe('today')
    expect(dayTone('2026-12-02', today, false)).toBe(null)
  })
})
