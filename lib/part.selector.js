/* WHICH MARKERS A RULE MATCHES. A part: it is meaningless away from the rule that holds it.

   One shape covers every selector because they differ only in what they read: some read the
   marker's POSITION in its group (every, first, last, firstn, pastn, everynth, turn), one reads
   its AGE (older, within), one reads its STATE (archived), and two read the circuit it belongs to
   (nextdue, lastused). `n` and `unit` are ignored by the selectors that do not need them rather
   than being made optional — a selector that changes shape as you change its type is a selector
   whose editor has to be rebuilt on every keystroke.

   POSITION IS THE GROUP'S OWN, never the app-wide ladder: position 1 is what that group's type
   and ordering say it is. */
'use strict';
Jab.define('selector', {
  fields: {
    type: { type: 'enum', values: Jab.vocab.SELECTORS, default: 'every' },
    n:    { type: 'int', min: 1, max: Jab.limits.SELECTOR_N_MAX, default: 1 },
    unit: { type: 'enum', values: Jab.vocab.UNITS, default: 'days' }
  }
});
