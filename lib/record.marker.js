/* A MARKER: a place on the body, and what it looks like.

   THIRTEEN FIELDS OF ITS OWN, PLUS TWO THAT ARE NOT ITS, and thirteen is already too many — it is the record that has collected the most that
   does not belong to it. Two are declared here only because removing them is a migration rather than
   an edit, and both are marked. Read them before adding anything.

   WHAT A MARKER IS FOR: where it is (side, x, y), what it looks like (look, size), what it is called
   (label, note), which group it belongs to and where it sits in that group's numbering (gid, seq,
   pin). That is the whole job.

   WHAT IT IS NOT FOR: when anything happened. `created` below is the one date, and it means WHEN THE
   MARKER WAS PLACED — not when anything was recorded. REF-33 moved "what happened" out to
   record.event entirely. */
'use strict';
Jab.define('marker', {
  id: 'id',
  fields: {
    id: { type: 'id', required: true },

    /* WHEN THE MARKER WAS PLACED, and the only date it has. Immutable at schema 3: the five paths
       that used to edit it are deleted, because a marker date that could drift from its own
       records is what BUG-104 was. It is used for SORTING a marker that has no records, and it is
       never displayed - the date on screen always comes from an event. */
    created: { type: 'datetime', default: () => new Date().toISOString() },

    side: { type: 'enum', values: Jab.vocab.SIDES, default: 'front' },

    /* percentages across the figure. Null means "not placed yet" — the quick-log-now-place-later
       path — and x and y are null together or not at all, which record.marker's cleaner enforces
       across the pair because neither field can say it alone. */
    x: { type: 'percent', default: null },
    y: { type: 'percent', default: null },

    /* the last level of the cascade that is a RECORD - beneath it only the rules speak, through
       a rule whose form is 'hidden'. */
    visible: { type: 'enum', values: Jab.vocab.VIS, default: 'auto' },

    label: { type: 'text', max: Jab.limits.LABEL_MAX, default: '' },
    note:  { type: 'text', default: '' },

    /* its own style, or null for its group's. The five-field override is gone: a marker that
       wants to differ takes a style of its own, which is a thing with a name you can find again. */
    styleId: { type: 'ref', of: 'style', default: null },
    /* null means "whatever my style says". A number means this marker has an opinion, and
       sizeMode says what KIND of opinion: a fixed size, or a percentage of the style's. */
    /* THE WIDER OF THE TWO RANGES. What this number may actually be depends on sizeMode - a
       static size is 1..100, a dynamic FACTOR is 10..400 - and that is a rule about two fields,
       which a field cannot state about itself. sanitizeEntries applies it, the same exception
       x and y already carry for being null together or not at all. */
    size: { type: 'int', min: Jab.limits.SIZE_MIN, max: Jab.limits.SIZE_FACTOR_MAX,
            default: null },
    sizeMode: { type: 'enum', values: Jab.vocab.SIZEMODES, default: 'static' },

    /* placement order within the group, and a number the user has pinned to this marker so that
       renumbering leaves it alone */
    seq: { type: 'int', default: 0 },
    pin: { type: 'int', default: null },

    gid: { type: 'ref', of: 'group', default: null },

    archived: { type: 'bool', default: false },

    /* ---- the two that do not belong here ----------------------------------------------------
       Both are pre-REF-33 and both are still written by the sanitiser, which is why a marker in
       storage today is fatter than this record's job. Neither is read by the ladder.

       `events` was the golden set's own inbox: the loader harvests it into state.events and then
       deletes it off the marker, so it exists for the length of one load and never survives a save.
       It stays declared because a backup written by any earlier build still arrives carrying it, and
       dropping the declaration would drop those events on import.

       `tallyAmount` is the VALUE a tally marker holds — the number shown in the Marker column. It is
       a real thing that is genuinely a property of the marker, but the name says tally and the field
       says amount, and it collided with the events prefix rename once already. It wants renaming,
       not deleting. */
    events:      { type: 'legacy', optional: true, note: 'import-only inbox; deleted after load' },
    quantity: { type:'part', of:'quantity', optional:true },
    tallyAmount: { type: 'int', min: 1, max: Jab.limits.TALLY_MAX, optional: true }
  }
});
