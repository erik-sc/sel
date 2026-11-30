# Flow: app launch to first page painted

Trigger: the main-process module body (src/main/index.ts:422-429)

## Main process

1. At module load the startup trace begins and the privileged file scheme is declared, before the app is ready — src/main/index.ts:25-27
2. `adoptEarlierNotes` moves a profile left by the app's earlier name — src/main/index.ts:407-409; `adoptLegacyProfile` is defined at src/main/legacy.ts:18 and returns early when the new database already exists — src/main/legacy.ts:19
3. Single-instance lock; a second instance quits — src/main/index.ts:424-425
4. `openStore` keeps a copy of the database once before 1.0.0 (`copyBeforeOne`, `sel-before-1.0.0.db`), opens the database before Electron is ready, drops the settings of removed features (`dropRemovedSettings`, called by `openDatabase`) and names the old Finance page "Finanças (antigo)" (`revealFinance`) — src/main/index.ts (`openStore`), src/main/data/
5. The `Repository` constructor configures pragmas and migrates — src/main/db/repository.ts:131-132; `configure` at src/main/db/schema.ts:95, `migrate` at src/main/db/schema.ts:109
6. `start(repo)` installs process error loggers, the `second-instance` handler and per-webContents hardening — src/main/index.ts:337-343
7. On `app.whenReady()`: session hardening, theme, file protocol, then `registerIpc` — src/main/index.ts:350-353
8. Seeding is started but not awaited: `seedWorkspace(store)` is passed as `ready` — src/main/index.ts; on an empty store it imports src/main/db/seed.ts and writes the note "Primeiros passos" (text, lists and a task list); then, on every start, it ensures the Tasks database and makes, once each, the note "Tarefas" around it, the note "Finanças" with "Orçamento mensal", and the budget's Soma (src/main/data/notepad.ts)
9. Every invoke handler checks the sender, then awaits `ready`, then runs — src/main/ipc.ts:70-76
10. `createWindow()` — src/main/index.ts:355; the window is created hidden — src/main/index.ts:97; with a sandboxed, context-isolated renderer — src/main/index.ts:108-110; it is shown on `ready-to-show` — src/main/index.ts:147-151
11. The window loads the dev URL or the built file, with an optional `?page=` — src/main/index.ts:155-161
12. After the window: sync is scheduled 1.5 s after `show`, page-version housekeeping later, the notification-area icon and login item follow the MCP setting (src/main/stayRunning.ts), and the menu is built in pt-BR (src/main/menu.ts) — src/main/index.ts

## Preload

13. A per-window `clientId` is generated — src/preload/index.ts:19; every `invoke` prepends it — src/preload/index.ts:25
14. The API object is exposed as `window.api` — src/preload/index.ts:155

## Renderer

15. The HTML sets the CSP — src/renderer/index.html:19
16. `./locale` is imported first: it sets the database formatters' locale to pt-BR and `<html lang>` (src/renderer/src/locale.ts); then `bootMark('start')` and the `unhandledrejection` toast — src/renderer/src/main.tsx
17. The first frame is painted from the synchronous localStorage mirror — src/renderer/src/main.tsx:34-35; `readMirror` is defined at src/renderer/src/boot.ts:42
18. All async inits are fired in parallel — src/renderer/src/main.tsx:38-56
19. `initTabs(initialPageId())` — src/renderer/src/main.tsx:50; `initialPageId` at src/renderer/src/store/tabs.ts:42; `initTabs` at src/renderer/src/store/tabs.ts:243
20. When tabs resolve, the active page's tree is prefetched — src/renderer/src/main.tsx:53; `prefetchTree` at src/renderer/src/store/blocks.ts:260
21. `mount()` runs at once when both mirrors existed, otherwise after settings settle — src/renderer/src/main.tsx:72-73
22. Idle time preloads the editor, QuickFind, palette and shortcuts chunks — src/renderer/src/main.tsx
23. `App` renders `Shell` — src/renderer/src/App.tsx:15
24. `Shell` waits for tabs to be ready, then picks Today, Calendar, `PageHost` or the empty state — src/renderer/src/shell/Shell.tsx:42-49
25. `PageHost` reads the block and chooses the database view or the editor — src/renderer/src/shell/PageHost.tsx:151-180
26. The lazy editor takes the prefetched tree or loads it — src/renderer/src/editor/PageEditor.tsx:120
27. Terminal read: the `blocks:getTree` handler — src/main/ipc.ts:107; `Repository.getTree` — src/main/db/repository.ts:548

## State touched

- Database file `sel.db` under `userData` (src/main/index.ts:308, src/main/legacy.ts:19).
- Tables `blocks`, `settings`, `blocks_fts`, `page_versions`, `sync_state` (src/main/db/schema.ts:9, src/main/db/schema.ts:25, src/main/db/schema.ts:30, src/main/db/schema.ts:50, src/main/db/schema.ts:66).
- Settings read in main: `windowBounds`, theme, the 1.0.0 marks `notepad.*`.
- Setting written on first run: `seeded` (src/main/db/seed.ts:9-11).
- Renderer setting `shell.tabs` (src/renderer/src/store/tabs.ts:21).
- localStorage keys under the boot mirror prefix (src/renderer/src/boot.ts:32).

## Failure handling

- Legacy adoption throws: error box, `app.exit(1)` — src/main/index.ts:411-418
- Database cannot open: `recoverStore` loads src/main/data/startup.ts, which explains why in Portuguese, names the file (never deleted) and points to `sel-before-1.0.0.db` when it exists; then `app.exit(1)` — src/main/index.ts
- Seeding fails: logged only; `ready` still resolves — src/main/index.ts:330-332
- The `whenReady` chain throws: database closed, `app.exit(1)` — src/main/index.ts:371-375
- Window load fails: the window is shown anyway — src/main/index.ts:162-167
- Renderer crash: reload, reload ignoring cache, then a dialog — src/main/index.ts:65-80
- Untrusted IPC sender: `Forbidden` — src/main/ipc.ts:71
- No mirror (first run): mount waits for settings, and mounts even if they fail — src/renderer/src/main.tsx:73
- Tab restore fails: empty tab set, still ready — src/renderer/src/store/tabs.ts:269-281
- Render error: `ErrorBoundary` with "Tentar de novo" — src/renderer/src/shell/PageHost.tsx

## Tests covering this flow

- `adoptLegacyProfile` is exercised in src/main/legacy.test.ts:32.
- The first-run note is checked in src/main/db/repository.test.ts ("seeds a getting-started note with a task list exactly once"); the 1.0.0 data steps in src/main/data/*.test.ts.
- No test file exists for src/main/index.ts, src/preload/index.ts, src/renderer/src/main.tsx or src/renderer/src/boot.ts (glob of `src/**/*.test.*`, this session).

## Open questions

- A first-run seed failure is silent and `seeded` stays unset, so it retries next launch; intended? (src/main/index.ts:330-332)
- `uncaughtException` is only logged (src/main/index.ts:338); an exception after `whenReady` could leave the app with no window (unverified).
