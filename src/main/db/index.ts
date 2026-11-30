import Database from 'better-sqlite3'
import { dropRemovedSettings } from '../data/removedSettings'
import { Repository } from './repository'

export { Repository } from './repository'
export type { SqlDriver, SqlStatement } from './driver'

/**
 * Opens (creating and migrating if needed) the app database with better-sqlite3.
 * `file` may be `:memory:`. The welcome content is not created here: see
 * `seedIfEmpty` in ./seed, which the app loads on a first run only.
 */
export function openDatabase(file: string): Repository {
  const db = new Database(file)
  try {
    const repo = new Repository(db)
    try {
      // The settings of the features 1.0.0 removed (../data/removedSettings.ts).
      dropRemovedSettings(db)
    } catch (err) {
      console.error('[db] could not drop the settings of removed features', err)
    }
    return repo
  } catch (err) {
    db.close()
    throw err
  }
}
