import { describe, expect, it } from 'vitest'
import { groupSoundFiles, parseSoundName, SOUND_EVENTS } from './catalog'

describe('parseSoundName', () => {
  it('reads <event>-<n> with mp3, ogg or wav', () => {
    expect(parseSoundName('./files/done-1.mp3')).toEqual({ event: 'done', n: 1 })
    expect(parseSoundName('files/delete-12.ogg')).toEqual({ event: 'delete', n: 12 })
    expect(parseSoundName('sync-2.WAV')).toEqual({ event: 'sync', n: 2 })
  })

  it('ignores anything else', () => {
    expect(parseSoundName('./files/README.md')).toBeNull()
    expect(parseSoundName('./files/done.mp3')).toBeNull()
    expect(parseSoundName('./files/typing-1.mp3')).toBeNull()
    expect(parseSoundName('./files/done-1.flac')).toBeNull()
    expect(parseSoundName('./files/.gitkeep')).toBeNull()
  })
})

describe('groupSoundFiles', () => {
  it('groups the urls by event, in the order of their numbers', () => {
    const groups = groupSoundFiles({
      './files/done-2.mp3': '/a/done-2.mp3',
      './files/done-10.mp3': '/a/done-10.mp3',
      './files/done-1.mp3': '/a/done-1.mp3',
      './files/error-1.wav': '/a/error-1.wav',
      './files/notes.txt': '/a/notes.txt'
    })
    expect(groups.done).toEqual(['/a/done-1.mp3', '/a/done-2.mp3', '/a/done-10.mp3'])
    expect(groups.error).toEqual(['/a/error-1.wav'])
    expect(groups.add).toEqual([])
  })

  it('knows every event', () => {
    expect(Object.keys(groupSoundFiles({})).sort()).toEqual([...SOUND_EVENTS].sort())
  })

  it('is empty without files: the app stays silent', () => {
    for (const urls of Object.values(groupSoundFiles({}))) expect(urls).toEqual([])
  })
})
