/* A RULE: "for THESE markers, look like THIS." The whole appearance system is made of these.

   A rule is a SHARED record with an id of its own, not a child of the style that uses it — the
   same rule can sit in several styles, and editing it changes all of them. That is the point: it
   is a stylesheet, not a pile of copies that drift.

   IT WINS WHOLE OR NOT AT ALL. When two rules in one style match the same marker the TOP one takes
   it entirely, colour and shape and size and annotations together. Nothing merges, because a
   merged appearance is one nobody can predict by reading the list.

   `turn` is the ordered list the 'turn' selector hands out round-robin, and what it holds depends
   on `form`: colours under shape, symbols under symbol, pictures under picture. It is what the
   three separate app-wide cycles collapsed into. */
'use strict';
Jab.define('rule', {
  id: 'rid',
  fields: {
    rid:  { type: 'id', required: true },

    /* WHEN THIS RECORD WAS MADE, and the only date it has. Hu asked for one so records could be
       "sorted and told apart beyond their name"; `modified` is deliberately absent, and the
       reason is measured rather than aesthetic - there is no write door to hang it on.
       groupsChanged is a repaint funnel that runs AFTER the write, the style editor has eight
       separate copies of save()+render, and one act writes N records (setDefaultGroup stamps
       every group for one checkbox). A field that four paths out of five forget to move is
       worse than no field, because a reader cannot tell which it is looking at.
       THE DECLARATION IS THE ONE WRITER. Every door that brings a rule into being goes through
       Jab.clean, so a record without a date is stamped here and nowhere else - no mint site has
       to remember, and none can disagree. Immutable after: nothing in the app assigns it. */
    created: { type: 'datetime', default: () => new Date().toISOString() },
    name: { type: 'text', max: Jab.limits.NAME_MAX, trim: true, default: 'rule' },

    selector: { type: 'part', of: 'selector', default: () => Jab.clean('selector', {}) },

    /* hidden is a FORM rather than a switch beside one: a hidden marker has no shape, no colour
       and no size worth resolving, and making it a form is what let "past the 20th is hidden"
       replace the markers-shown setting outright. */
    form: { type: 'enum', values: Jab.vocab.FORMS, default: 'shape' },

    shape:   { type: 'enum', values: Jab.vocab.SHAPES, default: 'circle' },
    symbol:  { type: 'text', max: 4, default: '' },
    picture: { type: 'text', max: 8, default: '' },

    colour: { type: 'pattern', match: Jab.vocab.HEX, default: '#4f7cff' },
    size:   { type: 'int', min: Jab.limits.SIZE_MIN, max: Jab.limits.SIZE_MAX, default: 50 },
    /* 0 is solid, 100 is invisible. A body-map idea only: the ladder and History never fade. */
    fade:   { type: 'int', min: 0, max: 100, default: 0 },

    turn: { type: 'textlist', max: Jab.limits.MAX_TURN, itemMax: 8, default: () => [] },

    anno: { type: 'part', of: 'anno', default: () => Jab.clean('anno', {}) }
  }
});
