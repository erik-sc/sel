// Ajustes → Calendário (1.0.0): the Google account (connect, disconnect, which calendars show), the
// calendar of tasks for other apps, and under Avançado the OAuth client Érik creates in Google Cloud
// and the calendars read from an iCal address. Part of the settings window's chunk.
import { useCallback, useEffect, useState } from 'react'
import type { JSX } from 'react'
import {
  BRIEFING_LIMITS,
  CALENDAR_COLORS,
  CALENDAR_ERROR_TEXT,
  type BriefingCalendar,
  type CalendarColor,
  type CalendarTestResult,
  type OpenOnLaunch
} from '@shared/briefing'
import {
  CALENDAR_HIDDEN_KEY,
  GOOGLE_CLIENT_ID_KEY,
  GOOGLE_CLIENT_SECRET_KEY,
  GOOGLE_LIMITS,
  SEL_CALENDAR_ID,
  hiddenCalendars,
  type GoogleStatus
} from '@shared/google'
import { ConfirmButton, Segmented } from '@/ui/controls'
import { openSyncSettings, useSync } from '@/sync/store'
import { Button } from '@/ui/Button'
import { notifyError, toast } from '@/ui/toast'
import { updatedLabel } from './format'
import './settings.css'
import { FeedSettings } from '@/tasks/FeedSettings'
import { Advanced } from '@/ui/Advanced'

const ON_OFF: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: 'Sim' },
  { value: 'off', label: 'Não' }
]
const LAUNCH: { value: OpenOnLaunch; label: string }[] = [
  { value: 'first-launch-of-day', label: 'Uma vez por dia' },
  { value: 'always', label: 'Sempre' },
  { value: 'never', label: 'Nunca' }
]

function failed(error: unknown): void {
  notifyError('Não foi possível salvar o ajuste.', error)
}

/** What a failed call says, without Electron's wrapping. */
function reason(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : fallback
}

function ColorDots({
  value,
  label,
  onChange
}: {
  value: CalendarColor
  label: string
  onChange: (color: CalendarColor) => void
}): JSX.Element {
  return (
    <div className="ts-colors" role="radiogroup" aria-label={label}>
      {CALENDAR_COLORS.map((color) => (
        <button
          type="button"
          key={color}
          role="radio"
          aria-checked={color === value}
          aria-label={color}
          title={color}
          className={color === value ? 'ts-color is-selected' : 'ts-color'}
          style={{ color: `var(--c-${color}-ink)` }}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  )
}

function Row({
  label,
  help,
  error,
  children
}: {
  label: string
  help?: string
  error?: boolean
  children?: JSX.Element | JSX.Element[] | false | null
}): JSX.Element {
  return (
    <div className="ap-row">
      <div className="ap-row-text">
        <span className="ap-row-label">{label}</span>
        {help && <span className={error ? 'ap-row-help is-error' : 'ap-row-help'}>{help}</span>}
      </div>
      {children && <div className="ap-row-control">{children}</div>}
    </div>
  )
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

// ---- the Google account -----------------------------------------------------------

function useGoogle(): { status: GoogleStatus | null; hidden: Set<string>; reload: () => void } {
  const [status, setStatus] = useState<GoogleStatus | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const reload = useCallback((): void => {
    window.api.google.status().then(setStatus, (error: unknown) => console.error('google status failed to load', error))
    window.api.app.getSetting<unknown>(CALENDAR_HIDDEN_KEY).then(
      (value) => setHidden(hiddenCalendars(value)),
      () => undefined
    )
  }, [])
  useEffect(() => {
    reload()
    return window.api.google.onChanged(reload)
  }, [reload])
  return { status, hidden, reload }
}

function GoogleAccount(): JSX.Element {
  const { status, hidden, reload } = useGoogle()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const connect = (): void => {
    setBusy(true)
    setProblem('')
    window.api.google
      .connect()
      .then(
        (next) => {
          toast(next.email ? `Conectado como ${next.email}` : 'Google conectado')
          reload()
        },
        (error: unknown) => setProblem(reason(error, 'Não foi possível conectar com o Google.'))
      )
      .finally(() => setBusy(false))
  }

  const disconnect = (): void => {
    window.api.google.disconnect().then(reload, (error: unknown) => notifyError('Não foi possível desconectar.', error))
  }

  const setShown = (id: string, shown: boolean): void => {
    const next = new Set(hidden)
    if (shown) next.delete(id)
    else next.add(id)
    window.api.app.setSetting(CALENDAR_HIDDEN_KEY, [...next]).then(reload, failed)
  }

  const state = status?.state
  return (
    <section className="ap-group">
      <div className="ap-group-head">
        <h3 className="ap-group-title">Conta Google</h3>
      </div>
      <div className="ap-list">
        {state === 'connected' ? (
          <Row
            label={status?.email ? `Conectado como ${status.email}` : 'Conectado'}
            help="O sel só lê os calendários: nada é escrito no Google."
          >
            <ConfirmButton label="Desconectar" confirmLabel="Desconectar?" onConfirm={disconnect} />
          </Row>
        ) : (
          <Row
            label={state === 'expired' ? 'O acesso ao Google expirou' : 'Calendários do Google'}
            help={
              problem ||
              (state === 'unconfigured'
                ? 'Primeiro informe o ID do cliente OAuth em Avançado, logo abaixo.'
                : status && !status.canStore
                  ? 'Este computador não tem onde guardar o acesso ao Google com segurança.'
                  : state === 'expired'
                    ? `${status?.email ? `${status.email}: ` : ''}conecte de novo para voltar a ver os eventos.`
                    : 'Abre o login do Google no navegador. O sel passa a ler todos os calendários da conta, sem poder mudar nada.')
            }
            error={!!problem}
          >
            <Button variant="primary" disabled={busy || !status || state === 'unconfigured' || !status.canStore} onClick={connect}>
              {busy ? 'Esperando o navegador…' : state === 'expired' ? 'Conectar de novo' : 'Conectar com o Google'}
            </Button>
          </Row>
        )}
      </div>
      <div className="ap-list ts-checks" role="group" aria-label="Calendários mostrados">
        {(state === 'connected' ? (status?.calendars ?? []) : []).map((calendar) => (
          <label className="ap-row ts-check" key={calendar.id}>
            <input type="checkbox" checked={calendar.shown} onChange={() => setShown(calendar.id, !calendar.shown)} />
            <span className="ap-row-text">
              <span className="ap-row-label">
                <span className="ts-dot" style={{ background: calendar.color }} aria-hidden="true" />
                {calendar.name}
              </span>
            </span>
          </label>
        ))}
        <label className="ap-row ts-check">
          <input
            type="checkbox"
            checked={!hidden.has(SEL_CALENDAR_ID)}
            onChange={() => setShown(SEL_CALENDAR_ID, hidden.has(SEL_CALENDAR_ID))}
          />
          <span className="ap-row-text">
            <span className="ap-row-label">
              <span className="ts-dot" style={{ background: 'var(--accent)' }} aria-hidden="true" />
              Tarefas do Sel
            </span>
            <span className="ap-row-help">As linhas com data de todo banco que tem caixa de seleção e data.</span>
          </span>
        </label>
      </div>
      {status?.offline && <p className="ap-note">Sem conexão com o Google: a lista é a que foi lida antes.</p>}
    </section>
  )
}

/** The OAuth client of Google Cloud (type "Desktop app"): local to this computer, never synced. */
function OAuthClient(): JSX.Element {
  const [id, setId] = useState('')
  const [secret, setSecret] = useState('')
  const [saved, setSaved] = useState({ id: '', secret: '' })
  useEffect(() => {
    Promise.all([
      window.api.app.getSetting<string>(GOOGLE_CLIENT_ID_KEY),
      window.api.app.getSetting<string>(GOOGLE_CLIENT_SECRET_KEY)
    ]).then(
      ([storedId, storedSecret]) => {
        setId(storedId ?? '')
        setSecret(storedSecret ?? '')
        setSaved({ id: storedId ?? '', secret: storedSecret ?? '' })
      },
      (error: unknown) => console.error('the OAuth client failed to load', error)
    )
  }, [])
  const save = (key: string, value: string, field: 'id' | 'secret'): void => {
    const clean = value.trim()
    if (clean === saved[field]) return
    window.api.app.setSetting(key, clean || null).then(
      () => setSaved((current) => ({ ...current, [field]: clean })),
      (error: unknown) => notifyError(field === 'id' ? 'Esse ID do cliente não é válido.' : 'Esse segredo não é válido.', error)
    )
  }
  const enter = (event: { key: string; currentTarget: HTMLInputElement }): void => {
    if (event.key === 'Enter') event.currentTarget.blur()
  }
  return (
    <section className="ap-group">
      <div className="ap-group-head">
        <h3 className="ap-group-title">Cliente OAuth do Google</h3>
      </div>
      <div className="ap-list">
        <Row label="ID do cliente" help="Do cliente OAuth do tipo “App para computador” criado no Google Cloud Console.">
          <input
            className="ap-field ts-wide"
            aria-label="ID do cliente"
            placeholder="…apps.googleusercontent.com"
            value={id}
            maxLength={GOOGLE_LIMITS.clientId}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setId(event.target.value)}
            onBlur={() => save(GOOGLE_CLIENT_ID_KEY, id, 'id')}
            onKeyDown={enter}
          />
        </Row>
        <Row label="Segredo do cliente" help="O Google dá um junto com o ID; fica só neste computador.">
          <input
            className="ap-field ts-wide"
            type="password"
            aria-label="Segredo do cliente"
            placeholder="GOCSPX-…"
            value={secret}
            maxLength={GOOGLE_LIMITS.secret}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setSecret(event.target.value)}
            onBlur={() => save(GOOGLE_CLIENT_SECRET_KEY, secret, 'secret')}
            onKeyDown={enter}
          />
        </Row>
      </div>
      <p className="ap-note">
        Ficam só neste computador: não vão para a sincronização. Trocar o ID desconecta a conta. O passo a passo está em “Conectar o Google
        Calendar”, no plano da versão 1.0.0.
      </p>
    </section>
  )
}

function IcalCalendars(): JSX.Element {
  const [calendars, setCalendars] = useState<BriefingCalendar[]>([])
  const [tests, setTests] = useState<Record<string, CalendarTestResult | 'running'>>({})
  const [label, setLabel] = useState('')
  const [address, setAddress] = useState('')
  const [color, setColor] = useState<CalendarColor>('blue')
  const [adding, setAdding] = useState(false)
  const [problem, setProblem] = useState('')
  const sync = useSync((state) => state.status)

  const reload = useCallback((): void => {
    window.api.briefing.calendars.list().then(setCalendars, (error: unknown) => console.error('calendars failed to load', error))
  }, [])

  useEffect(() => {
    reload()
    return window.api.briefing.onChanged(reload)
  }, [reload])

  const add = (): void => {
    const url = address.trim()
    if (!url || adding) return
    setAdding(true)
    setProblem('')
    window.api.briefing.calendars
      .add({ label: label.trim(), url, color })
      .then(
        () => {
          // The address is gone from this window as soon as it was handed over.
          setAddress('')
          setLabel('')
          setColor(CALENDAR_COLORS[(CALENDAR_COLORS.indexOf(color) + 1) % CALENDAR_COLORS.length])
          reload()
        },
        (error: unknown) =>
          setProblem(
            error instanceof Error && error.message
              ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
              : 'Não foi possível adicionar o calendário.'
          )
      )
      .finally(() => setAdding(false))
  }

  const update = (id: string, patch: { label?: string; color?: CalendarColor; enabled?: boolean }): void => {
    setCalendars((current) => current.map((calendar) => (calendar.id === id ? { ...calendar, ...patch } : calendar)))
    window.api.briefing.calendars.update(id, patch).then(reload, (error: unknown) => {
      reload()
      failed(error)
    })
  }

  const remove = (id: string): void => {
    window.api.briefing.calendars.remove(id).then(reload, (error: unknown) => notifyError('Não foi possível remover o calendário.', error))
  }

  const test = (id: string): void => {
    setTests((current) => ({ ...current, [id]: 'running' }))
    window.api.briefing.calendars.test(id).then(
      (result) => {
        setTests((current) => ({ ...current, [id]: result }))
        reload()
      },
      () => setTests((current) => ({ ...current, [id]: { ok: false, error: 'failed' } }))
    )
  }

  const status = (calendar: BriefingCalendar): { text: string; error: boolean } => {
    const tested = tests[calendar.id]
    if (tested === 'running') return { text: 'Lendo o calendário…', error: false }
    if (tested && tested.ok)
      return { text: `Funciona: ${count(tested.today, 'evento', 'eventos')} hoje, ${tested.week} nos próximos sete dias.`, error: false }
    if (tested && !tested.ok) return { text: CALENDAR_ERROR_TEXT[tested.error], error: true }
    if (!calendar.enabled) return { text: `${calendar.host} · desligado`, error: false }
    if (!calendar.ok) return { text: `${calendar.host} · ${CALENDAR_ERROR_TEXT[calendar.error ?? 'failed']}`, error: true }
    return {
      text: calendar.updatedAt ? `${calendar.host} · ${updatedLabel(calendar.updatedAt, Date.now()).replace(/^A/, 'a')}` : calendar.host,
      error: false
    }
  }

  return (
    <section className="ap-group">
      <div className="ap-group-head">
        <h3 className="ap-group-title">Calendários por endereço (iCal)</h3>
      </div>
      {calendars.length > 0 && (
        <div className="ap-list ts-calendars">
          {calendars.map((calendar) => {
            const state = status(calendar)
            return (
              <div className="ap-row is-stacked" key={calendar.id}>
                <div className="ap-row-text">
                  <span className="ap-row-label ts-calendar-name">
                    <span className="ts-dot" style={{ background: `var(--c-${calendar.color})` }} aria-hidden="true" />
                    <input
                      className="ts-inline-input"
                      aria-label="Nome do calendário"
                      defaultValue={calendar.label}
                      key={calendar.label}
                      maxLength={BRIEFING_LIMITS.label}
                      onBlur={(event) => {
                        const next = event.target.value.trim()
                        if (next && next !== calendar.label) update(calendar.id, { label: next })
                        else event.target.value = calendar.label
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur()
                      }}
                    />
                  </span>
                  <span className={state.error ? 'ap-row-help is-error' : 'ap-row-help'} role="status">
                    {state.text}
                  </span>
                </div>
                <div className="ap-row-control ts-calendar-controls">
                  <ColorDots
                    label={`Cor de ${calendar.label}`}
                    value={calendar.color}
                    onChange={(next) => update(calendar.id, { color: next })}
                  />
                  <span className="ts-spacer" />
                  <Segmented
                    label={`Mostrar ${calendar.label}`}
                    value={calendar.enabled ? 'on' : 'off'}
                    options={ON_OFF}
                    onChange={(value) => update(calendar.id, { enabled: value === 'on' })}
                  />
                  <Button disabled={tests[calendar.id] === 'running'} onClick={() => test(calendar.id)}>
                    Testar
                  </Button>
                  <ConfirmButton label="Remover" confirmLabel="Remover?" onConfirm={() => remove(calendar.id)} />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {calendars.length < BRIEFING_LIMITS.calendars && (
        <form
          className="ap-list ts-add"
          onSubmit={(event) => {
            event.preventDefault()
            add()
          }}
        >
          <div className="ap-row is-stacked">
            <div className="ap-row-text">
              <span className="ap-row-label">{calendars.length ? 'Adicionar outro calendário' : 'Adicionar um calendário'}</span>
              <span className={problem ? 'ap-row-help is-error' : 'ap-row-help'} role={problem ? 'alert' : undefined}>
                {problem ||
                  'Cole o endereço secreto em formato iCal de um calendário (Outlook, iCloud, Fastmail ou qualquer um que publique um endereço .ics). Para o Google, prefira “Conectar com o Google”.'}
              </span>
            </div>
            <div className="ap-row-control ts-add-fields">
              <input
                className="ap-field ts-add-name"
                aria-label="Nome"
                placeholder="Nome"
                value={label}
                maxLength={BRIEFING_LIMITS.label}
                onChange={(event) => setLabel(event.target.value)}
              />
              <input
                className="ap-field ts-add-address"
                aria-label="Endereço secreto em formato iCal"
                placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
                value={address}
                maxLength={BRIEFING_LIMITS.url}
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => {
                  setAddress(event.target.value)
                  setProblem('')
                }}
              />
              <ColorDots label="Cor" value={color} onChange={setColor} />
              <span className="ts-spacer" />
              <Button variant="primary" type="submit" disabled={!address.trim() || adding}>
                {adding ? 'Adicionando…' : 'Adicionar'}
              </Button>
            </div>
          </div>
        </form>
      )}

      <details className="ts-help">
        <summary>Onde encontro isso?</summary>
        <p>
          No Outlook é “Publicar um calendário” (o link ICS); no iCloud, “Calendário público”. Quem tiver o endereço pode ler o calendário,
          então o sel o guarda criptografado neste computador e nunca o mostra de novo. A sincronização só o leva aos seus outros aparelhos
          dentro de um repositório criptografado com a sua frase-senha. Para cortar o acesso, troque o endereço secreto nos ajustes do
          calendário.
        </p>
      </details>
      {sync.configured &&
        (sync.encrypted ? (
          <p className="ap-note">Estes calendários vão para os seus outros aparelhos, criptografados com a frase-senha da sincronização.</p>
        ) : (
          <p className="ap-note">
            Ligue a criptografia da sincronização para levar estes calendários aos outros aparelhos.{' '}
            <Button variant="ghost" onClick={openSyncSettings}>
              Ajustes de sincronização
            </Button>
          </p>
        ))}
    </section>
  )
}

// ---- the section --------------------------------------------------------------

export function CalendarSection(): JSX.Element {
  const [openOnLaunch, setOpenOnLaunch] = useState<OpenOnLaunch>('first-launch-of-day')
  useEffect(() => {
    window.api.app.getSetting<OpenOnLaunch>('briefing.openOnLaunch').then(
      (stored) => stored && setOpenOnLaunch(stored),
      () => undefined
    )
  }, [])
  const setLaunch = (value: OpenOnLaunch): void => {
    const previous = openOnLaunch
    setOpenOnLaunch(value)
    window.api.app.setSetting('briefing.openOnLaunch', value).catch((error: unknown) => {
      setOpenOnLaunch(previous)
      failed(error)
    })
  }
  return (
    <div className="settings2-scroll">
      <GoogleAccount />
      <FeedSettings />
      <Advanced label="Avançado">
        <OAuthClient />
        <IcalCalendars />
        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Hoje</h3>
          </div>
          <div className="ap-list">
            <Row label="Abrir Hoje ao iniciar" help="“Uma vez por dia” mostra Hoje na primeira vez que você abre o sel no dia.">
              <Segmented label="Abrir Hoje ao iniciar" value={openOnLaunch} options={LAUNCH} onChange={setLaunch} />
            </Row>
          </div>
        </section>
      </Advanced>
    </div>
  )
}
