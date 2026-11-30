// The `briefing` invoke channels a renderer can reach, written out to be reviewed: a change here
// changes what the bridge exposes. index.test.ts checks this list against INVOKE.
export const REVIEWED = [
  'briefing:agenda',
  'briefing:calendars.add',
  'briefing:calendars.list',
  'briefing:calendars.remove',
  'briefing:calendars.test',
  'briefing:calendars.update',
  'briefing:completeTask',
  'briefing:databases',
  'briefing:get',
  'briefing:rows',
  'briefing:skipTask',
  'briefing:today',
  'briefing:undoCompleteTask'
]
