// Ajustes → Sincronização says, before anything else, to update every device to 1.0.0 first.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SyncSection } from './SyncSettings'

describe('the sync settings', () => {
  it('warn to update every device to 1.0.0 before syncing', () => {
    const html = renderToStaticMarkup(<SyncSection />)
    expect(html).toContain('Atualize todos os dispositivos para a 1.0.0 antes de sincronizar')
    expect(html).toContain('apagá-lo ao esvaziar a lixeira')
  })
})
