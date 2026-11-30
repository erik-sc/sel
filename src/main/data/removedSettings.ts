import type { SqlDriver } from '../db/driver'

/**
 * The settings the features 1.0.0 removed left behind, by key prefix: dropped once the database
 * opens (dropRemovedSettings, from ../db/index.ts). Kept on purpose:
 * - `finance.household`: who the user shared bills with, their share and group (data, not a
 *   preference);
 * - `briefing.phrasesDatabaseId`: keeps the old Phrases database out of Today's tasks;
 * - `history.*`: page history still records (sync keeps the other side of a conflict there);
 * - `appearance`: sync still carries it as stored, for a device still on 0.15.
 */
export const REMOVED_SETTING_PREFIXES: readonly string[] = [
  'activity.',
  'ai.',
  'alarms.',
  'herman.',
  'meetings.',
  'notebook.',
  'pomodoro.',
  'sky.',
  'briefing.phraseDay',
  'briefing.phraseHistory',
  'briefing.traditions',
  'briefing.ownPhrases',
  'tasks.refineBriefing',
  'tasks.refineMark',
  'tasks.refineHerman',
  'tasks.refineTime',
  'shell.focusDim'
]

/** Deletes the rows of `settings` whose key starts with a removed prefix. How many went. */
export function dropRemovedSettings(db: SqlDriver): number {
  // The alarms' "stay in the notification area" is the phone connector's now (../stayRunning.ts):
  // a choice made in 0.15 is kept before the alarms' settings go.
  db.prepare(
    "INSERT OR IGNORE INTO settings (key, value) SELECT 'mcp.stayRunning', 'true' FROM settings WHERE key = 'alarms.tray' AND value = 'true'"
  ).run()
  let dropped = 0
  const remove = db.prepare('DELETE FROM settings WHERE substr(key, 1, length(?)) = ?')
  for (const prefix of REMOVED_SETTING_PREFIXES) {
    const result = remove.run(prefix, prefix) as { changes?: number | bigint }
    dropped += Number(result.changes ?? 0)
  }
  return dropped
}
