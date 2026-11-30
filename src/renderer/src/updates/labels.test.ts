import { describe, expect, it } from 'vitest'
import { emptyUpdateStatus, type UpdateStatus } from '../../../shared/updates'
import { nextAction, noticeFor, statusLine } from './labels'

const status = (patch: Partial<UpdateStatus> = {}): UpdateStatus => ({ ...emptyUpdateStatus('0.2.0', true), ...patch })
const offer = { version: '0.3.0', notesUrl: 'https://github.com/erik-sc/sel/releases/tag/v0.3.0' }

describe('the update notice', () => {
  it('appears only when there is a new version', () => {
    expect(noticeFor(null)).toBeNull()
    for (const phase of ['idle', 'checking', 'current'] as const) expect(noticeFor(status({ phase })), phase).toBeNull()
    // A check that failed is not worth interrupting anyone for.
    expect(noticeFor(status({ phase: 'error', error: 'O sel não conseguiu falar com o GitHub para procurar uma versão nova.' }))).toBeNull()
  })

  it('offers the download or Later, with the release notes', () => {
    const notice = noticeFor(status({ phase: 'available', ...offer }))
    expect(notice).toMatchObject({ message: 'sel 0.3.0 está disponível.', notesUrl: offer.notesUrl, percent: null })
    expect(notice?.actions.map((action) => action.id)).toEqual(['download', 'later'])
  })

  it('shows the progress of the download', () => {
    expect(noticeFor(status({ phase: 'downloading', percent: 42, ...offer }))).toMatchObject({
      message: 'Baixando sel 0.3.0…',
      percent: 42
    })
  })

  it('offers Restart now once downloaded, and says Later installs it on quit', () => {
    const notice = noticeFor(status({ phase: 'ready', ...offer }))
    expect(notice?.message).toBe('sel 0.3.0 está pronta. Reinicie para usar, ou ela é instalada quando você sair.')
    expect(notice?.actions.map((action) => action.id)).toEqual(['restart', 'later'])
  })

  it('offers to try a failed download again', () => {
    const notice = noticeFor(status({ phase: 'error', error: 'O download não terminou. Tente de novo mais tarde.', ...offer }))
    expect(notice?.actions.map((action) => [action.id, action.label])).toEqual([
      ['download', 'Tentar de novo'],
      ['later', 'Depois']
    ])
  })

  it('goes away after Later', () => {
    expect(noticeFor(status({ phase: 'available', dismissed: true, ...offer }))).toBeNull()
  })
})

describe('Settings → Updates', () => {
  it('says when updates do not apply to this build, and offers nothing', () => {
    const dev = status({ supported: false })
    expect(statusLine(dev)).toBe('As atualizações só funcionam no app instalado.')
    expect(nextAction(dev)).toMatchObject({ id: 'check', busy: true })
  })

  it('offers what can be done next', () => {
    expect(nextAction(status())).toEqual({ id: 'check', label: 'Procurar agora', busy: false })
    expect(nextAction(status({ phase: 'checking' }))).toMatchObject({ busy: true })
    expect(nextAction(status({ phase: 'current' }))).toMatchObject({ id: 'check' })
    expect(nextAction(status({ phase: 'available', ...offer }))).toMatchObject({ id: 'download', busy: false })
    expect(nextAction(status({ phase: 'downloading', ...offer }))).toMatchObject({ busy: true })
    expect(nextAction(status({ phase: 'ready', ...offer }))).toMatchObject({ id: 'restart', label: 'Reiniciar agora' })
    expect(nextAction(status({ phase: 'error', error: 'x' }))).toMatchObject({ id: 'check' })
    expect(nextAction(status({ phase: 'error', error: 'x', ...offer }))).toMatchObject({ id: 'download', label: 'Tentar de novo' })
  })

  it('describes the state in a line', () => {
    expect(statusLine(status())).toBe('Ainda não verificado.')
    expect(statusLine(status({ phase: 'current' }))).toBe('Esta é a versão mais nova.')
    expect(statusLine(status({ phase: 'downloading', percent: 7, ...offer }))).toBe('Baixando sel 0.3.0… 7%')
    expect(statusLine(status({ phase: 'ready', ...offer }))).toBe('sel 0.3.0 está pronta. Ela é instalada quando você sair do sel.')
  })
})
