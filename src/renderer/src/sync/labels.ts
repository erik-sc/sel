// What the state of sync reads as, in plain words. Pure: shared by the indicator, the settings
// section and the notifications, and tested without a window.
import { checkRemoteUrl, REMOTE_URL_PROBLEMS, SYNC_LIMITS, type SyncActivity, type SyncStatus } from '../../../shared/sync'

export type SyncTone = 'quiet' | 'busy' | 'calm' | 'attention'

export interface SyncSummary {
  /** A few words: the tooltip of the indicator, the status line in Settings. */
  label: string
  tone: SyncTone
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const DAY_FORMAT = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' })
const TIME_FORMAT = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false })
const day = (then: number): string => DAY_FORMAT.format(new Date(then)).replace('.', '')

/** "agora há pouco", "há 5 minutos", "há 2 horas", "ontem", "12 de out". */
export function ago(then: number, now: number): string {
  const diff = Math.max(0, now - then)
  if (diff < MINUTE) return 'agora há pouco'
  if (diff < HOUR) {
    const minutes = Math.floor(diff / MINUTE)
    return `há ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`
  }
  if (diff < DAY) {
    const hours = Math.floor(diff / HOUR)
    return `há ${hours} ${hours === 1 ? 'hora' : 'horas'}`
  }
  if (diff < 2 * DAY) return 'ontem'
  return day(then)
}

/** "14:32" today, "12 de out, 14:32" otherwise. */
export function when(then: number, now: number): string {
  const sameDay = new Date(then).toDateString() === new Date(now).toDateString()
  return sameDay ? TIME_FORMAT.format(new Date(then)) : `${day(then)}, ${TIME_FORMAT.format(new Date(then))}`
}

/** "1 nota", "3 notas". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** The state in a few words, and how loudly to show it. */
export function summarize(status: SyncStatus): SyncSummary {
  if (!status.configured) return { label: 'Sincronização não configurada', tone: 'quiet' }
  if (status.state === 'syncing') return { label: 'Sincronizando…', tone: 'busy' }
  if (status.paused) return { label: 'Sincronização pausada', tone: 'calm' }
  if (status.state === 'offline') return { label: 'Sem conexão: suas mudanças sincronizam quando ela voltar', tone: 'calm' }
  if (status.state === 'needs-auth') return { label: 'A sincronização precisa que você entre no git', tone: 'attention' }
  if (status.state === 'error') return { label: 'A sincronização precisa de atenção', tone: 'attention' }
  if (status.pending > 0) return { label: 'Mudanças esperando para sincronizar', tone: 'quiet' }
  return { label: 'Sincronizado', tone: 'quiet' }
}

/** The second half of the status line: when it last worked. */
export function lastSynced(status: SyncStatus, now: number): string {
  return status.lastSyncAt ? `Última sincronização ${ago(status.lastSyncAt, now)}` : 'Ainda não sincronizado'
}

/** One line of the activity list. */
export function describeActivity(entry: SyncActivity): string {
  const parts: string[] = []
  if (entry.sent > 0) parts.push(`${plural(entry.sent, 'nota enviada', 'notas enviadas')}`)
  if (entry.received > 0)
    parts.push(`${plural(entry.received, 'nota recebida', 'notas recebidas')}${entry.from ? ` de ${entry.from}` : ''}`)
  if (entry.appearance) parts.push(parts.length ? 'ajustes atualizados' : 'Ajustes atualizados')
  if (entry.error) parts.push(parts.length ? 'depois parou com um problema' : 'Não foi possível sincronizar')
  if (!parts.length) return entry.conflicts.length ? 'Mudanças mescladas' : 'Nada para sincronizar'
  return parts.join(', ')
}

export function conflictCount(entry: SyncActivity): number {
  return entry.conflicts.reduce((total, page) => total + page.blocks, 0)
}

/** The words of the notification after a merge that had to choose. */
export function conflictMessage(entry: SyncActivity): string {
  const count = conflictCount(entry)
  return count === 1
    ? "1 bloco mudou nos dois dispositivos; a outra versão está na Lixeira, como 'Conflito: …'"
    : `${count} blocos mudaram nos dois dispositivos; as outras versões estão na Lixeira, como 'Conflito: …'`
}

/** Where the version a merge did not keep went (sync writes it as a page in the trash). */
export function conflictWhere(count: number): string {
  return count === 1 ? "A outra versão está na Lixeira, como 'Conflito: …'." : "As outras versões estão na Lixeira, como 'Conflito: …'."
}

/** What is wrong with the address in the field, or null when it can be used. Empty is not an error yet. */
export function urlProblem(value: string, allowLocal = false): string | null {
  const text = value.trim()
  if (!text) return null
  const checked = checkRemoteUrl(text, allowLocal)
  return checked.ok ? null : REMOTE_URL_PROBLEMS[checked.problem]
}

export function passphraseProblem(value: string, repeat: string | null): string | null {
  if (!value) return null
  if (value.length < SYNC_LIMITS.passphraseMin) return `Use pelo menos ${SYNC_LIMITS.passphraseMin} caracteres.`
  if (value.length > SYNC_LIMITS.passphraseMax) return 'Longa demais.'
  if (repeat !== null && repeat !== '' && repeat !== value) return 'As duas frases secretas não são iguais.'
  return null
}

/** Shown at the top of Ajustes → Sincronização: a 0.15 device mishandles the Tasks database inside the note "Tarefas". */
export const UPDATE_ALL_FIRST =
  "Atualize todos os dispositivos para a 1.0.0 antes de sincronizar: uma versão 0.15 não entende o banco de Tarefas dentro da nota 'Tarefas' e pode recusar edições ou apagá-lo ao esvaziar a lixeira."
