// The `google` invoke channels a renderer can reach, written out to be reviewed: a change here
// changes what the bridge exposes. index.test.ts checks this list against INVOKE. No channel gives
// a token: the renderer only ever sees the account's e-mail, its calendars and their events.
export const REVIEWED = ['google:connect', 'google:disconnect', 'google:events', 'google:status']
