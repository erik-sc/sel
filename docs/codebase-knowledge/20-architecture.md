# Architecture (implemented)

> **1.0.0 (2026-11-30), the notepad.** Stage 1 removed what is not part of the notepad (Herman and
> the embedded AI, the Sky, Meditations, pomodoro, LaTeX, templates, feedback, appearance presets,
> activity and Flows, the week review, meetings, alarms and reminders, routines, the morning
> phrase, the Finance and Shared bills blocks, backups and restore, the version history screen,
> chart/gallery/Calculations views, focus mode, block columns). Stages 2–6 gave it the Apple-like
> look, the notepad model (Tasks as a note, Hoje over agenda databases), the `/` menu and
> dragging with "Desfazer", footer calculations, the Apple-style Calendar with Google, and the
> Portuguese interface. This page describes 1.0.0.

## Layers and dependency direction

```
renderer (sandboxed React + zustand)      src/renderer/src
        |  window.api only
preload (contextBridge, adds clientId)    src/preload/index.ts
        |  ipcRenderer.invoke / on
main (validation, SQLite, files, git, CLIs, network)   src/main
        both sides import types and pure helpers from  src/shared
```

- The renderer is an ordinary sandboxed web page with context isolation and no node integration (src/main/index.ts:108-110).
- The renderer cannot open connections: the CSP sets `connect-src 'none'` (src/renderer/index.html:19), and the session cancels every request that `isAllowedRequest` rejects (src/main/index.ts:230-232, src/main/security.ts:114).
- Every invoke handler is wrapped: trusted sender, client id, wait for first-run seeding, run, then drain changes (src/main/ipc.ts:70-92); the wrapper is applied to each channel of `INVOKE` and to nothing else (src/main/ipc.ts:295).
- Inside main, features follow three tiers: pure modules, an Electron-free service, and a `*Bridge` or `register.ts` that wires Electron (src/main/google/oauth.ts + service.ts + index.ts, src/main/sync/engine.ts + index.ts).
- Inside the renderer the intended direction is ui, then store, then editor and shell, then features; store imports only the toast, boot and shared (src/renderer/src/store/tabs.ts:2, src/renderer/src/store/blocks.ts:5).
- Heavy code is loaded lazily on both sides: `await import` in main (src/main/ipc.ts:129, src/main/ipc.ts:192) and `React.lazy` wrappers with `preload*` functions in the renderer (src/renderer/src/editor/lazy.tsx:7-22).

## Modules

| Module | Responsibility | Public surface | Depends on | Depended on by | Evidence |
|---|---|---|---|---|---|
| `src/main/index.ts` | Process lifecycle, window creation, session hardening; opens the store (copy before 1.0.0, "Finanças (antigo)") and runs the 1.0.0 workspace steps | `createWindow`, `start`, `openStore`, `seedWorkspace` | db, data, ipc, security, files, legacy, menu, stayRunning | Electron entry | src/main/index.ts |
| `src/main/ipc.ts` | Registers every invoke channel behind one wrapper, from a handler map typed against `INVOKE` | `registerIpc`, `readTheme` | validate, security, changes, db, invoke, src/main/features.ts | src/main/index.ts | src/main/ipc.ts |
| `src/main/validate.ts` | Narrows untrusted renderer arguments; settings write allow-list; error scrubbing | `arg.*`, `toIpcError` | db/blocks, shared key lists | ipc | src/main/validate.ts |
| `src/main/security.ts` | URL and sender trust rules | `isTrustedSender`, `isAppUrl`, `toExternalUrl`, `isAllowedRequest` | none of note | index, ipc | src/main/security.ts |
| `src/main/db` | Block store, tree queries, FTS search, the page-version store sync keeps conflicts in, migrations, the built-in Tasks database, the first-run note | `Repository`, `openDatabase`, `ensureTasksDatabase`, `seedIfEmpty` | shared types, better-sqlite3 | index, ipc, markdown, sync, tools, briefing | src/main/db/repository.ts, src/main/db/tasks.ts, src/main/db/seed.ts |
| `src/main/data` | One-off 1.0.0 data steps and start-up recovery: `copyBeforeOne`, `revealFinance`, `dropRemovedSettings`, `ensureTasksNote`, `ensureFinanceNote`, `ensureBudgetSum`; `recoverDatabase` explains a database that does not open | those functions | db, shared | index, db/index | src/main/data/*.ts |
| `src/main/briefing` | Hoje's rows (`briefing:today`), the Calendar's rows over a span (`briefing:rows`), iCal calendars over https | `BriefingService`, `briefing:*` | db, shared/database/agenda, validate | ipc | src/main/briefing/service.ts, src/main/briefing/register.ts |
| `src/main/google` | Google Calendar, read-only: OAuth for installed apps (loopback + PKCE), token refresh, calendars and events, a 5-minute cache, offline answers | `googleFeature`, `google:*` | shared/google, safeStorage | ipc | src/main/google/oauth.ts, src/main/google/service.ts |
| `src/main/sync` | Git-backed sync, three-way merge, optional encryption | `SyncBridge`, `SyncEngine` | db, files, shared sync | ipc, index | src/main/sync/index.ts, src/main/sync/engine.ts |
| `src/main/tools`, `src/main/tasks` (tool specs), `src/main/external`, `src/main/remote`, `src/main/mcp.ts` | MCP: the tool catalog over pages, databases and tasks (texts in English, for Claude), the local endpoint for apps on this computer, the remote connector for Claude on the phone (GitHub sign-in, Tailscale Funnel) | `mcpFeature`, tool runner | db, shared/aiPrivate | ipc, stayRunning | src/main/tools/catalog.ts, src/main/remote/server.ts |
| `src/main/stayRunning.ts` | Keeps sel in the notification area and starts it with the computer while MCP needs it | `StayRunning` | Electron Tray, login item | index, external | src/main/stayRunning.ts |
| `src/main/transfer`, `src/main/markdown.ts` | Notion/Obsidian import, zip export, a note to and from Markdown | `transferFeature` | db, shared/database | ipc | src/main/transfer/register.ts |
| `src/main/updates` | Opt-in update check of GitHub Releases, test builds | `updatesFeature` | electron-updater (lazy) | ipc | src/main/updates/service.ts |
| `src/main/menu.ts` | The menu bar (pt-BR labels) and app shortcuts, from the commands | `buildMenu`, `attachShortcuts` | shared/commands, shared/shortcuts | index | src/main/menu.ts |
| `src/preload/index.ts` | Builds the invoke half of `window.api` from `INVOKE`; events and sends by hand | `api` | shared | renderer | src/preload/index.ts |
| `src/shared` | Contract types, limits, validators and pure helpers used by both sides; `locale.ts` holds `APP_LOCALE` | `Api`, `INVOKE`, `Block`, `Op`, per-feature contracts | nothing outside itself | all | src/shared/api.ts, src/shared/types.ts, src/shared/locale.ts |
| `src/shared/database` | The database model: values, formatting, queries, views, formulas, relations, rollups, footer calculations, agenda rule | barrel `@shared/database` | shared types | main and renderer | src/shared/database/agenda.ts, src/shared/database/footer.ts |
| `src/renderer/src/store` | Block cache with optimistic ops, tabs, tree, ui state | `applyOps`, `getBlock`, `useBlock`, tabs functions | ui/toast, boot, shared | editor, shell, features | src/renderer/src/store/blocks.ts, src/renderer/src/store/tabs.ts |
| `src/renderer/src/editor` | The block editor: contentEditable text, structure, undo, clipboard, Markdown; the `/` menu (`SLASH_ITEMS` in blockTypes.ts), `# ` and `[] ` shortcuts, Backspace that removes an empty line, the note toolbar, subpage link rows | `EditorController`, lazy `PageEditor` | store, ui | shell | src/renderer/src/editor/blockTypes.ts, src/renderer/src/editor/typing.ts, src/renderer/src/editor/NoteToolbar.tsx |
| `src/renderer/src/shell` | Window chrome: macOS-like sidebar with the note tree (iOS list under 700 px), tabs, breadcrumbs, page host, quick find, Ajustes, sidebar drops with "Desfazer" | `Shell` | store, editor, features | App | src/renderer/src/shell/Shell.tsx, src/renderer/src/shell/PageTree.tsx |
| `src/renderer/src/database` | Database views (table with footer, list with "Novo item", board, calendar), menus, editors, row drags with "Desfazer" | `@/database/lazy`, `logic` barrel | store, shared/database | editor, shell, briefing | src/renderer/src/database/views/TableFooter.tsx, src/renderer/src/database/views/QuickAddRow.tsx |
| `src/renderer/src/briefing` | Hoje and Calendário (Dia/Semana/Mês) screens, Ajustes → Calendário (Google account, iCal under Avançado) | routes `_today`, `_calendar` | store, shared/briefing, shared/google | shell | src/renderer/src/briefing/TodayScreen.tsx, src/renderer/src/briefing/CalendarScreen.tsx |
| `src/renderer/src/sound` | The UI sounds: catalog of events, a random variant per play, the player | `playSound`, `initSound`, `setSoundsEnabled` | shared/sound | features that act | src/renderer/src/sound/player.ts |
| `src/renderer/src/ui` | Primitives: buttons, popover, modal, menu, toast, layer stack, icons, identicons | components, `toast`, `notifyError` | nothing above it | everything | src/renderer/src/ui/toast.ts, src/renderer/src/ui/identicon.ts |

## Data stores and external services

- **SQLite**, one file `sel.db` under `userData` (src/main/legacy.ts, src/main/index.ts). Tables `blocks`, `settings`, `blocks_fts`, `page_versions`, `sync_state`, `page_links` and `activity` (src/main/db/schema.ts). `activity` is no longer written by any feature since 1.0.0 and `page_versions` has no screen; both stay (no migration in 1.0.0). WAL mode and other pragmas are set in `configure`.
- **Migrations** are an append-only array where index plus one is `user_version` (src/main/db/schema.ts). 1.0.0 added none: its changes are data steps in src/main/data/ run at start, each guarded by a local mark (`notepad.tasksNoteAt`, `notepad.financeNoteAt`, `notepad.budgetSumAt`) and written with fixed ids so two devices write the same blocks.
- **Copy before 1.0.0**: `sel-before-1.0.0.db` next to `sel.db`, made once (src/main/data/beforeOne.ts); start-up recovery points to it when the database is damaged (src/main/data/startup.ts).
- **Tree storage**: a child holds `parent_id`, and the parent's `content` array holds the order; root order is a setting (src/main/db/repository.ts).
- **Full-text search** is FTS5 maintained by hand in the repository, not by triggers.
- **Files under `userData`**: images (src/main/files.ts), the encrypted iCal calendar list and event cache (src/main/briefing/index.ts), the Google tokens `google/token.bin` (src/main/google/index.ts), the sync clone and sealed keys (src/main/sync/index.ts), the MCP token, `logs/sel.log`.
- **Secrets** go through Electron `safeStorage`: Google tokens, calendar URLs, derived sync keys (never the passphrase), the MCP token. The Google OAuth client secret is a plain local setting (stage 5 Ruling 5: Google treats a Desktop client's secret as not confidential; PKCE protects the exchange).
- **External programs**, spawned without a shell and with a rebuilt environment: system git (src/main/sync/git.ts) and Tailscale for the phone connector (src/main/remote/tunnel.ts).
- **Network the app itself opens**: iCal calendar fetches (src/main/briefing/net.ts), Google OAuth and Calendar API (src/main/google/), GitHub sign-in for the remote connector (src/main/remote/github.ts), and the opt-in update check (src/main/updates/). The renderer additionally loads https images (src/main/security.ts) and never opens a connection itself (CSP `connect-src 'none'`).
- **No telemetry or crash reporter.**

## Boundaries and seams

- **An invoke call is declared once.** Its signature is a promise-returning method of `Api` (src/shared/api.ts:27); its channel is a `namespace:method` line in `INVOKE`, checked against `Api` in both directions (src/shared/api.ts:316-389). The rule is that `api.a.b.c` answers on `a:b.c` (src/shared/ipc.ts:1-10). The preload builds one method per line and nothing else (src/preload/index.ts:30, src/shared/ipc.ts:52); main's handler maps are typed per namespace, so a missing or undeclared handler fails typecheck (src/main/invoke.ts:16, src/main/ipc.ts:280-295). Events and fire-and-forget sends stay constants written out by hand (src/shared/api.ts:262-268, src/preload/index.ts:43-110). Tests pin both sides: src/preload/index.test.ts, src/main/ipc.test.ts.
- **All block writes funnel through ops.** `Repository.apply` runs them in one transaction (src/main/db/repository.ts:829-853); the client mirrors the same semantics for optimistic updates (src/renderer/src/store/ops.ts:20-31). Database edits use this same path (src/renderer/src/database/actions.ts); only the editor's batches get an undo entry. Drops of rows, cards and sidebar notes compute their inverse before writing and offer it as "Desfazer" in a toast (`runDrop`, stage 4 Ruling 6).
- **Change fan-out**: mutations mark ids, the wrapper drains them after the handler, and `ChangeFeed` sends one event per origin per turn to every window, the originator included (src/main/ipc.ts:82-87, src/main/changes.ts:49-52, src/main/ipc.ts:58-61). Non-window origins are `sync` and the MCP tools.
- **Feature registration seam**: each entry of src/main/features.ts returns its namespace's handler map (`Handlers<'briefing'>`, `Handlers<'google'>` and so on) beside its hooks, and `registerIpc` puts every map behind the one wrapper.
- **Test seams**: an in-memory repository on `node:sqlite` (src/main/db/testing.ts), injectable clocks, a fake `fetch` for Google (src/main/google/google.test.ts), a sync harness with bare local remotes that needs a real git (src/main/sync/harness.ts).
- **Development seams** are environment variables honoured only in unpackaged builds, for example `SEL_UPDATE_FEED` (src/main/updates/register.ts) and the dev renderer URL (src/main/security.ts).

## Where implemented differs from documented

- The spec makes the app Portuguese; formula messages, function help and the formula language stay English (stage 6 Ruling), and MCP tool texts stay English on purpose (they are read by Claude).
- README shows Windows only under "Instalar" while the code carries macOS and Linux branches (src/main/index.ts); only a Windows target is packaged (electron-builder.yml).
- Touch: all dragging is HTML5 drag and drop, which touch screens do not start (stage 4 Ruling 9).
