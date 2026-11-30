import { contextBridge, ipcRenderer } from 'electron'
import { BRIEFING_CHANGED } from '@shared/briefing'
import { GOOGLE_CHANGED } from '@shared/google'
import { INVOKE, IPC, type Api, type AppNotice, type MenuCommand, type RendererLogEntry } from '@shared/api'
import { buildInvokers, type Invokers } from '@shared/ipc'
import { SYNC_CHANNEL, type SyncStatus } from '@shared/sync'
import { TRANSFER_PROGRESS_CHANNEL } from '@shared/transfer'
import type { ChangeEvent } from '@shared/types'
import { UPDATES_CHANNEL } from '@shared/updates'

// This script runs sandboxed: it may use `electron`'s renderer modules and web
// globals only. Do not import Node built-ins or npm packages here.

function randomId(): string {
  // randomUUID needs a secure context; getRandomValues is available everywhere.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

const clientId = randomId()

/** What goes to the log of a failure: plain strings, never the object that failed. */
function logEntry(message: unknown, error: unknown): RendererLogEntry {
  const text = (value: unknown): string => (typeof value === 'string' ? value : '')
  const entry: RendererLogEntry = { message: text(message) }
  if (error instanceof Error) entry.error = { name: error.name, message: error.message, stack: text(error.stack) }
  else if (typeof error === 'string') entry.error = { name: 'Error', message: error, stack: '' }
  return entry
}

// Every invoke carries the clientId so the main process can tag ChangeEvent.origin.
const call =
  (channel: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(channel, clientId, ...args)

// One method per channel declared in INVOKE (`blocks:get` becomes `invoke.blocks.get`) and no
// other: nothing here invokes a channel named at run time.
const invoke = buildInvokers(Object.keys(INVOKE), call) as Invokers<Api>

/** Subscribes to a channel that carries one payload. Returns the unsubscribe function. */
const subscribe =
  <T>(channel: string) =>
  (listener: (payload: T) => void): (() => void) => {
    const handler = (_: unknown, payload: T): void => listener(payload)
    ipcRenderer.on(channel, handler)
    return () => ipcRenderer.removeListener(channel, handler)
  }

// The invoke calls come from `invoke`; written out below is everything else: events,
// fire-and-forget sends and plain values.
const api: Api = {
  ...invoke,
  clientId,
  sync: {
    ...invoke.sync,
    onStatus(listener) {
      const handler = (_: unknown, status: SyncStatus): void => listener(status)
      ipcRenderer.on(SYNC_CHANNEL, handler)
      return () => ipcRenderer.removeListener(SYNC_CHANNEL, handler)
    }
  },
  briefing: {
    ...invoke.briefing,
    onChanged(listener) {
      const handler = (): void => listener()
      ipcRenderer.on(BRIEFING_CHANGED, handler)
      return () => ipcRenderer.removeListener(BRIEFING_CHANGED, handler)
    }
  },
  google: {
    ...invoke.google,
    onChanged(listener) {
      const handler = (): void => listener()
      ipcRenderer.on(GOOGLE_CHANGED, handler)
      return () => ipcRenderer.removeListener(GOOGLE_CHANGED, handler)
    }
  },
  updates: {
    ...invoke.updates,
    onStatus: subscribe(UPDATES_CHANNEL)
  },
  transfer: {
    ...invoke.transfer,
    onProgress: subscribe(TRANSFER_PROGRESS_CHANNEL)
  },
  app: {
    ...invoke.app,
    platform: process.platform,
    log: (message, error) => ipcRenderer.send(IPC.log, logEntry(message, error)),
    window: {
      ...invoke.app.window,
      minimize: () => ipcRenderer.send(IPC.windowMinimize),
      toggleMaximize: () => ipcRenderer.send(IPC.windowToggleMaximize),
      close: () => ipcRenderer.send(IPC.windowClose)
    }
  },
  onChange(listener) {
    const handler = (_: unknown, event: ChangeEvent): void => listener(event)
    ipcRenderer.on(IPC.change, handler)
    return () => ipcRenderer.removeListener(IPC.change, handler)
  },
  onCommand(listener) {
    const handler = (_: unknown, command: MenuCommand, arg?: unknown): void => listener(command, arg)
    ipcRenderer.on(IPC.command, handler)
    return () => ipcRenderer.removeListener(IPC.command, handler)
  },
  onNotice: subscribe<AppNotice>(IPC.notice)
}

contextBridge.exposeInMainWorld('api', api)
