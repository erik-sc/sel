// Settings → MCP: other apps connected to the notes. A chunk of its own, loaded when the section opens.
import { useCallback, useEffect, useState } from 'react'
import type { JSX } from 'react'
import { MCP_ENABLED_KEY, MCP_STAY_KEY, type McpStatus } from '@shared/mcp'
import { Segmented } from '@/ui/controls'
import { Advanced } from '@/ui/Advanced'
import { Button } from '@/ui/Button'
import { notifyError, toast } from '@/ui/toast'
import { callTime, stateLine, TOOL_LABELS } from './labels'
import { PhoneSection, RemoteAdvanced, useRemote } from './RemoteSettings'
import { Snippet } from './Snippet'
import './mcp.css'

const ON_OFF: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: 'Ligado' },
  { value: 'off', label: 'Desligado' }
]

/** How often the section asks again while it is open: the list of calls moves while apps work. */
const REFRESH_MS = 2000

export function McpSection(): JSX.Element {
  const [status, setStatus] = useState<McpStatus | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback((): void => {
    window.api.mcp
      .status()
      .then(setStatus)
      .catch((error) => console.error('could not read the MCP status', error))
  }, [])

  useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  const setEnabled = (next: boolean): void => {
    setStatus((current) => (current ? { ...current, enabled: next } : current))
    window.api.app
      .setSetting(MCP_ENABLED_KEY, next)
      .then(() => window.setTimeout(refresh, 300))
      .catch((error) => {
        refresh()
        notifyError('Não foi possível salvar o ajuste.', error)
      })
  }

  const rotate = (): void => {
    setBusy(true)
    window.api.mcp
      .rotateToken()
      .then((next) => {
        setStatus(next)
        toast('Token novo criado. O antigo não funciona mais.', { kind: 'success' })
      })
      .catch((error) => notifyError('Não foi possível criar um token novo.', error))
      .finally(() => setBusy(false))
  }

  const remote = useRemote()
  const enabled = status?.enabled ?? false
  const line = stateLine(status)

  return (
    <div className="settings2-scroll">
      <PhoneSection remote={remote} />

      {/* Everything about how it is done: most people never open this. */}
      <Advanced>
        <RemoteAdvanced remote={remote} />

        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Apps neste computador</h3>
          </div>
          <div className="ap-list">
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Conectar outros apps (MCP)</span>
                <span className="ap-row-help">
                  Deixa o Claude Desktop, o Claude Code e outros apps MCP deste computador lerem e mudarem suas notas, bancos de dados e
                  tarefas. O que eles apagam vai para a lixeira, nunca para sempre. O sel precisa estar aberto.
                </span>
              </div>
              <div className="ap-row-control">
                <Segmented
                  label="Conectar outros apps"
                  value={enabled ? 'on' : 'off'}
                  options={ON_OFF}
                  onChange={(value) => setEnabled(value === 'on')}
                />
              </div>
            </div>
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Continuar rodando na área de notificação</span>
                <span className="ap-row-help">
                  O sel continua rodando quando as janelas fecham e abre junto com o computador, para que o Claude no celular o alcance.
                </span>
              </div>
              <div className="ap-row-control">
                <Segmented
                  label="Continuar rodando na área de notificação"
                  value={remote.status?.staysRunning ? 'on' : 'off'}
                  options={ON_OFF}
                  onChange={(value) =>
                    void window.api.app
                      .setSetting(MCP_STAY_KEY, value === 'on')
                      .then(() => remote.refresh())
                      .catch((error: unknown) => notifyError('Não foi possível mudar.', error))
                  }
                />
              </div>
            </div>
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Token</span>
                <span className={line.error ? 'ap-row-help is-error' : 'ap-row-help'}>{line.text}</span>
              </div>
              <div className="ap-row-control">
                <Button disabled={busy || !status} onClick={rotate}>
                  {busy ? 'Criando…' : 'Gerar token novo'}
                </Button>
              </div>
            </div>
          </div>
          <p className="ap-note">
            Os apps configurados como abaixo leem o token da pasta do sel sozinhos, então continuam funcionando depois de um novo. Um token
            novo barra todas as cópias do antigo.
            {status && !status.persistent
              ? ' Este computador não consegue guardar o token lacrado, então o sel faz um novo a cada vez que abre.'
              : ''}
          </p>
        </section>

        {status ? (
          <section className="ap-group">
            <div className="ap-group-head">
              <h3 className="ap-group-title">Configurar</h3>
            </div>
            <div className="ap-list">
              <div className="ap-row is-stacked">
                <div className="ap-row-text">
                  <span className="ap-row-label">Claude Code</span>
                  <span className="ap-row-help">Rode isto uma vez num terminal.</span>
                </div>
                <div className="ap-row-control">
                  <Snippet text={status.claudeCode} label="Copiar o comando" />
                </div>
              </div>
              <div className="ap-row is-stacked">
                <div className="ap-row-text">
                  <span className="ap-row-label">Claude Desktop</span>
                  <span className="ap-row-help">
                    Ponha isto no claude_desktop_config.json (Claude Desktop → Settings → Developer → Edit Config) e reinicie o Claude
                    Desktop.
                  </span>
                </div>
                <div className="ap-row-control">
                  <Snippet text={status.claudeDesktop} label="Copiar a configuração" block />
                </div>
              </div>
            </div>
            <p className="ap-note">
              Os dois abrem o programa do próprio sel como Node, com os caminhos desta instalação: nada mais é instalado e nada vai para a
              rede.
            </p>
          </section>
        ) : null}

        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Chamadas recentes</h3>
          </div>
          <div className="ap-list">
            {status?.calls.length ? (
              status.calls.map((call, index) => (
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
              ))
            ) : (
              <div className="ap-row">
                <div className="ap-row-text">
                  <span className="ap-row-help">Nenhum app pediu nada desde que o sel abriu.</span>
                </div>
              </div>
            )}
          </div>
          <p className="ap-note">Só qual ferramenta e quando. O que os apps pedem e recebem não fica guardado.</p>
        </section>
      </Advanced>
    </div>
  )
}
