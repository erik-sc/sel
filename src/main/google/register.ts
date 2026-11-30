import type { Handlers } from '../invoke'
import { defineFeature, type Registered } from '../feature'
import type { GoogleBridge } from './index'

/**
 * The `google:*` channels (1.0.0): the Google account, read-only. This file is all of it that loads
 * at start-up; the rest (OAuth, the API, the key store) is imported when a window first asks.
 * Arguments are checked by the service before they are used.
 */
export const googleFeature = defineFeature({
  namespace: 'google',
  register: (ctx): Registered<'google'> => {
    let bridge: GoogleBridge | null = null
    const google = async (): Promise<GoogleBridge> => (bridge ??= new (await import('./index')).GoogleBridge(ctx.repo))
    const handlers: Handlers<'google'> = {
      'google:status': async () => (await google()).service.status(),
      'google:connect': async () => (await google()).service.connect(),
      'google:disconnect': async () => (await google()).service.disconnect(),
      'google:events': async ([from, to, force]) => (await google()).service.events(from, to, force === true)
    }
    return {
      handlers,
      onSettingChanged(key) {
        if (key.startsWith('google.') || key.startsWith('calendar.')) void google().then((b) => b.service.settingChanged(key))
      }
    }
  }
})
