// 1.0.0 removed reminders. A Tasks database made before keeps its "Remind" property and the
// values in it, as an ordinary date property the user may keep, rename or delete.
import { describe, expect, it } from 'vitest'
import type { PropertySchema } from '../types'
import { isTaskCoreProperty, taskSchemaProblem, tasksDatabaseProps } from './index'

const OLD_REMIND: PropertySchema = { id: 'tasks.remind', name: 'Remind', type: 'date' }

describe('the reminder of a task, removed in 1.0.0', () => {
  it('a Tasks database that still has the reminder property is a Tasks database', () => {
    const schema = { ...tasksDatabaseProps().schema, [OLD_REMIND.id]: OLD_REMIND }
    expect(taskSchemaProblem(schema)).toBeNull()
  })

  it('is no longer one of the properties the app relies on', () => {
    expect(isTaskCoreProperty(OLD_REMIND.id)).toBe(false)
    expect(Object.keys(tasksDatabaseProps().schema ?? {})).not.toContain(OLD_REMIND.id)
  })
})
