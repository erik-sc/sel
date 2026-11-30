// The General section of Settings: the theme, pages, data, updates and what sel is.
import { useState } from 'react'
import type { Theme } from '@shared/types'
import { Segmented } from '@/ui/controls'
import { HomeSettingsRows } from '@/home/HomeSettings'
import { setSettingsOpen, setTheme, setWordCount, useUi } from '@/store/ui'
import { Button } from '@/ui/Button'
import { UpdatesGroup } from '@/updates/UpdatesSettings'
import { importMarkdown } from './actions'
import { Advanced } from '@/ui/Advanced'
import { notifyError } from '@/ui/toast'
import { HAS_SOUNDS, setSoundsEnabled, useSound } from '@/sound/player'

const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Sistema' }
]

const ON_OFF: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: 'Ligado' },
  { value: 'off', label: 'Desligado' }
]

const LIGADO: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: 'Ligado' },
  { value: 'off', label: 'Desligado' }
]

/** "Sons": short sounds when a task is done, something is deleted, a sync ends… Synced, off by default. */
function SoundRow() {
  const enabled = useSound((state) => state.enabled)
  return (
    <div className="ap-row">
      <div className="ap-row-text">
        <span className="ap-row-label">Sons</span>
        <span className="ap-row-help">
          {HAS_SOUNDS
            ? 'Sons curtos ao concluir, apagar, adicionar, soltar, sincronizar e em erros. Vale para todos os dispositivos.'
            : 'Esta cópia do sel não tem arquivos de som: com a opção ligada, nada toca.'}
        </span>
      </div>
      <div className="ap-row-control">
        <Segmented
          label="Sons"
          value={enabled ? 'on' : 'off'}
          options={LIGADO}
          onChange={(value) =>
            void setSoundsEnabled(value === 'on').catch((error) => notifyError('Não foi possível salvar os sons.', error))
          }
        />
      </div>
    </div>
  )
}

export function GeneralSection() {
  const theme = useUi((state) => state.theme)
  const wordCount = useUi((state) => state.wordCount)
  const [importState, setImportState] = useState<'idle' | 'busy' | 'failed'>('idle')

  const runImport = (): void => {
    setImportState('busy')
    importMarkdown(null)
      .then((page) => {
        setImportState('idle')
        if (page) setSettingsOpen(false)
      })
      .catch((error) => {
        console.error('import failed', error)
        setImportState('failed')
      })
  }

  return (
    <div className="settings2-scroll">
      <section className="ap-group">
        <div className="ap-group-head">
          <h3 className="ap-group-title">Tema</h3>
        </div>
        <div className="ap-list">
          <div className="ap-row">
            <div className="ap-row-text">
              <span className="ap-row-label">Tema</span>
              <span className="ap-row-help">"Sistema" segue o ajuste do seu sistema operacional.</span>
            </div>
            <div className="ap-row-control">
              <Segmented label="Tema" value={theme} options={THEMES} onChange={(value) => setTheme(value)} />
            </div>
          </div>
        </div>
      </section>

      <section className="ap-group">
        <div className="ap-group-head">
          <h3 className="ap-group-title">Sons</h3>
        </div>
        <div className="ap-list">
          <SoundRow />
        </div>
      </section>

      <UpdatesGroup />

      <section className="ap-group">
        <div className="ap-group-head">
          <h3 className="ap-group-title">Sobre</h3>
        </div>
        <div className="ap-list">
          <div className="ap-row">
            <div className="ap-row-text">
              <span className="ap-row-label">sel</span>
              <span className="ap-row-help">Um bloco de notas local. Tudo o que você escreve fica guardado neste dispositivo.</span>
            </div>
          </div>
        </div>
      </section>

      <Advanced>
        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Notas</h3>
          </div>
          <div className="ap-list">
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Contagem de palavras</span>
                <span className="ap-row-help">Palavras e tempo de leitura da nota, na barra de cima.</span>
              </div>
              <div className="ap-row-control">
                <Segmented
                  label="Contagem de palavras"
                  value={wordCount ? 'on' : 'off'}
                  options={ON_OFF}
                  onChange={(value) => setWordCount(value === 'on')}
                />
              </div>
            </div>
            <HomeSettingsRows />
          </div>
        </section>

        <section className="ap-group">
          <div className="ap-group-head">
            <h3 className="ap-group-title">Dados</h3>
          </div>
          <div className="ap-list">
            <div className="ap-row">
              <div className="ap-row-text">
                <span className="ap-row-label">Importar Markdown</span>
                <span className={importState === 'failed' ? 'ap-row-help is-error' : 'ap-row-help'}>
                  {importState === 'failed' ? 'Não foi possível importar o arquivo.' : 'Cria uma nota nova a partir de um arquivo .md.'}
                </span>
              </div>
              <div className="ap-row-control">
                <Button disabled={importState === 'busy'} onClick={runImport}>
                  {importState === 'busy' ? 'Importando…' : 'Escolher arquivo…'}
                </Button>
              </div>
            </div>
          </div>
        </section>
      </Advanced>
    </div>
  )
}
