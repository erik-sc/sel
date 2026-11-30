/**
 * The "Sons" setting (Ajustes → Geral): whether sel plays its short UI sounds. Off by default.
 *
 * It is the same on every device, so it travels with a setting that already syncs: the
 * `appearance` object (CORE_SETTINGS in ./settings.ts, settings/appearance.json in the sync
 * repository), under its `sounds` key. 1.0.0 no longer draws the rest of that object, which is
 * kept as stored for a device still on 0.15; the merge of two devices' appearance is per key, so
 * the newer choice of Sons stands. A new file in the repository would make a 0.15 device take it
 * for a repository that is not sel's.
 * Pure: free of Electron and the DOM.
 */

/** The synced setting the choice lives in. */
export const SOUND_SETTING = 'appearance'
/** Its key inside that object. */
export const SOUND_KEY = 'sounds'

function isPlain(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** Whether sounds are on in a stored `appearance` value: only an explicit true is. */
export function soundsOn(appearance: unknown): boolean {
  return isPlain(appearance) && appearance[SOUND_KEY] === true
}

/** The `appearance` value with Sons turned on or off, keeping whatever else it holds. */
export function withSounds(appearance: unknown, on: boolean): Record<string, unknown> {
  const rest = isPlain(appearance) ? { ...appearance } : {}
  delete rest['__proto__']
  return { ...rest, [SOUND_KEY]: on }
}
