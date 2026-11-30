// Settings → Today: the tasks as a calendar other calendars subscribe to (shared/tasks/ics.ts).
// sel gives it at the address the remote connector is reached at, so that is what has to be on.
import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import type { RemoteStatus } from '@shared/mcp'
import { cleanTasksFeed, feedPath, TASKS_FEED_KEY, type TasksFeed } from '@shared/tasks/ics'
import { Segmented } from '@/ui/controls'
import { Snippet } from '@/external/Snippet'
import { useUi } from '@/store/ui'
import { Button } from '@/ui/Button'
import { notifyError, toast } from '@/ui/toast'

const ON_OFF: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: 'Ligado' },
  { value: 'off', label: 'Desligado' }
]

/** A secret for the address: 32 bytes, as text an address takes. */
function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

export function FeedSettings(): JSX.Element {
  const [feed, setFeed] = useState<TasksFeed>({ enabled: false, token: '' })
  const [remote, setRemote] = useState<RemoteStatus | null>(null)

  useEffect(() => {
    let alive = true
    window.api.app
      .getSetting<unknown>(TASKS_FEED_KEY)
      .then((value) => alive && setFeed(cleanTasksFeed(value)))
      .catch((error) => console.error('could not read the calendar setting', error))
    window.api.mcp
      .remoteStatus()
      .then((status) => alive && setRemote(status))
      .catch((error) => console.error('could not read the MCP status', error))
    return () => {
      alive = false
    }
  }, [])

  const save = (next: TasksFeed): void => {
    const before = feed
    setFeed(next)
    window.api.app.setSetting(TASKS_FEED_KEY, next).catch((error) => {
      setFeed(before)
      notifyError('Não foi possível salvar o ajuste.', error)
    })
  }

  // Reached from outside: the connector is on and has an address others can open.
  const base = remote?.enabled && remote.running && remote.publicUrl ? remote.publicUrl.replace(/\/+$/u, '') : null
  const address = feed.enabled && base ? `${base}${feedPath(feed.token)}` : null

  return (
    <section className="ap-group">
      <div className="ap-group-head">
        <h3 className="ap-group-title">Tarefas em outros calendários</h3>
      </div>
      <div className="ap-list">
        <div className="ap-row">
          <div className="ap-row-text">
            <span className="ap-row-label">Publicar minhas tarefas como calendário</span>
            <span className="ap-row-help">
              As tarefas abertas com data, para o Google Agenda e o iPhone assinarem. Só de ida: o que você muda lá não volta. O que é
              privado para o assistente fica de fora.
            </span>
          </div>
          <div className="ap-row-control">
            <Segmented
              label="Publicar minhas tarefas como calendário"
              value={feed.enabled ? 'on' : 'off'}
              options={ON_OFF}
              // The first time it is turned on it gets its address; turned off and on again, it keeps it.
              onChange={(value) => save({ enabled: value === 'on', token: feed.token || newToken() })}
            />
          </div>
        </div>
        {feed.enabled && address && (
          <div className="ap-row">
            <div className="ap-row-text">
              <span className="ap-row-label">Endereço</span>
              <span className="ap-row-help">Quem tiver o endereço lê suas tarefas: dê só aos seus calendários.</span>
              <Snippet text={address} label="Copiar o endereço" />
            </div>
            <div className="ap-row-control">
              <Button
                onClick={() => {
                  save({ enabled: true, token: newToken() })
                  toast('O calendário tem um endereço novo. O antigo não responde mais: assine de novo com o novo.')
                }}
              >
                Endereço novo
              </Button>
            </div>
          </div>
        )}
        {feed.enabled && !address && (
          <div className="ap-row">
            <div className="ap-row-text">
              <span className="ap-row-label">Ainda sem endereço</span>
              <span className="ap-row-help is-error">
                Um calendário lê de fora deste computador, no endereço pelo qual o Claude alcança o sel. Ligue “Claude no celular” em
                Ajustes → MCP.
              </span>
            </div>
            <div className="ap-row-control">
              <Button onClick={() => useUi.setState({ settingsSection: 'mcp' })}>Abrir MCP</Button>
            </div>
          </div>
        )}
      </div>
      {feed.enabled && address && (
        <p className="ap-note">
          Google Agenda, na web: Outras agendas → + → Do URL; ele lê o endereço de novo algumas vezes por dia, então uma mudança pode levar
          horas para aparecer. iPhone: Ajustes → Apps → Calendário → Contas de Calendário → Adicionar Conta → Outra → Adicionar Calendário
          Assinado; ele lê com a frequência que você escolher lá. Os dois só alcançam enquanto este computador está ligado com o sel aberto.
        </p>
      )}
    </section>
  )
}
