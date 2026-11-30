# sel knowledge base

sel (short for selida) is, since 1.0.0 ("the notepad"), a local-first desktop notepad for one
person: everything is a note, notes nest as subpages, databases (lists, tables, boards,
calendars) are blocks inside notes, **Hoje** gathers the open dated rows of every database with a
checkbox and a date, the **Calendário** shows those rows beside the events of a Google account,
and git-based sync keeps the user's own devices alike. MCP lets Claude read and write the
workspace. The whole interface speaks Brazilian Portuguese. It is Electron 44 with React 19 and
zustand in the renderer and better-sqlite3 in the main process, built by electron-vite 6 on
Vite 8 (Rolldown), written in TypeScript, linted by Biome and tested with vitest, components in
happy-dom (package.json, README.md).

**Architectural hypothesis (verified):** a sandboxed renderer holds only client state and
reaches everything else through one typed `window.api` bridge; the main process validates
every call and owns all I/O; features are vertical slices mirrored under `src/main/<feature>`
and `src/renderer/src/<feature>` with a contract in `src/shared` (src/preload/index.ts,
src/main/ipc.ts, src/renderer/index.html).

## Read next

- [Overview](00-overview.md) · [Glossary](10-glossary.md) · [Architecture](20-architecture.md)
- Flows: [startup](30-flows/startup.md), [edit to disk](30-flows/edit-to-disk.md),
  [import and export](30-flows/import-export.md)
- [History and ownership](40-history.md) · [Conventions](50-conventions.md) · [Open questions](90-questions.md)
- The 1.0.0 design and the plan of each of its six stages, with their Rulings:
  docs/superpowers/specs/2026-11-30-sel-1.0-notepad-design.md, docs/superpowers/plans/2026-11-30-sel-1.0-stage-*.md

## Five things you would not guess from the code

1. **Order is stored twice.** A child has `parent_id`, but sibling order is the parent's
   `content` array, and root order is a setting (src/main/db/repository.ts).
2. **Tasks is still a system database.** The Tasks database keeps `props.system: 'tasks'`, its
   fixed id and its English property names (Task, Done, Due…: MCP and the user's assistant
   address them by name), but since 1.0.0 it lives inside an ordinary note "Tarefas"
   (src/main/data/notepad.ts, `ensureTasksNote`). There is no Tasks screen.
3. **"Agenda database" is a rule, not a type.** Any database whose schema has a checkbox and a
   date is one (`agendaFields`, src/shared/database/agenda.ts): its open rows dated today or
   earlier are Hoje's, its list view has "Novo item" with the quick-add parsing, and a row that
   repeats moves on when ticked (the repetition lives in a hidden text property
   `agenda.recurrence`).
4. **The language is forced, the tables are not gone.** Every `*Locale()` chooser answers
   `pt-BR` (src/shared/dataCopy.ts, src/renderer/src/home/copy.ts…), and the windows set the
   database formatters' default `Intl` locale to `pt-BR` (src/shared/locale.ts,
   src/renderer/src/locale.ts); the main process leaves it unset, so what MCP and the export
   write keeps the system's format. The English halves of the copy tables are still in the
   files, unused.
5. **Sounds are not in the repository.** src/renderer/src/sound/files/ is git-ignored (their
   licence forbids publishing them); the build bundles whatever is there (`import.meta.glob`) and
   is silent without it. "Sons" is off by default and syncs inside the `appearance` setting
   (src/shared/sound.ts).

Also worth knowing:

- **Note icons are identicons of the note's id** (src/renderer/src/ui/identicon.ts); a stored
  `props.icon` is no longer drawn for pages or databases.
- **Google is read in main only.** OAuth for installed apps (loopback on 127.0.0.1 + PKCE),
  scope `calendar.readonly`, tokens sealed with `safeStorage` in `<userData>/google/token.bin`;
  the client id and secret are local settings typed in Ajustes, never synced or committed
  (src/main/google/, src/shared/google.ts).
- **Removed features leave data, not code.** Stage 1 removed many features (see
  [History](40-history.md)); their blocks stay (the old Finance page is "Finanças (antigo)"),
  their settings are dropped on open (src/main/data/removedSettings.ts), and a copy of the
  database is kept once before 1.0.0 (`sel-before-1.0.0.db`, src/main/data/beforeOne.ts).
- An invoke call is declared once, as a `namespace:method` line in its feature's fragment of
  `INVOKE` next to the `Api` type (src/shared/api.ts); the preload builds `window.api` from that
  table and main must give every line a handler, or typecheck fails (src/main/invoke.ts,
  src/main/ipc.ts); see "Adicionar uma feature" in [Conventions](50-conventions.md).

## Top open questions

1. Database edits have no Ctrl+Z history: `actions.run` writes through `applyOps` with no
   history. Since 1.0.0 drops of rows, cards and sidebar notes offer "Desfazer" in a toast
   instead (stage 4 Ruling 6; question 35 in [90-questions](90-questions.md)).
2. Formula messages, function help and names stay English (the syntax is English); see
   "Words" in [Conventions](50-conventions.md).
3. Should the windows load from a protocol of sel's own instead of `file://` (question 34)?
