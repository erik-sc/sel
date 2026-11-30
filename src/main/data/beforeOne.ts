import { constants, copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The one copy of the notes kept before 1.0.0 (docs/superpowers/specs/2026-11-30-sel-1.0-notepad-design.md):
 * 1.0.0 removes the daily backups along with many features, so the database as it was is copied
 * once, next to it, before the first start of the new version touches anything. It is never
 * overwritten; the damaged-file message points to it (./startup.ts).
 */
export const BEFORE_ONE_FILE = 'sel-before-1.0.0.db'

/** Copies `<userData>/<dbFile>` to `<userData>/sel-before-1.0.0.db` once. The copy's path, or null when there was nothing to do. Never throws. */
export function copyBeforeOne(userData: string, dbFile: string): string | null {
  const source = join(userData, dbFile)
  const target = join(userData, BEFORE_ONE_FILE)
  try {
    if (!existsSync(source) || existsSync(target)) return null
    copyFileSync(source, target, constants.COPYFILE_EXCL)
    return target
  } catch (err) {
    console.error('[data] could not keep the copy before 1.0.0', err)
    return null
  }
}
