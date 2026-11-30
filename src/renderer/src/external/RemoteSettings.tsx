// Settings → MCP: the remote connector (src/main/remote). The page opens with the one thing
// most people want, "Claude no celular": one switch that starts the server and opens the
// tunnel by itself, the address to give Claude, and who is connected. Everything about how it is
// done (the address typed by hand, the port, Claude Code on other machines, the calls) is under
// Advanced.
import { useCallback, useEffect, useId, useState } from 'react'
import type { JSX } from 'react'
import type { RemoteConfig, RemoteStatus } from '@shared/mcp'
import { MCP_STAY_KEY } from '@shared/mcp'
import { Segmented } from '@/ui/controls'
import { Button } from '@/ui/Button'
import { phoneLine } from './phone'

export { phoneLine }
import { notifyError, toast } from '@/ui/toast'
import { callTime, remoteLine, scopeWords, TOOL_LABELS } from './labels'
import { Snippet } from './Snippet'

const ON_OFF: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: 'Ligado' },
  { value: 'off', label: 'Desligado' }
]

const REFRESH_MS = 3000

type Draft = Pick<RemoteConfig, 'publicUrl'> & { port: string }

const draftOf = (status: RemoteStatus): Draft => ({ publicUrl: status.publicUrl, port: String(status.port) })

export interface Remote {
  status: RemoteStatus | null
  set(status: RemoteStatus): void
  refresh(): void
}

/** The remote connector's status, read now and again while the page is open. */
export function useRemote(): Remote {
  const [status, setStatus] = useState<RemoteStatus | null>(null)
  const refresh = useCallback((): void => {
    window.api.mcp
      .remoteStatus()
      .then(setStatus)
      .catch((error) => console.error('could not read the remote status', error))
  }, [])
  useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [refresh])
  return { status, set: setStatus, refresh }
}

const TAILSCALE_DOWNLOAD = 'https://tailscale.com/download'

/** The essential: one switch, the address for Claude, and who is connected. */
export function PhoneSection({ remote }: { remote: Remote }): JSX.Element {
  const { status } = remote
  const [busy, setBusy] = useState(false)

  const turn = (on: boolean): void => {
    setBusy(true)
    // The server lives in sel: sel has to stay running, and start with the computer (main/stayRunning.ts).
    const stay = on ? window.api.app.setSetting(MCP_STAY_KEY, true) : Promise.resolve()
    stay
      .then(() => window.api.mcp.phone(on))
      .then((next) => {
        remote.set(next)
        if (on && next.tunnelStatus.state === 'on') toast('Ligado. Agora adicione o sel ao Claude, abaixo.', { kind: 'success' })
      })
      .catch((error) => notifyError('Não foi possível mudar.', error))
      .finally(() => setBusy(false))
  }

  const pair = (): void => {
    window.api.mcp
      .pairRemote()
      .then((next) => {
        remote.set(next)
        toast('Nos próximos 10 minutos, um app novo pode se conectar.', { kind: 'success' })
      })
      .catch((error) => notifyError('Não foi possível abrir.', error))
  }

  const revoke = (id: string): void => {
    window.api.mcp
      .revokeRemote(id)
      .then((next) => {
        remote.set(next)
        toast('Essa conexão foi encerrada.', { kind: 'success' })
      })
      .catch((error) => notifyError('Não foi possível encerrar.', error))
  }

  if (!status) return <section className="ap-group" />
  const line = phoneLine(status)
  const reachable = status.enabled && status.running && !!status.publicUrl && !line.error
  const open = (url: string): void =>
    void window.api.app.openExternal(url).catch((error) => notifyError('Não foi possível abrir a página.', error))

  return (
    <section className="ap-group">
      <div className="ap-group-head">
        <h3 className="ap-group-title">Claude no celular</h3>
      </div>
      <div className="ap-list">
        <div className="ap-row">
          <div className="ap-row-text">
            <span className="ap-row-label">Usar o sel pelo Claude, de qualquer lugar</span>
            <span className={line.error ? 'ap-row-help is-error' : 'ap-row-help'} role="status">
              {busy ? 'Um momento…' : line.text}
            </span>
          </div>
          <div className="ap-row-control">
            {line.action === 'install' ? <Button onClick={() => open(TAILSCALE_DOWNLOAD)}>Baixar o Tailscale</Button> : null}
            {line.action === 'approve' && status.tunnelStatus.approveUrl ? (
              <Button onClick={() => open(status.tunnelStatus.approveUrl as string)}>Permitir no Tailscale</Button>
            ) : null}
            {line.action ? (
              <Button disabled={busy} onClick={() => turn(true)}>
                Tentar de novo
              </Button>
            ) : null}
            <Segmented
              label="Usar o sel pelo Claude, de qualquer lugar"
              value={status.enabled ? 'on' : 'off'}
              options={ON_OFF}
              onChange={(value) => turn(value === 'on')}
            />
          </div>
        </div>
        {reachable ? (
          <>
            <div className="ap-row is-stacked">
              <div className="ap-row-text">
                <span className="ap-row-label">Adicionar o sel ao Claude</span>
                <span className="ap-row-help">
                  No Claude: Settings → Connectors → Add custom connector, com este endereço. O Claude mostra um código: digite-o no GitHub
                  para entrar.
                </span>
              </div>
              <div className="ap-row-control">
                <Snippet text={status.mcpUrl} label="Copiar o endereço" />
              </div>
            </div>
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Deixar um app novo entrar</span>
                <span className="ap-row-help">
                  {status.pairingUntil
                    ? `Aberto até ${new Date(status.pairingUntil).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}: adicione o sel ao Claude agora.`
                    : 'Fechado, então ninguém mais se conecta. Abra por 10 minutos antes de adicionar o sel ao Claude.'}
                </span>
              </div>
              <div className="ap-row-control">
                <Button onClick={pair}>{status.pairingUntil ? 'Aberto' : 'Permitir por 10 minutos'}</Button>
              </div>
            </div>
          </>
        ) : null}
        {status.grants.map((grant) => (
          <div className="ap-row" key={grant.id}>
            <div className="ap-row-text">
              <span className="ap-row-label">
                {grant.client} · {grant.redirectHost}
              </span>
              <span className="ap-row-help">
                {grant.login} · {scopeWords(grant.scopes)} ·{' '}
                {grant.lastUsedAt ? `usado por último ${callTime(grant.lastUsedAt)}` : 'ainda não usado'}
              </span>
            </div>
            <div className="ap-row-control">
              <Button onClick={() => revoke(grant.id)}>Encerrar</Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Under Advanced: the address typed by hand, the port, Claude Code elsewhere, and the latest calls. */
export function RemoteAdvanced({ remote }: { remote: Remote }): JSX.Element {
  const ids = useId()
  const { status } = remote
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (status) setDraft((current) => current ?? draftOf(status))
  }, [status])

  const save = (): void => {
    if (!status || !draft) return
    setBusy(true)
    const publicUrl = draft.publicUrl.trim()
    window.api.mcp
      .configureRemote({
        enabled: status.enabled,
        publicUrl,
        port: Number(draft.port) || status.port,
        githubClientId: status.githubClientId,
        githubLogin: status.githubLogin,
        // An address typed here is a tunnel of the user's own: sel stops keeping one.
        tunnel: publicUrl !== status.publicUrl ? 'manual' : status.tunnel
      })
      .then((next) => {
        remote.set(next)
        setDraft(draftOf(next))
        if (next.error) notifyError(next.error)
        else toast('Salvo.', { kind: 'success' })
      })
      .catch((error) => notifyError('Não foi possível salvar os ajustes.', error))
      .finally(() => setBusy(false))
  }

  const revokeAll = (): void => {
    window.api.mcp
      .revokeRemote()
      .then((next) => {
        remote.set(next)
        toast('Todas as conexões foram encerradas.', { kind: 'success' })
      })
      .catch((error) => notifyError('Não foi possível encerrar.', error))
  }

  if (!status || !draft) return <section className="ap-group" />
  const line = remoteLine(status)
  const field = (key: keyof Draft, label: string, help: string, props: JSX.IntrinsicElements['input'] = {}): JSX.Element => (
    <div className="ap-row">
      <div className="ap-row-text">
        <label className="ap-row-label" htmlFor={`${ids}-${key}`}>
          {label}
        </label>
        <span className="ap-row-help">{help}</span>
      </div>
      <div className="ap-row-control">
        <input
          id={`${ids}-${key}`}
          className="ap-field is-wide"
          value={draft[key]}
          spellCheck={false}
          autoComplete="off"
          disabled={busy}
          onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
          {...props}
        />
      </div>
    </div>
  )

  return (
    <>
      <section className="ap-group">
        <div className="ap-group-head">
          <h3 className="ap-group-title">Conector remoto</h3>
        </div>
        <div className="ap-list">
          <div className="ap-row">
            <div className="ap-row-text">
              <span className="ap-row-label">Estado</span>
              <span className={line.error ? 'ap-row-help is-error' : 'ap-row-help'}>{line.text}</span>
            </div>
          </div>
          {field(
            'publicUrl',
            'Endereço público',
            status.tunnel === 'tailscale'
              ? 'Mantido pelo sel, a partir do Tailscale. Digite outro só para usar um túnel seu (o Cloudflare Tunnel, por exemplo): aí o sel deixa de manter o dele.'
              : 'O endereço https que o seu túnel dá a este computador.',
            { placeholder: 'https://my-pc.tail1234.ts.net', maxLength: 300 }
          )}
          {field('port', 'Porta local', 'Onde o sel escuta, só neste computador.', { inputMode: 'numeric', maxLength: 5 })}
          {status.owner ? (
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Conectado como</span>
                <span className="ap-row-help">
                  Conta do GitHub {status.owner}: a única que entra. Para trocar, encerre todas as conexões.
                </span>
              </div>
              <div className="ap-row-control">
                <Button disabled={!status.grants.length} onClick={revokeAll}>
                  Encerrar todas as conexões
                </Button>
              </div>
            </div>
          ) : null}
          <div className="ap-row is-stacked">
            <div className="ap-row-text">
              <span className="ap-row-label">Claude Code em qualquer máquina</span>
              <span className="ap-row-help">Rode isto e depois /mcp no Claude Code para entrar.</span>
            </div>
            <div className="ap-row-control">
              <Snippet text={status.claudeCode} label="Copiar o comando" />
            </div>
          </div>
        </div>
        <div className="mcp-actions">
          <Button disabled={busy} onClick={save}>
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </section>

      {status.calls.length ? (
        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Chamadas recentes de fora</h3>
          </div>
          <div className="ap-list">
            {status.calls.map((call, index) => (
              <div className="ap-row mcp-call" key={`${call.at}-${index}`}>
                <div className="ap-row-text">
                  <span className="ap-row-label">{TOOL_LABELS[call.tool] ?? call.tool}</span>
                </div>
                <div className="ap-row-control">
                  <span className={call.ok ? 'mcp-call-time' : 'mcp-call-time is-error'}>
                    {call.ok ? '' : 'Falhou · '}
                    {callTime(call.at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </>
  )
}
