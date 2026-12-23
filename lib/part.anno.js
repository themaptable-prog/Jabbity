/* WHAT IS WRITTEN AROUND A MARKER — the caption, date and time, number and last measured amount.

   These belong to the RULE rather than to the app or the group, because "the newest one shows its
   date, the rest do not" is a real thing to want and no group-level switch could ever say it. A
   group may only SUPPRESS what a rule offers; it can never add.

   THE NUMBER'S 'on' POSITION IS SHAPE-ONLY. A digit drawn over a symbol or a picture is a digit
   over a picture, so the rule's editor disables that option when the form cannot carry it — the
   same exception part.look already makes for symbol-under-mode, and for the same reason: it is a
   rule about two fields, which a field cannot state about itself. */
'use strict';
Jab.define('anno', {
  fields: {
    /* whose words: none, the marker's own label, its group's name, or its own falling back to
       the group's - which is what the group's default label used to be, badly */
    caption:   { type: 'enum', values: Jab.vocab.CAPTIONS, default: 'none' },
    captionAt: { type: 'enum', values: Jab.vocab.ANNO_AT,  default: 'below' },

    stamp:   { type: 'enum', values: Jab.vocab.STAMPS,  default: 'none' },
    stampAt: { type: 'enum', values: Jab.vocab.ANNO_AT, default: 'above' },
    next: { type: 'enum', values: ['none','relative','dateTime','both','date','time'], default: 'none' },
    nextBasis: { type: 'enum', values: ['actionable','future'], default: 'actionable' },
    nextAt: { type: 'enum', values: Jab.vocab.ANNO_AT, default: 'below' },
    nextScope: { type: 'enum', values: ['auto','marker','group','groupAny'], default: 'auto' },

    /* off, beside the marker above or below it, or drawn ON its face (shapes only) */
    number: { type: 'enum', values: Jab.vocab.NUM_AT, default: 'on' },
    quantity: { type: 'enum', values: Jab.vocab.NUM_AT, default: 'off' }
  }
});
