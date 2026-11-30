/// <reference types="node" />
process.env.TZ = 'America/Sao_Paulo'

import { describe, expect, it } from 'vitest'
import { calendarNotes, clock, dayStart, eventMoments, eventTime, untilMidnight, updatedLabel } from './format'

const at = (hour: number, minute = 0, day = 13): number => new Date(2026, 9, day, hour, minute).getTime()
const event = (start: number, end: number, allDay = false): { start: number; end: number; allDay: boolean } => ({ start, end, allDay })

describe('dates and times', () => {
  it('finds the local midnight of a day', () => {
    expect(dayStart('2026-10-13')).toBe(at(0))
    expect(dayStart('2026-13-45x')).toBeNull()
  })

  it('uses the clock of the locale: 24 hours or 12', () => {
    expect(clock(at(8, 5), 'en-GB')).toBe('08:05')
    expect(clock(at(8, 5), 'pt-BR')).toBe('08:05')
    expect(clock(at(20, 5), 'en-US').replace(/\s/g, ' ')).toBe('8:05 PM')
  })

  it('words an event within its day', () => {
    const from = at(0)
    const to = at(0, 0, 14)
    expect(eventTime(event(at(9), at(9, 30)), from, to, 'en-GB')).toBe('09:00 – 09:30')
    expect(eventTime(event(at(9), at(9)), from, to, 'en-GB')).toBe('09:00')
    expect(eventTime(event(from, to, true), from, to, 'en-GB')).toBe('Dia todo')
    expect(eventTime(event(at(22, 0, 12), at(1)), from, to, 'en-GB')).toBe('até 01:00')
    expect(eventTime(event(at(23), at(2, 0, 14)), from, to, 'en-GB')).toBe('desde 23:00')
    expect(eventTime(event(at(12, 0, 12), at(12, 0, 14)), from, to, 'en-GB')).toBe('Dia todo')
  })

  it('says when the briefing was updated', () => {
    expect(updatedLabel(at(8, 5), at(9), 'pt-BR')).toBe('Atualizado às 08:05')
    expect(updatedLabel(at(22, 5, 12), at(9), 'pt-BR')).toBe('Atualizado em 12 de out, 22:05')
  })

  it('counts down to the next local midnight', () => {
    expect(untilMidnight(at(23, 59))).toBe(60_000)
    expect(untilMidnight(at(0))).toBe(24 * 3_600_000)
    expect(untilMidnight(at(0, 0, 14) - 10)).toBe(1000)
    // 3 November 2018 was 23 hours long in São Paulo.
    expect(untilMidnight(new Date(2018, 10, 3, 12).getTime())).toBe(12 * 3_600_000)
    expect(untilMidnight(new Date(2018, 10, 4, 12).getTime())).toBe(12 * 3_600_000)
  })
})

describe('calendars that could not be read', () => {
  it('says it once per reason, with when the agenda was last read', () => {
    const notes = calendarNotes(
      [
        { label: 'Work', error: 'offline', updatedAt: at(8, 5) },
        { label: 'Home', error: 'offline', updatedAt: at(7, 50) },
        { label: 'Club', error: 'forbidden' }
      ],
      at(9),
      'pt-BR'
    )
    expect(notes).toEqual([
      'Work, Home: Não foi possível acessar o calendário. Talvez você esteja sem internet. Atualizado às 07:50.',
      'Club: O calendário recusou o pedido. O endereço secreto pode ter sido trocado.'
    ])
    expect(calendarNotes([], at(9))).toEqual([])
    expect(calendarNotes([{ label: 'X' }], at(9))).toEqual(['X: Não foi possível ler o calendário.'])
  })
})

describe('what is now and what is next', () => {
  const day = [event(at(0), at(0, 0, 14), true), event(at(9), at(9, 30)), event(at(11), at(12)), event(at(15), at(15))]

  it('marks the event going on', () => {
    expect(eventMoments(day, at(11, 30))).toEqual(['day', 'past', 'now', 'later'])
    expect(eventMoments(day, at(9))).toEqual(['day', 'now', 'later', 'later'])
  })

  it('marks the next one only when nothing is going on', () => {
    expect(eventMoments(day, at(8))).toEqual(['day', 'next', 'later', 'later'])
    expect(eventMoments(day, at(10))).toEqual(['day', 'past', 'next', 'later'])
    expect(eventMoments(day, at(12))).toEqual(['day', 'past', 'past', 'next'])
    expect(eventMoments(day, at(15))).toEqual(['day', 'past', 'past', 'now'])
    expect(eventMoments(day, at(16))).toEqual(['day', 'past', 'past', 'past'])
    expect(eventMoments([], at(8))).toEqual([])
  })

  it('finds the next one whatever the order', () => {
    expect(eventMoments([event(at(15), at(16)), event(at(11), at(12))], at(8))).toEqual(['later', 'next'])
  })
})
