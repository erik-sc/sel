/**
 * The sounds sel can play, and how their files are named: `<event>-<n>.mp3` (or .ogg, .wav) in
 * ./files, e.g. done-1.mp3, done-2.mp3. The files are not in the repository (see ./README.md).
 * Pure: free of the DOM and of Vite.
 */

/**
 * done: a task or row ticked; delete: a block, note or row to the trash; sync: a sync finished
 * and moved something; add: a new row, item or note; drop: a drag and drop finished; error: an
 * error was shown. Nothing sounds for typing, scrolling, opening notes or switching views.
 */
export const SOUND_EVENTS = ['done', 'delete', 'sync', 'add', 'drop', 'error'] as const
export type SoundEvent = (typeof SOUND_EVENTS)[number]

const NAME_RE = /(?:^|\/)([a-z]+)-(\d+)\.(?:mp3|ogg|wav)$/i

export function isSoundEvent(value: string): value is SoundEvent {
  return (SOUND_EVENTS as readonly string[]).includes(value)
}

/** The event and number a file's name gives, or null when it is not a sound of sel's. */
export function parseSoundName(path: string): { event: SoundEvent; n: number } | null {
  const match = NAME_RE.exec(path)
  if (!match) return null
  const event = match[1].toLowerCase()
  return isSoundEvent(event) ? { event, n: Number(match[2]) } : null
}

/** The urls of each event's variants, by their numbers. Every event is there, empty when it has no file. */
export function groupSoundFiles(files: Readonly<Record<string, string>>): Record<SoundEvent, string[]> {
  const found = new Map<SoundEvent, { n: number; url: string }[]>()
  for (const [path, url] of Object.entries(files)) {
    const name = parseSoundName(path)
    if (!name) continue
    const list = found.get(name.event) ?? []
    list.push({ n: name.n, url })
    found.set(name.event, list)
  }
  const out = {} as Record<SoundEvent, string[]>
  for (const event of SOUND_EVENTS) out[event] = (found.get(event) ?? []).sort((a, b) => a.n - b.n).map((entry) => entry.url)
  return out
}
