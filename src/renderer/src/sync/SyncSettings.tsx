// Settings → Sync. A chunk of its own, fetched when the section is first shown.
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, JSX } from 'react'
import { SYNC_LIMITS, type SyncError, type SyncMode, type SyncSetup, type SyncStatus } from '@shared/sync'
import { Segmented } from '@/ui/controls'
import { Button } from '@/ui/Button'
import { notifyError, toast } from '@/ui/toast'
import { SyncAlert, SyncBusy, SyncDone, SyncOff, SyncPending } from './icons'
import {
  UPDATE_ALL_FIRST,
  conflictCount,
  conflictWhere,
  describeActivity,
  lastSynced,
  passphraseProblem,
  plural,
  summarize,
  urlProblem,
  when
} from './labels'
import { acceptStatus, useSync } from './store'
import './sync.css'
import { Advanced } from '@/ui/Advanced'

const ON_OFF: { value: 'on' | 'off'; label: string }[] = [
  { value: 'off', label: 'Desligado' },
  { value: 'on', label: 'Ligado' }
]

const LOST_PASSPHRASE =
  'Se você perder a frase secreta, ninguém consegue ler a cópia do repositório, nem você. As notas nos seus dispositivos não são afetadas.'
const OPAQUE = 'Nomes e conteúdos dos arquivos ficam ocultos no repositório, então o histórico dele não mostra diferenças legíveis.'

/** Re-renders every half minute, so that "5 minutes ago" stays true. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function SyncSection(): JSX.Element {
  const status = useSync((state) => state.status)
  const loaded = useSync((state) => state.loaded)

  // The section may be the first thing to ask about sync on a device that never used it.
  useEffect(() => {
    let alive = true
    window.api.sync
      .status()
      .then((next) => {
        if (alive) acceptStatus(next, true)
      })
      .catch((error: unknown) => console.error('could not load the state of sync', error))
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="settings2-scroll sync">
      <p className="ap-note sync-warning">{UPDATE_ALL_FIRST}</p>
      {!loaded ? <div aria-busy="true" /> : status.configured ? <Connected status={status} /> : <Setup status={status} />}
    </div>
  )
}

// ----------------------------------------------------------------- not set up

function Setup({ status }: { status: SyncStatus }): JSX.Element {
  const [url, setUrl] = useState('')
  const [device, setDevice] = useState(status.deviceName)
  const [deviceEdited, setDeviceEdited] = useState(false)
  const [encrypt, setEncrypt] = useState(false)
  const [passphrase, setPassphrase] = useState('')
  const [repeat, setRepeat] = useState('')
  const [mode, setMode] = useState<SyncMode>('merge')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<SyncError | null>(null)
  const [touched, setTouched] = useState(false)
  const ids = { url: useId(), device: useId(), pass: useId(), repeat: useId(), help: useId() }

  // A question or a problem appears below the form: bring it into view.
  const answer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (problem) answer.current?.scrollIntoView({ block: 'nearest' })
  }, [problem])

  // The name of this computer arrives with the first answer from the main process.
  useEffect(() => {
    if (!deviceEdited) setDevice(status.deviceName)
  }, [status.deviceName, deviceEdited])

  // The repository is already encrypted: its passphrase is asked for once, with nothing to choose.
  // It stays part of the request through the questions that may follow.
  const [existing, setExisting] = useState(false)
  const locked = existing || problem?.code === 'passphrase-required' || problem?.code === 'wrong-passphrase'
  const choosing = problem?.code === 'needs-choice'
  const foreign = problem?.code === 'not-sel-repo'
  const badUrl = urlProblem(url, status.localRemotes === true)
  const badPass = encrypt || locked ? passphraseProblem(passphrase, locked ? null : repeat) : null
  const needsPass = (encrypt || locked) && (passphrase === '' || (!locked && repeat !== passphrase))
  const ready = url.trim() !== '' && !badUrl && !badPass && !needsPass && !busy

  const run = (extra: Partial<SyncSetup> = {}): void => {
    if (!ready) {
      setTouched(true)
      return
    }
    const input: SyncSetup = { remoteUrl: url.trim(), ...extra }
    if (device.trim()) input.deviceName = device.trim()
    if (encrypt || locked) input.passphrase = passphrase
    if (choosing) input.mode = mode
    setBusy(true)
    window.api.sync
      .setup(input)
      .then((next) => {
        if (next.configured) {
          setProblem(null)
          acceptStatus(next, true)
          if (!next.lastError) toast('Este dispositivo agora sincroniza com o repositório.', { kind: 'success' })
          return
        }
        if (next.lastError?.code === 'passphrase-required' || next.lastError?.code === 'wrong-passphrase') setExisting(true)
        setProblem(next.lastError ?? { code: 'failed', message: 'Não foi possível configurar a sincronização.' })
      })
      .catch((error: unknown) => {
        console.error('sync setup failed', error)
        setProblem({
          code: 'failed',
          message: error instanceof Error && error.message ? error.message : 'Não foi possível configurar a sincronização.'
        })
      })
      .finally(() => setBusy(false))
  }

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    run()
  }

  const chooseGit = (): void => {
    window.api.sync.pickGit().then(
      (next) => {
        if (!next) return
        if (next.lastError) setProblem(next.lastError)
        else {
          setProblem(null)
          toast('O git foi encontrado. Já dá para sincronizar.', { kind: 'success' })
        }
      },
      (error: unknown) => notifyError('Não foi possível escolher o programa.', error)
    )
  }

  // Changing the address starts over: what was asked about the previous one no longer applies.
  const editUrl = (value: string): void => {
    setUrl(value)
    setProblem(null)
    setExisting(false)
  }

  return (
    <form onSubmit={submit} noValidate>
      <section className="ap-group">
        <div className="ap-group-head">
          <h3 className="ap-group-title">Sincronizar entre seus dispositivos</h3>
        </div>
        <p className="sync-lede">
          O sel mantém suas notas iguais em todos os seus dispositivos salvando-as num repositório git privado que é seu. Cada dispositivo
          lê e escreve lá em segundo plano, e mudanças feitas em dois dispositivos são mescladas.
        </p>
        <ul className="sync-needs">
          <li>Um repositório privado seu, por exemplo no GitHub. Comece com um vazio.</li>
          <li>O git neste computador, conectado a essa conta. O sel usa o git como está e não guarda senha nem token.</li>
        </ul>
      </section>

      <section className="ap-group">
        <div className="ap-group-head">
          <h3 className="ap-group-title">Repositório</h3>
        </div>
        <div className="ap-list">
          <div className="ap-row is-stacked">
            <div className="ap-row-text">
              <label className="ap-row-label" htmlFor={ids.url}>
                Endereço do repositório
              </label>
              <span className={badUrl ? 'ap-row-help is-error' : 'ap-row-help'} id={ids.help} role={badUrl ? 'alert' : undefined}>
                {badUrl ??
                  (touched && !url.trim()
                    ? 'Digite o endereço do seu repositório.'
                    : 'O endereço HTTPS ou SSH, como a página do repositório mostra em "Code".')}
              </span>
            </div>
            <div className="ap-row-control">
              <input
                id={ids.url}
                className={badUrl ? 'ap-field is-wide is-invalid' : 'ap-field is-wide'}
                value={url}
                maxLength={SYNC_LIMITS.url}
                spellCheck={false}
                autoComplete="off"
                placeholder="https://github.com/voce/notas.git"
                aria-invalid={badUrl !== null}
                aria-describedby={ids.help}
                disabled={busy}
                onChange={(event) => editUrl(event.target.value)}
              />
            </div>
            <details className="sync-how">
              <summary>Como criar um?</summary>
              <ol>
                <li>No github.com, escolha New repository.</li>
                <li>Dê um nome, escolha Private e deixe o resto desmarcado, para que ele comece vazio.</li>
                <li>Crie, copie o endereço HTTPS mostrado na página seguinte e cole aqui.</li>
                <li>
                  Se o git nunca foi usado com o GitHub neste computador, entre uma vez: instale o Git for Windows (ele traz o Git
                  Credential Manager) ou rode <code className="sync-code">gh auth login</code>.
                </li>
              </ol>
            </details>
          </div>
          <div className="ap-row">
            <div className="ap-row-text">
              <label className="ap-row-label" htmlFor={ids.device}>
                Nome deste dispositivo
              </label>
              <span className="ap-row-help">Aparece na atividade dos seus outros dispositivos.</span>
            </div>
            <div className="ap-row-control">
              <input
                id={ids.device}
                className="ap-field sync-text"
                value={device}
                maxLength={SYNC_LIMITS.deviceName}
                spellCheck={false}
                disabled={busy}
                onChange={(event) => {
                  setDeviceEdited(true)
                  setDevice(event.target.value)
                }}
              />
            </div>
          </div>
          {!locked && (
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Criptografar com uma frase secreta</span>
                <span className="ap-row-help">
                  Opcional. Assim o repositório não guarda nada que alguém consiga ler sem a frase secreta, e seus calendários conectados
                  também sincronizam.
                </span>
              </div>
              <div className="ap-row-control">
                <Segmented
                  label="Criptografar com uma frase secreta"
                  value={encrypt ? 'on' : 'off'}
                  options={ON_OFF}
                  onChange={(value) => setEncrypt(value === 'on')}
                />
              </div>
            </div>
          )}
          {(encrypt || locked) && (
            <div className="ap-row">
              <div className="ap-row-text">
                <label className="ap-row-label" htmlFor={ids.pass}>
                  {locked ? 'Frase secreta deste repositório' : 'Frase secreta'}
                </label>
                <span
                  className={badPass || problem?.code === 'wrong-passphrase' ? 'ap-row-help is-error' : 'ap-row-help'}
                  role={badPass ? 'alert' : undefined}
                >
                  {badPass ??
                    (locked
                      ? problem?.code === 'wrong-passphrase'
                        ? problem.message
                        : 'Este repositório é criptografado. Digite a frase secreta dele.'
                      : `Pelo menos ${SYNC_LIMITS.passphraseMin} caracteres. Você vai digitá-la uma vez em cada dispositivo.`)}
                </span>
              </div>
              <div className="ap-row-control sync-passphrase">
                <input
                  id={ids.pass}
                  type="password"
                  className="ap-field sync-text"
                  value={passphrase}
                  maxLength={SYNC_LIMITS.passphraseMax}
                  autoComplete="new-password"
                  aria-label={locked ? 'Frase secreta deste repositório' : 'Frase secreta'}
                  disabled={busy}
                  onChange={(event) => setPassphrase(event.target.value)}
                />
                {!locked && (
                  <input
                    id={ids.repeat}
                    type="password"
                    className="ap-field sync-text"
                    value={repeat}
                    maxLength={SYNC_LIMITS.passphraseMax}
                    autoComplete="new-password"
                    placeholder="De novo"
                    aria-label="Frase secreta, de novo"
                    disabled={busy}
                    onChange={(event) => setRepeat(event.target.value)}
                  />
                )}
              </div>
            </div>
          )}
        </div>
        {encrypt && !locked && (
          <p className="ap-note sync-warning">
            {LOST_PASSPHRASE} {OPAQUE}
          </p>
        )}

        {choosing && (
          <fieldset className="sync-choice">
            <legend>Este dispositivo já tem notas, e o repositório também. O que fazer com as notas deste dispositivo?</legend>
            <label className="sync-option">
              <input type="radio" name="sync-mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
              <span>
                <span className="sync-option-title">Juntar as notas deste dispositivo às do repositório</span>
                <span className="sync-option-help">Todas as notas dos dois ficam em todos os seus dispositivos.</span>
              </span>
            </label>
            <label className="sync-option">
              <input type="radio" name="sync-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
              <span>
                <span className="sync-option-title">Trocar as notas deste dispositivo pelas do repositório</span>
                <span className="sync-option-help">As notas que o repositório não tem vão para a lixeira. Nada é apagado.</span>
              </span>
            </label>
          </fieldset>
        )}

        {problem && !choosing && problem.code !== 'passphrase-required' && problem.code !== 'wrong-passphrase' && (
          <div className="sync-problem" role="alert">
            <p>{problem.message}</p>
            {foreign && (
              <p className="sync-problem-help">
                O sel pode usá-lo mesmo assim: põe os arquivos dele ao lado do que já está lá e não muda nem apaga mais nada. Um repositório
                vazio só para ele é a escolha mais organizada.
              </p>
            )}
            <div className="sync-problem-actions">
              {foreign && (
                <Button disabled={busy} onClick={() => run({ useAnyway: true })}>
                  Usar este repositório mesmo assim
                </Button>
              )}
              {problem.code === 'git-not-found' && <Button onClick={chooseGit}>Escolher o git…</Button>}
            </div>
          </div>
        )}

        <div className="sync-actions" ref={answer}>
          <Button type="submit" variant="primary" disabled={busy} aria-disabled={!ready}>
            {busy ? 'Conectando…' : choosing ? 'Continuar' : locked ? 'Desbloquear e sincronizar' : 'Começar a sincronizar'}
          </Button>
          {busy && (
            <span className="sync-progress" role="status">
              <SyncBusy /> Acessando o repositório e sincronizando pela primeira vez. Um espaço grande pode levar um minuto.
            </span>
          )}
        </div>
      </section>
    </form>
  )
}

// ------------------------------------------------------------------ connected

function StateIcon({ status }: { status: SyncStatus }): JSX.Element {
  const { tone } = summarize(status)
  if (status.state === 'syncing') return <SyncBusy size={18} />
  if (status.paused || status.state === 'offline') return <SyncOff size={18} />
  if (tone === 'attention') return <SyncAlert size={18} />
  return status.pending > 0 ? <SyncPending size={18} /> : <SyncDone size={18} />
}

function Connected({ status }: { status: SyncStatus }): JSX.Element {
  const now = useNow()
  const [working, setWorking] = useState<'now' | 'pause' | 'disconnect' | 'unlock' | 'encrypt' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [unlock, setUnlock] = useState('')
  const summary = summarize(status)
  const syncing = status.state === 'syncing'
  const code = status.lastError?.code
  const locked = code === 'passphrase-required' || code === 'wrong-passphrase'
  const unlockId = useId()

  const act = (kind: NonNullable<typeof working>, call: () => Promise<SyncStatus | null>, failed: string): void => {
    setWorking(kind)
    call()
      .then((next) => {
        if (next) acceptStatus(next, true)
      })
      .catch((error: unknown) => notifyError(failed, error))
      .finally(() => setWorking(null))
  }

  return (
    <>
      <section className="ap-group">
        <div className="ap-group-head">
          <h3 className="ap-group-title">Sincronização</h3>
        </div>
        <div className="ap-list">
          <div className="ap-row">
            <span className={`sync-state is-${summary.tone}`} aria-hidden="true">
              <StateIcon status={status} />
            </span>
            <div className="ap-row-text">
              <span className="ap-row-label" role="status">
                {summary.label}
              </span>
              <span className="ap-row-help">
                {lastSynced(status, now)}
                {status.pending > 0 && !syncing ? `. ${plural(status.pending, 'nota', 'notas')} esperando para subir` : ''}
              </span>
            </div>
            <div className="ap-row-control">
              <Button
                disabled={working !== null}
                onClick={() => act('pause', () => window.api.sync.pause(!status.paused), 'Não foi possível mudar isso.')}
              >
                {status.paused ? 'Retomar' : 'Pausar'}
              </Button>
              <Button
                variant="primary"
                disabled={syncing || working !== null}
                onClick={() => act('now', () => window.api.sync.now(), 'Não foi possível começar a sincronizar.')}
              >
                {syncing || working === 'now' ? 'Sincronizando…' : 'Sincronizar agora'}
              </Button>
            </div>
          </div>
        </div>

        {status.lastError && !syncing && (
          <div className="sync-problem" role="alert">
            <p>{status.lastError.message}</p>
            {locked && (
              <form
                className="sync-problem-actions"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (unlock.length >= SYNC_LIMITS.passphraseMin)
                    act(
                      'unlock',
                      () => window.api.sync.unlock(unlock).finally(() => setUnlock('')),
                      'Não foi possível desbloquear o repositório.'
                    )
                }}
              >
                <label className="sync-visually-hidden" htmlFor={unlockId}>
                  Frase secreta deste repositório
                </label>
                <input
                  id={unlockId}
                  type="password"
                  className="ap-field sync-text"
                  value={unlock}
                  maxLength={SYNC_LIMITS.passphraseMax}
                  autoComplete="off"
                  placeholder="Frase secreta"
                  onChange={(event) => setUnlock(event.target.value)}
                />
                <Button type="submit" disabled={working !== null || unlock.length < SYNC_LIMITS.passphraseMin}>
                  {working === 'unlock' ? 'Desbloqueando…' : 'Desbloquear'}
                </Button>
              </form>
            )}
            {code === 'git-not-found' && (
              <div className="sync-problem-actions">
                <Button onClick={() => act('now', () => window.api.sync.pickGit(), 'Não foi possível escolher o programa.')}>
                  Escolher o git…
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      <Advanced>
        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Repositório</h3>
          </div>
          <div className="ap-list">
            <Fact label="Endereço" value={status.remoteUrl ?? ''} mono />
            <Fact label="Branch" value={status.branch} mono />
            <Fact label="Este dispositivo" value={status.deviceName} />
            <Fact
              label="Git"
              value={status.gitVersion ? `Versão ${status.gitVersion}, com o login dele. O sel não guarda token.` : 'Ainda não verificado'}
            />
            <Encryption
              status={status}
              busy={working !== null || syncing}
              onChange={(passphrase) =>
                act('encrypt', () => window.api.sync.setEncryption(passphrase), 'Não foi possível mudar a criptografia.')
              }
              working={working === 'encrypt'}
            />
          </div>
        </section>

        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Atividade recente</h3>
          </div>
          {status.activity.length === 0 ? (
            <p className="ap-note">Nada foi sincronizado ainda.</p>
          ) : (
            <ol className="ap-list sync-activity">
              {status.activity.map((entry) => (
                <li className="ap-row" key={entry.at}>
                  <div className="ap-row-text">
                    <span className={entry.error ? 'ap-row-label sync-activity-failed' : 'ap-row-label'}>{describeActivity(entry)}</span>
                    {entry.conflicts.length > 0 && (
                      <span className="ap-row-help">
                        {plural(conflictCount(entry), 'bloco', 'blocos')} {conflictCount(entry) === 1 ? 'mudou' : 'mudaram'} nos dois
                        dispositivos, em {entry.conflicts.map((page) => page.title).join(', ')}. {conflictWhere(conflictCount(entry))}
                      </span>
                    )}
                  </div>
                  <time className="sync-activity-time" dateTime={new Date(entry.at).toISOString()}>
                    {when(entry.at, now)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Este dispositivo</h3>
          </div>
          <div className="ap-list">
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Parar de sincronizar neste dispositivo</span>
                <span className="ap-row-help">
                  {confirming
                    ? 'Suas notas ficam neste dispositivo, e o repositório fica exatamente como está. Desconectar?'
                    : 'Suas notas ficam aqui e no repositório. Nada é apagado em lugar nenhum.'}
                </span>
              </div>
              <div className="ap-row-control">
                {confirming ? (
                  <>
                    <Button variant="ghost" onClick={() => setConfirming(false)}>
                      Cancelar
                    </Button>
                    <Button
                      variant="danger"
                      disabled={working !== null}
                      onClick={() => {
                        setConfirming(false)
                        act('disconnect', () => window.api.sync.disconnect({ keepRemote: true }), 'Não foi possível desconectar.')
                      }}
                    >
                      Desconectar
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => setConfirming(true)}>Desconectar…</Button>
                )}
              </div>
            </div>
          </div>
        </section>
      </Advanced>
    </>
  )
}

function Fact({ label, value, mono = false }: { label: string; value: string; mono?: boolean }): JSX.Element {
  return (
    <div className="ap-row">
      <div className="ap-row-text">
        <span className="ap-row-label">{label}</span>
      </div>
      <span className={mono ? 'sync-fact is-mono' : 'sync-fact'}>{value}</span>
    </div>
  )
}

/** Turning encryption on or off, or changing the passphrase: a re-upload, explained before it happens. */
function Encryption({
  status,
  busy,
  working,
  onChange
}: {
  status: SyncStatus
  busy: boolean
  working: boolean
  onChange: (passphrase: string | null) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const [passphrase, setPassphrase] = useState('')
  const [repeat, setRepeat] = useState('')
  const problem = passphraseProblem(passphrase, repeat)
  const ready = passphrase !== '' && repeat === passphrase && !problem

  useEffect(() => {
    if (!working) return
    setOpen(false)
    setPassphrase('')
    setRepeat('')
  }, [working])

  return (
    <div className="ap-row is-stacked">
      <div className="ap-row-text">
        <span className="ap-row-label">Criptografia</span>
        <span className="ap-row-help">
          {working
            ? 'Subindo tudo de novo na nova forma…'
            : status.encrypted
              ? `Ligada. ${OPAQUE}`
              : 'Desligada. Quem abrir o repositório lê suas notas. Calendários conectados só sincronizam com ela ligada.'}
        </span>
      </div>
      {!open && (
        <div className="sync-fact">
          <Button disabled={busy} onClick={() => setOpen(true)}>
            {status.encrypted ? 'Trocar…' : 'Ligar…'}
          </Button>
        </div>
      )}
      {open && (
        <form
          className="ap-row-control sync-encrypt"
          onSubmit={(event) => {
            event.preventDefault()
            if (ready) onChange(passphrase)
          }}
        >
          <p className="sync-encrypt-note">
            Tudo sobe de novo{status.encrypted ? ' com a nova frase secreta' : ', criptografado, com seus calendários conectados'}. Seus
            outros dispositivos vão pedir a frase secreta na próxima sincronização.{' '}
            {status.encrypted ? 'Desligar a criptografia tira seus calendários do repositório. ' : ''}
            {LOST_PASSPHRASE}
          </p>
          <input
            type="password"
            className="ap-field sync-text"
            value={passphrase}
            maxLength={SYNC_LIMITS.passphraseMax}
            autoComplete="new-password"
            placeholder={status.encrypted ? 'Nova frase secreta' : 'Frase secreta'}
            aria-label={status.encrypted ? 'Nova frase secreta' : 'Frase secreta'}
            onChange={(event) => setPassphrase(event.target.value)}
          />
          <input
            type="password"
            className="ap-field sync-text"
            value={repeat}
            maxLength={SYNC_LIMITS.passphraseMax}
            autoComplete="new-password"
            placeholder="De novo"
            aria-label="Frase secreta, de novo"
            onChange={(event) => setRepeat(event.target.value)}
          />
          {problem && (
            <span className="ap-row-help is-error" role="alert">
              {problem}
            </span>
          )}
          <div className="sync-encrypt-actions">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            {status.encrypted && (
              <Button disabled={busy} onClick={() => onChange(null)}>
                Desligar a criptografia
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={busy || !ready}>
              {status.encrypted ? 'Trocar a frase secreta' : 'Criptografar e subir de novo'}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
