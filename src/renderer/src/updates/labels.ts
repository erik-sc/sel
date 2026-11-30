/**
 * What the update notice and the Updates settings say for a status from the main process.
 *
 * Pure: no React, no store, no `window.api`. Unit-tested.
 */
import type { UpdateStatus } from '../../../shared/updates'

export type UpdateAction = 'download' | 'restart' | 'later' | 'check'

export interface UpdateNotice {
  message: string
  /** 0 to 100 while downloading, otherwise null. */
  percent: number | null
  /** The release notes of the version on offer. */
  notesUrl: string | null
  actions: { id: UpdateAction; label: string; primary?: boolean }[]
}

const LATER = { id: 'later', label: 'Depois' } as const

/** True when the download the user asked for failed: they can try it again. */
function downloadFailed(status: UpdateStatus): boolean {
  return status.phase === 'error' && status.version !== null
}

/**
 * The notice in the window, or null for none. It appears only once there is a new version, and
 * goes away when the user says Later. A check that found nothing, or failed, says nothing here.
 */
export function noticeFor(status: UpdateStatus | null): UpdateNotice | null {
  if (!status || status.dismissed || !status.version) return null
  const name = `sel ${status.version}`
  const base = { percent: null, notesUrl: status.notesUrl }
  switch (status.phase) {
    case 'available':
      return { ...base, message: `${name} está disponível.`, actions: [{ id: 'download', label: 'Baixar', primary: true }, LATER] }
    case 'downloading':
      return { ...base, message: `Baixando ${name}…`, percent: status.percent, actions: [LATER] }
    case 'ready':
      return {
        ...base,
        message: `${name} está pronta. Reinicie para usar, ou ela é instalada quando você sair.`,
        actions: [{ id: 'restart', label: 'Reiniciar agora', primary: true }, LATER]
      }
    case 'error':
      return downloadFailed(status)
        ? {
            ...base,
            message: status.error ?? 'O download não terminou.',
            actions: [{ id: 'download', label: 'Tentar de novo', primary: true }, LATER]
          }
        : null
    default:
      return null
  }
}

/** The line under the version in Settings. */
export function statusLine(status: UpdateStatus | null): string {
  if (!status) return ''
  if (!status.supported) return 'As atualizações só funcionam no app instalado.'
  const name = status.version ? `sel ${status.version}` : ''
  switch (status.phase) {
    case 'checking':
      return 'Procurando uma versão nova…'
    case 'current':
      return 'Esta é a versão mais nova.'
    case 'available':
      return `${name} está disponível.`
    case 'downloading':
      return `Baixando ${name}… ${status.percent}%`
    case 'ready':
      return `${name} está pronta. Ela é instalada quando você sair do sel.`
    case 'error':
      return status.error ?? 'Algo deu errado.'
    default:
      return 'Ainda não verificado.'
  }
}

/** The one button in Settings: what can be done next. */
export function nextAction(status: UpdateStatus | null): { id: UpdateAction; label: string; busy: boolean } {
  if (!status) return { id: 'check', label: 'Procurar agora', busy: true }
  switch (status.phase) {
    case 'checking':
      return { id: 'check', label: 'Procurando…', busy: true }
    case 'available':
      return { id: 'download', label: 'Baixar', busy: false }
    case 'downloading':
      return { id: 'download', label: 'Baixando…', busy: true }
    case 'ready':
      return { id: 'restart', label: 'Reiniciar agora', busy: false }
    case 'error':
      return downloadFailed(status)
        ? { id: 'download', label: 'Tentar de novo', busy: false }
        : { id: 'check', label: 'Procurar agora', busy: false }
    default:
      return { id: 'check', label: 'Procurar agora', busy: !status.supported }
  }
}
