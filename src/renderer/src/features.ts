// Every feature of a window, the one list of them: each declares itself in its own folder
// (`<feature>/feature.ts`, see ./feature.ts). A feature adds itself here, one line. The order is
// the order their `init` runs in at start-up.
import { briefingFeature } from './briefing/feature'
import { homeFeature } from './home/feature'
import { shellFeature } from './shell/feature'
import { syncFeature } from './sync/feature'
import { tasksFeature } from './tasks/feature'
import { transferFeature } from './transfer/feature'
import { updatesFeature } from './updates/feature'

export const FEATURES = [
  shellFeature,
  syncFeature,
  updatesFeature,
  homeFeature,
  briefingFeature,
  tasksFeature,
  transferFeature,
] as const

/** Runs every feature's start-up, in the order above. */
export function initFeatures(): void {
  for (const feature of FEATURES) feature.init?.()
}

/** Asks every feature to fetch what it will likely need soon. */
export function idleFeatures(): void {
  for (const feature of FEATURES) feature.idle?.()
}
