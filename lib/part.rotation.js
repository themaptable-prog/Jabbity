/* A CIRCUIT: the ring of markers a group cycles through, and where it has got to.

   ROTATION IS CONFIGURATION, NOT A KIND. It used to be a third kind of group ('set') with these
   fields loose at the top level, which meant a group could not be both a tally and a circuit. Any
   group of either kind can carry one now, and a backup written before that change still arrives in
   the old shape — so the group's cleaner reads both and always will. That fallback is permanent,
   not a migration step.

   NINE FIELDS IS A LOT FOR A PART, and about half of them are progress rather than configuration:
   lastId, state, completed, lastUsedAt, usedCount. If a circuit's history is ever wanted as more
   than a running total, that half wants to become records — one per lap, each with its own id —
   and this part shrinks back to the ring and its target. That is the same argument as the dates on
   a marker: a running total is a summary of records nobody kept. */
'use strict';
Jab.define('rotation', {
  fields: {
    /* the ring itself, in order, validated against the markers that exist */
    order: { type: 'idlist', of: 'marker', max: Jab.limits.MAX_ORDER, default: () => [] },

    /* cycleModeSet stood here and nothing read it. It said whether the ring wrapped, which the
       group's own `loop` enum has answered since the ring got one answer - and the last code
       that touched this field was the migration hop, now deleted. Found by the field guard, not
       by anybody noticing. */

    /* ---- PROGRESS, NOT CONFIGURATION, AND POSSIBLY NOT NEEDED AT ALL ----
       Hu, on the remaining-items review: leave these, but note that we may not need them. Each of
       the five below is a RUNNING TOTAL standing in for records nobody kept - the same argument
       that took the editable date off a marker and gave it to the event. completed, usedCount and
       lastUsedAt cannot answer "when did that lap happen", only "how many". If a circuit's history
       is ever wanted as more than a number they become one record per lap, each with its own id,
       and this part shrinks back to the ring and its target.
       Nothing needs that today, and building records for a question nobody has asked is how a
       marker ended up with fifteen fields. Left as is, deliberately. */
    lastId:     { type: 'ref', of: 'marker', default: null },
    skipId:     { type: 'ref', of: 'marker', default: null },
    state:      { type: 'enum', values: ['placing', 'running'], default: 'running' },
    /* null is a real value here: "keep going until it is closed", as against a known count */
    target:     { type: 'int', min: 1, max: Jab.limits.MAX_ORDER, default: null },
    /* `completed` was here, and it was a SECOND answer to "is this finished" - one its three
       readers disagreed about, two of them ignoring it whenever the ring was looping, so a card
       could print "run complete" while the ring went on handing out sites. The group's own
       `loop` state is the one answer now. */
    lastUsedAt: { type: 'datetime', default: null },
    usedCount:  { type: 'int', min: 0, default: 0 }
    /* `due` stood here, and it was WORSE THAN UNREAD. Hu retired the due rule and part.due.js
       left the library with it, so this declared a part with no declaration of its own -
       measured: Jab.clean('rotation', { due: {...} }) throws "no declaration for due". Nothing
       could reach it, because both doors refuse a store old enough to carry one, which is
       exactly how a fault like this sits unnoticed until somebody hand-edits a file.
       A row asking "nothing READS a due rule anywhere" was green throughout: reading and
       declaring are two different claims, and only one of them was being made. */
  }
});
