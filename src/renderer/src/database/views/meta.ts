/**
 * The words and tone of a date in a row's grey metadata line, as in Reminders: "Hoje",
 * "Amanhã", "Ontem", else "sáb, 28 de nov". Late dates are coral, today's moss. Pure.
 */

function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

function dayDiff(iso: string, today: string): number {
  return Math.round((parseDay(iso).getTime() - parseDay(today).getTime()) / 86_400_000)
}

export function shortDay(iso: string, today: string): string {
  const diff = dayDiff(iso, today)
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Amanhã'
  if (diff === -1) return 'Ontem'
  const date = parseDay(iso)
  const sameYear = iso.slice(0, 4) === today.slice(0, 4)
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  const day = date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
  return `${weekday}, ${day.replace(/\./g, '')}`
}

/** 'late' for a date before today on a row not done, 'today' for today, else null. */
export function dayTone(iso: string, today: string, done: boolean): 'late' | 'today' | null {
  const diff = dayDiff(iso, today)
  if (diff < 0) return done ? null : 'late'
  return diff === 0 ? 'today' : null
}
