/* AN OCCURRENCE THAT WAS HANDLED - actioned or ignored - and the record it made.

   ONLY THE HANDLED ONES ARE STORED. Everything still ahead is computed from the schedule, so a
   schedule that repeats forever costs nothing; what is written down is the history of what
   actually happened to it.

   IT IS A RECORD, NOT A FIELD, for the reason part.rotation states about its own running
   totals: "a running total is a summary of records nobody kept". This one has a moment, an
   outcome and a reference to the event it produced - three facts about one happening, which is
   a record. It also names an EVENT, and a reference from inside a group's part to a record in
   another collection is exactly the link Jab.validate exists to check and could not see. */
'use strict';
Jab.define('occurrence', {
  id: 'oid',
  fields: {
    oid: { type: 'id', required: true },
    gid: { type: 'ref', of: 'group', required: true },
    sid: { type: 'id', optional: true },

    /* the moment the schedule offered, not the moment it was dealt with - the grid slot itself,
       so a slot can be recognised again and cannot be handled twice */
    at: { type: 'datetime', required: true },

    handled: { type: 'enum', values: Jab.vocab.HANDLED, default: 'ignored' },

    /* the record it made, when it made one. null for an ignored occurrence, and for an actioned
       one whose event was later deleted. */
    eid: { type: 'ref', of: 'event', default: null }
  }
});
