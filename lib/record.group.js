/* A GROUP: a set of markers that share a purpose, a numbering and a look.

   THE LOOK IS ONE FIELD. `styleId` points at a STYLE - a named, shared record made of rules -
   and that is the whole of a group's appearance. The five style fields, the look gate, the
   per-group numbering block, the per-group style rules, the size and the markers-shown cap all
   left when appearance stopped being spread across three layers; a group that names no style
   falls back to the default one.

   FOUR TYPES, CHOSEN AT CREATION AND NEVER CHANGED: series, circuit, countdown, tally. An
   unrecognised type becomes series - the type that carries the most configuration - so a value
   we cannot read can never strip a group bare. That was `kind`'s rule when there were two of
   them and it is kept.

   THE TYPE IS LOCKED because it decides what a marker's NUMBER MEANS. Ordering is not: it only
   decides which digit is printed, so flipping it renumbers, which is visible, reversible and
   cannot touch a record (D-4).

   `site` is gone. One undeletable group was a rule that existed to stop the app reaching zero
   groups; "you cannot delete the last one" is the same guarantee without a privileged record. */
'use strict';

// The original marker or record can move or be removed independently.
// Its id remains available to explain the reminder's origin after a restore.
Jab.define('followUp', {
  fields: {
    rid: { type: 'id', required: true },
    title: { type: 'text', max: Jab.limits.FOLLOW_UP_TITLE_MAX, default: '' },
    mid: { type: 'id', default: null },
    eid: { type: 'id', default: null },
    schedule: { type: 'part', of: 'schedule', required: true }
  }
});

// Quantity snapshots are independent of the integer count on an event.
// Changing a default or disabling the group preference cannot change a unit
// or an amount that was recorded earlier.
Jab.define('quantity', {
  fields: {
    unit: { type:'text', max:Jab.limits.UNIT_MAX, trim:true, required:true },
    value: { type:'quantityValue', required:true }
  }
});

Jab.define('quantityCfg', {
  fields: {
    unit: { type:'text', max:Jab.limits.UNIT_MAX, trim:true, required:true },
    value: { type:'quantityValue', optional:true },
    mode: { type:'enum', values:['default','ask'], default:'ask' },
    missing: { type:'enum', values:['exclude','zero'], default:'exclude' }
  }
});

Jab.define('group', {
  id: 'gid',
  fields: {
    gid:  { type: 'id', required: true },

    /* WHEN THIS RECORD WAS MADE, and the only date it has. Hu asked for one so records could be
       "sorted and told apart beyond their name"; `modified` is deliberately absent, and the
       reason is measured rather than aesthetic - there is no write door to hang it on.
       groupsChanged is a repaint funnel that runs AFTER the write, the style editor has eight
       separate copies of save()+render, and one act writes N records (setDefaultGroup stamps
       every group for one checkbox). A field that four paths out of five forget to move is
       worse than no field, because a reader cannot tell which it is looking at.
       THE DECLARATION IS THE ONE WRITER. Every door that brings a group into being goes through
       Jab.clean, so a record without a date is stamped here and nowhere else - no mint site has
       to remember, and none can disagree. Immutable after: nothing in the app assigns it. */
    created: { type: 'datetime', default: () => new Date().toISOString() },
    type: { type: 'enum', values: Jab.vocab.TYPES, default: 'series' },
    name: { type: 'text', max: Jab.limits.NAME_MAX, trim: true, default: 'Medication' },

    earlyRule:{type:'enum',values:['ask','complete','both','extra'],optional:true},
    lateRule:{type:'enum',values:['ask','complete','both','extra'],optional:true},
    earlyMinutes:{type:'int',min:0,max:525600,optional:true},
    notes: { type:'text', optional:true },
    trackSite: { type:'bool', optional:true },
    use: {type:'enum', values:['dose','apply','observe','task'], optional:true},
    strength: {type:'text', max:80, optional:true},
    stock: {type:'quantityValue', optional:true},
    refillAt: {type:'quantityValue', optional:true},
    countedFrom: {type:'datetime', optional:true},
    priorCounts: {type:'text', max:64000, optional:true},
    quantity: { type:'part', of:'quantityCfg', optional:true },
    defaultActive: { type: 'bool', default: false },
    snooze: { type: 'part', of: 'snooze', default: null },
    reviewSkips: { type: 'bool', default: null },
    courseProgress: { type: 'int', min: 0, max: Jab.limits.COUNTDOWN_MAX, default: null },

    /* WHERE THIS GROUP SITS IN THE VISIBILITY CASCADE. Distinct from the chip row above the
       body map, which is a VIEW - session-only, never stored, never undone - and says what you
       are looking at right now. This is a property of the record, and it is stored. */
    visible: { type: 'enum', values: Jab.vocab.VIS, default: 'auto' },

    /* WHAT THIS GROUP TAKES AWAY from what its style offers. Never null: the three booleans are
       always present and always default to false, so "this group has never been asked" and
       "this group suppresses nothing" are the same state, which is what they mean. */
    suppress: { type: 'part', of: 'suppress', default: () => Jab.clean('suppress', {}) },

    /* Optional timing, editable independently of the group type. */
    schedule: { type: 'part', of: 'schedule', default: null },
    followUps: { type: 'list', of: 'followUp', max: Jab.limits.MAX_FOLLOW_UPS, default: () => [] },

    /* ONE FIELD FOR APPEARANCE. The five loose style fields, the look gate, the per-group
       numbering block and the per-group style rules are all gone: a group points at a STYLE and
       the style says everything. null falls back to the default style. */
    styleId: { type: 'ref', of: 'style', default: null },

    /* WHAT THE TYPE DECIDES, and a field cannot say that about itself - "present only when the
       type is a countdown" is a rule about two fields rather than a constraint on one, so the
       group's cleaner applies every one of them after this declaration is read. Same shape of
       exception as x and y in record.marker, which are null together or not at all.

       ordering  - every type but tally, which has no order to count along
       start     - the countdown's course total, and nothing else's
       loop/laps - the circuit's, and nothing else's
       tally     - the tally's
       rotation  - the circuit's ring and where it has got to */
    /* DECREASING by default, because that is what this app has always done: the app-wide
       cycleMode shipped as 'ladder', which was measured to mean exactly this. Every migrated
       group carries its own value across, so defaulting a NEW group the other way would make
       new groups behave unlike the old ones sitting beside them. */
    ordering: { type: 'enum', values: Jab.vocab.ORDERINGS, default: 'decreasing' },
    start:    { type: 'int', min: 1, max: Jab.limits.COUNTDOWN_MAX, default: null },
    /* THE RING'S WHOLE ANSWER TO "how long does this go on for", in one field with three
       states. It was a BOOL - does the ring wrap - beside a separate `laps` int that claimed to
       be "how many times round" and wrote rotation.target, which the app reads as a count of
       SITES. Two ideas, three fields, and one of them lying about which it was.

         continuous  the ring wraps for ever. loopCount and loopLeft mean nothing.
         counting    loopCount loops were asked for; loopLeft remain.
         complete    the count ran out. Raising loopCount is how a user carries on.

       loopsDone is the only one that is not configuration: it counts loops that HAPPENED. The
       user can raise loopCount at any time, so the number asked for cannot answer "how many did
       I do" - and under `continuous` nothing else answers it at all. It is never reset and has
       no writer but the ring itself. */
    loop:      { type: 'enum', values: ['continuous', 'counting', 'complete'], default: 'continuous' },
    loopCount: { type: 'int', min: 1, max: Jab.limits.MAX_ORDER, default: null },
    loopLeft:  { type: 'int', min: 0, max: Jab.limits.MAX_ORDER, default: null },
    loopsDone: { type: 'int', min: 0, max: Jab.limits.LOOPS_DONE_MAX, default: 0 },
    /* Hu, 2026-08-26: a circuit draws ONE indicator - the next site. The last-used site is an
       OPT-IN second ring: this is the group's own opinion, 'inherit' follows the app-wide
       setting (circuitShowLast, off by default). An enum rather than a nullable bool because
       the tri-state IS the design - "no opinion" is a value a person picks back deliberately. */
    showLast: { type: 'enum', values: ['inherit', 'on', 'off'], default: 'inherit' },

    tally:    { type: 'part', of: 'tallycfg', default: null },
    rotation: { type: 'part', of: 'rotation', default: null },

    /* the group's own default label. Size went into the rules with the rest of appearance, and
       markers-shown became a "past the Nth is hidden" rule. */
    label: { type: 'text', max: Jab.limits.LABEL_MAX, default: '' }
  }
});
