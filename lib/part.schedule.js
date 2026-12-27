/* WHEN A GROUP EXPECTS A RECORD. It belongs to its group rather than to a shared library: a
   rhythm is a property of the thing being done, and two groups on the same rhythm are not
   sharing an object, they are each on their own.

   THE ANCHOR IS THE WHOLE DESIGN. A GRID counts from a fixed start moment, so its occurrences
   fall whether or not anything happens - which means a grid can be LATE, and is the only thing
   in this app that can be. A ROLLING schedule counts from the last action, so it slides forward
   every time and can never be behind; it therefore never queues anything. The grid is the
   default because being able to be late is the reason most people want a schedule at all.

   The application computes upcoming times from the anchor. The device may retain a bounded
   notification queue. Only handled occurrences are stored in the log.

   THE ALLOWANCE is a percentage of the interval rather than a fixed time, so it stays sensible
   across a rhythm measured in minutes and one measured in weeks. It is always SHOWN as a time. */
'use strict';
// Half-open windows exclude only the slots that fell during an earlier pause.
// They let the grid resume at the same clock time, keeping the pre-pause queue.
Jab.define('schedulePause', {
  fields: {
    from: { type: 'datetime', required: true },
    to:   { type: 'datetime', required: true }
  }
});

// A change follows an original slot, even when its new time crosses another
// slot or falls beyond the last scheduled occurrence. The recurrence stays put.
Jab.define('scheduleChange', {
  fields: {
    at: { type: 'datetime', required: true },
    to: { type: 'datetime', default: null },
    kind: { type: 'enum', values: ['moved', 'snoozed', 'ignored', 'deleted', 'actioned'], required: true },
    changedAt: { type: 'datetime', required: true }
  }
});

Jab.define('snooze', {
  fields: {
    steps: { type: 'intlist', min: 1, max: Jab.limits.SNOOZE_MINUTES_MAX, required: true },
    end: { type: 'enum', values: ['repeat', 'restart', 'ask'], required: true }
  }
});

// A response is an action at a point in time. IDs can outlive a deleted
// marker or schedule, so keep them as historical IDs, not live references.
Jab.define('response', {
  id: 'id',
  fields: {
    id: { type: 'id', required: true },
    gid: { type: 'id', required: true },
    sid: { type: 'id', default: null },
    rid: { type: 'id', default: null },
    at: { type: 'datetime', required: true },
    when: { type: 'datetime', required: true },
    kind: { type: 'enum', values: Jab.def('scheduleChange').fields.kind.values, required: true },
    changedAt: { type: 'datetime', required: true },
    skippedAt: { type: 'datetime', optional: true },
    to: { type: 'datetime', default: null },
    mid: { type: 'id', default: null },
    eid: { type: 'id', default: null },
    review: { type: 'bool', default: false },
    title: { type: 'text', max: Jab.limits.FOLLOW_UP_TITLE_MAX, default: '' },
    step: { type: 'int', min: 1, max: Jab.limits.COUNTDOWN_MAX, default: null },
    lap: { type: 'int', min: 1, max: Jab.limits.LOOPS_DONE_MAX, default: null },
    pos: { type: 'int', min: 1, max: Jab.limits.MAX_ORDER, default: null },
    amount: { type: 'int', min: 1, max: Jab.limits.TALLY_MAX, default: null },
    unit: { type: 'text', max: Jab.limits.UNIT_MAX, default: null }
  }
});

// The slot at index 'after' retains its identity. The next one falls one
// interval after the actual record time, including local calendar rules.
Jab.define('timingShift', {fields:{
  after:{type:'int',min:0,max:Number.MAX_SAFE_INTEGER,required:true},
  origin:{type:'datetime',required:true}
}});

Jab.define('schedule', {
  fields: {
    // Legacy schedules have no sid. Starting over uses a fresh ID to leave
    // the earlier answers intact without matching the replacement schedule.
    sid: { type: 'id', optional: true },
    // The main schedule is an activity by ownership. Unlabelled independent
    // reminders from schema 12 remain review-only and cannot generate logs.
    purpose: { type: 'enum', values: ['activity', 'review'], default: 'review' },
    needsTypeReview: { type: 'bool', optional: true },
    targetMid: { type: 'id', default: null },
    amountMode: { type: 'enum', values: ['marker', 'fixed', 'ask'], default: 'marker' },
    amount: { type: 'int', min: 1, max: Jab.limits.TALLY_MAX, default: null },
    unit: { type: 'text', max: Jab.limits.UNIT_MAX, default: null },
    snooze: { type: 'part', of: 'snooze', default: null },
    changes: { type: 'list', of: 'scheduleChange', max: Jab.limits.MAX_OCCURRENCES, default: () => [] },

    shifts:{type:'list',of:'timingShift',max:Jab.limits.MAX_OCCURRENCES,optional:true},
    repeats: { type: 'list', of: 'repeat', max: Jab.limits.MAX_REPEATS,
               default: () => [Jab.clean('repeat', {})] },

    anchor:  { type: 'enum', values: Jab.vocab.ANCHORS, default: 'grid' },
    /* the moment a GRID counts from. A rolling schedule ignores it and counts from the last
       action instead, which is what makes it unable to fall behind. */
    startAt: { type: 'datetime', default: () => new Date().toISOString() },

    // Older backups count 24-hour days. Switching them on load would detach
    // handled occurrences from their original instants across DST boundaries.
    dayClock: { type: 'enum', values: ['elapsed', 'local'], default: 'elapsed' },
    timeZone: { type: 'text', max: 128, optional: true },
    pausedAt: { type: 'datetime', default: null },
    pauses: { type: 'list', of: 'schedulePause', max: Jab.limits.MAX_OCCURRENCES,
              default: () => [] },

    /* Both bounds can coexist on an imported schedule. The earlier end wins.
       endsAfter counts each fixed rhythm separately. endsOn is the final instant
       of the chosen local day for both fixed and rolling schedules. */
    endsOn:    { type: 'datetime', default: null },
    endsAfter: { type: 'int', min: 1, max: Jab.limits.MAX_OCCURRENCES, default: null },

    /* how late is still on time, as a percentage of the interval */
    allowance: { type: 'int', min: 0, max: 100, default: 25 },
    /* Suppress missed prompts on the map only. The agenda still lists them. */
    neverAsk:  { type: 'bool', default: false }
  }
});
