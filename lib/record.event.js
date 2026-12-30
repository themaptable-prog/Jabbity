/* AN EVENT: something happened, once, at a time, in an amount.

   This is the smallest record in the app and it should stay that way. Five fields, two of which are
   optional. If a field is being considered here, the question to ask first is whether the thing it
   describes is an event's property or a thing in its own right — see README. A note, a photograph, a
   correction, a reason: none of those are properties of "it happened", they are records that point
   AT an event.

   THE THREE REFERENCES ARE SIBLINGS, not a chain. An event names its marker and its group directly,
   so the ladder can read a group without walking through a marker that may since have been deleted.
   gid is a MAINTAINED copy, not a frozen one: moving a marker to another group moves its events with
   it, because a group column that disagreed with the marker beside it was worse than the redundancy.

   `at` IS THE ONLY DATE HERE, and it is the answer to "when did this happen". */
'use strict';
Jab.define('event', {
  id: 'eid',
  fields: {
    eid: { type: 'id', required: true },

    /* nullable on purpose, both of them. A marker can be deleted while its events are kept — Hu:
       "when a marker is deleted, we can pop up to say, delete the events or leave them without a
       marker" — and an event with no group is one whose group went the same way. */
    gid: { type: 'ref', of: 'group', default: null },
    /* AN EVENT ALWAYS HAS A MARKER (Hu, 16). Markers may have no events; events may not have no
       marker. When the marker it had is deleted and the record kept, it points at the "no marker"
       sentinel rather than at nothing - so every reader resolves, nothing has to test for null, and
       the orphan has somewhere to sit until it is attached or deleted. */
    mid: { type: 'ref', of: 'marker', default: null },
    /* what it remembers of the marker it lost - see part.deadcopy for why this is a copy rather
       than a tombstone record */
    deadCopy: { type: 'part', of: 'deadcopy', default: null },

    /* TWO DATES, AND ONLY ONE OF THEM MOVES. `at` is the REPORTED time - what displays, what sorts,
       and what decides how records fold together - and it is the only date in the app a user can
       correct. `created` says when the record was actually made; it is immutable, and it is what
       the replay orders on. They start equal and diverge only on a correction.

       created is not `required`: a store written before schema 3 has neither field under this name,
       and cleanEvents fills it from `at` - which at that point had never been editable. */
    at:      { type: 'datetime', required: true },
    created: { type: 'datetime', default: null },

    // An activity awaiting its first location is distinct from one whose
    // marker was removed. Placement never changes the actual activity time.
    pendingLocation: { type: 'bool', optional: true },
    note:{type:'text',max:1500,optional:true},
    recordedBy:{type:'text',max:128,optional:true},
    corrections:{type:'text',max:64000,optional:true},
    withoutSite: { type:'bool', optional:true },
    placedAt: { type: 'datetime', optional: true },
    placeSeq: { type: 'int', min: 0, optional: true },
    timing:{type:'enum',values:['extra','complete','shift','both'],optional:true},
    timingFor:{type:'datetime',optional:true},
    holdClock:{type:'bool',optional:true},
    courseStep: { type: 'int', min: 1, max: Jab.limits.COUNTDOWN_MAX, optional: true },
    quantity: { type:'part', of:'quantity', optional:true },
    amount: { type: 'int', min: 1, max: Jab.limits.TALLY_MAX, default: 1 },

    /* absent means absent. Stamping a literal 'unit' here made it truthy, which put every reader's
       fallback to the group's own unit out of reach — an older backup's "250 ml" came back measured
       in "unit" and stayed that way. */
    unit: { type: 'text', max: Jab.limits.UNIT_MAX, trim: true, optional: true },

    /* where round the circuit this was, AS AT the moment it happened. The ring can be reordered
       afterwards, so this is recorded rather than derived. Events made before circuits existed have
       none, and nothing invents one for them. */
    pos: { type: 'int', min: 1, max: Jab.limits.MAX_ORDER, optional: true }
  }
});
