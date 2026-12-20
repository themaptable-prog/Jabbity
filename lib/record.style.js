/* A STYLE: a name, a type, and an ordered list of rules. Groups and markers point at one.

   TOP WINS. The list reads with the strongest first: the top rule that matches a marker takes it,
   whole. A rule below one that already matches everything can therefore never fire, which is why
   the editor dulls it rather than leaving the user to work that out.

   THE FLOOR. Beneath every style's list sits one rule the user never sees and cannot delete — every
   marker, the default appearance, visible. It is what makes "a marker always has a look" true by
   construction rather than by every reader remembering to check, and it is what shows through when
   somebody deletes every rule they can see.

   SET vs SINGLE. A single style describes one marker: one rule, no positional selectors, so every
   marker wearing it looks identical. A set style describes a run and may use any selector. The
   distinction is derivable, and it is stored anyway: it tells the editor what to offer and the
   sample what to draw. */
'use strict';
Jab.define('style', {
  id: 'sid',
  fields: {
    sid:  { type: 'id', required: true },

    /* WHEN THIS RECORD WAS MADE, and the only date it has. Hu asked for one so records could be
       "sorted and told apart beyond their name"; `modified` is deliberately absent, and the
       reason is measured rather than aesthetic - there is no write door to hang it on.
       groupsChanged is a repaint funnel that runs AFTER the write, the style editor has eight
       separate copies of save()+render, and one act writes N records (setDefaultGroup stamps
       every group for one checkbox). A field that four paths out of five forget to move is
       worse than no field, because a reader cannot tell which it is looking at.
       THE DECLARATION IS THE ONE WRITER. Every door that brings a style into being goes through
       Jab.clean, so a record without a date is stamped here and nowhere else - no mint site has
       to remember, and none can disagree. Immutable after: nothing in the app assigns it. */
    created: { type: 'datetime', default: () => new Date().toISOString() },
    name: { type: 'text', max: Jab.limits.NAME_MAX, trim: true, default: 'style' },
    type: { type: 'enum', values: Jab.vocab.STYLE_TYPES, default: 'single' },

    /* DUPLICATES ARE KEPT. A rule listed twice can never win the second time, but dropping it on
       load while the editor accepted it would be the editor lying, so the list keeps what it was
       given and the dulling says what is dead. */
    rules: { type: 'idlist', of: 'rule', max: Jab.limits.MAX_STYLE_RULES, dupes: true, default: () => [] },

    /* whether a new group may be handed this style. Off by default, so the pool starts as the
       shipped set and grows only when the user says so.
       AND WHERE IT SITS IN THAT ORDER IS THE LIST'S ANSWER, not a field of its own. `order` stood
       here and it was a SECOND order that disagreed with the first: every screen that lists
       styles reads the array, this was read in one place and written in one, and every style
       never flagged sat at 0 - so the tie-break was array position anyway, and the field agreed
       with the list except when somebody used it. Measured: flag Plain then Fading and the list
       read Numbered, Six colours, Fading, Plain while the pool dealt Numbered, Plain, Fading.
       Hu ruled the list is the truth. */
    inCycle: { type: 'bool', default: false },

    /* WHICH GROUP TYPES THIS STYLE FITS (Hu, 2026-08-26). Empty means OPEN - any group may wear
       it - so the field's default changes nothing about a store that predates it. A named list
       narrows: the pickers offer the style only to fitting groups, and a new group is dealt a
       style that fits its type. The values are group types; the cleaner drops anything else. */
    fits: { type: 'textlist', max: 4, itemMax: 12, default: () => [] }
  }
});
