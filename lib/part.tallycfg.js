/* A TALLY GROUP'S OWN SETTINGS. Present only on kind 'tally'; null on a series group.

   `amount` is what a new tally marker is PRE-FILLED with, not what any event carries - the event
   copies it once and then owns its own. `window` is this group's combining window in seconds, and 0
   turns combining off entirely.

   Unlike groupnum and grouprules this is never null-when-empty: a tally group always has all three,
   because there is no app-wide setting for them to inherit from. */
'use strict';
Jab.define('tallycfg', {
  fields: {
    amount: { type: 'int', min: 1, max: Jab.limits.TALLY_MAX, default: 1 },
    unit:   { type: 'text', max: Jab.limits.GROUP_UNIT_MAX, trim: true, default: 'unit' },
    window: { type: 'int', min: 0, max: Jab.limits.WINDOW_MAX, default: Jab.limits.WINDOW_DEFAULT_S },
    /* HOW LONG "recently added" SHOWS ON THE MARKER (Hu, 2026-08-27), in minutes. The line under
       a tally marker used to read a hardcoded calendar-day total that reset at midnight; this is
       a rolling window instead, fifteen minutes by default, up to a year - and 0 means ALWAYS:
       the lifetime total, for a tally you want to read as a running meter. */
    recentMin: { type: 'int', min: 0, max: Jab.limits.TALLY_RECENT_MAX, default: 15 }
  }
});
