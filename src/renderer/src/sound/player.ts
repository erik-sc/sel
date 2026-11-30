/**
 * sel's short UI sounds. The files sit in ./files, which is not in the repository (their
 * licence does not allow it; see ./README.md): the build bundles whatever is there, and with
 * nothing there sel is silent. Each play picks one of the event's variants at random, never the
 * one that played last (./pick.ts). Sounds play only while "Sons" is on (Ajustes → Geral), quietly,
 * and a sound that cannot play is skipped: nothing here ever throws.
 */
import { create } from 'zustand'
import { SOUND_SETTING, soundsOn, withSounds } from '@shared/sound'
import { groupSoundFiles, type SoundEvent } from './catalog'
import { pickVariant } from './pick'

/** Quiet: under what is being worked on, never over it. */
export const SOUND_VOLUME = 0.35

// Vite turns each file into a url in the build; without files this is {} and nothing loads.
const FILES = import.meta.glob<string>('./files/*.{mp3,ogg,wav,MP3,OGG,WAV}', { eager: true, query: '?url', import: 'default' })
const URLS = groupSoundFiles(FILES)

interface SoundState {
  /** "Sons": off until the stored setting says on. */
  enabled: boolean
  loaded: boolean
}

export const useSound = create<SoundState>(() => ({ enabled: false, loaded: false }))

/** Whether this build has any sound at all (the folder may be empty). */
export const HAS_SOUNDS = Object.values(URLS).some((urls) => urls.length > 0)

const audio = new Map<string, HTMLAudioElement>()
const last = new Map<SoundEvent, number>()

function element(url: string): HTMLAudioElement | null {
  const known = audio.get(url)
  if (known) return known
  if (typeof Audio === 'undefined') return null
  try {
    const el = new Audio(url)
    el.preload = 'auto'
    el.volume = SOUND_VOLUME
    audio.set(url, el)
    return el
  } catch {
    return null
  }
}

/** Loads every file once, so the first play of each is not late. */
function preload(): void {
  for (const urls of Object.values(URLS)) for (const url of urls) element(url)?.load?.()
}

/** Plays a variant of `event` when Sons is on and the build has one. Never throws. */
export function playSound(event: SoundEvent, random: () => number = Math.random): void {
  try {
    if (!useSound.getState().enabled) return
    const urls = URLS[event]
    const index = pickVariant(urls.length, last.get(event) ?? null, random)
    if (index < 0) return
    last.set(event, index)
    const el = element(urls[index])
    if (!el) return
    el.volume = SOUND_VOLUME
    el.currentTime = 0
    const played = el.play()
    // A play the browser refuses (no user gesture yet, a file it cannot decode) is skipped.
    if (played && typeof played.catch === 'function') played.catch(() => undefined)
  } catch {
    // A sound is never worth an error.
  }
}

const CHANNEL_NAME = 'sel-sound'

async function reload(): Promise<void> {
  const appearance = await window.api.app.getSetting<unknown>(SOUND_SETTING)
  const enabled = soundsOn(appearance)
  useSound.setState({ enabled, loaded: true })
  if (enabled && HAS_SOUNDS) preload()
}

let started = false

/** Reads "Sons", follows it when another window or a sync changes it, and preloads the files. */
export function initSound(onSynced?: (listener: () => void) => void): void {
  if (started || typeof window === 'undefined' || !window.api?.app) return
  started = true
  const reloadQuietly = (): void => void reload().catch((error) => console.error('could not read the sound setting', error))
  reloadQuietly()
  if (typeof BroadcastChannel !== 'undefined') new BroadcastChannel(CHANNEL_NAME).onmessage = reloadQuietly
  onSynced?.(reloadQuietly)
}

/** Turns Sons on or off here; the choice syncs to the other devices. */
export async function setSoundsEnabled(on: boolean): Promise<void> {
  const previous = useSound.getState().enabled
  useSound.setState({ enabled: on })
  try {
    const stored = await window.api.app.getSetting<unknown>(SOUND_SETTING)
    await window.api.app.setSetting(SOUND_SETTING, withSounds(stored, on))
    if (on && HAS_SOUNDS) preload()
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(CHANNEL_NAME)
      channel.postMessage('changed')
      channel.close()
    }
  } catch (error) {
    useSound.setState({ enabled: previous })
    throw error
  }
}

/** For tests: forget what played last. */
export function resetSoundHistory(): void {
  last.clear()
}
