/* WHAT A GROUP TAKES AWAY from what its style offers.

   THE RULE IS ALWAYS THE SOURCE OF TRUTH. A group can only ever SUBTRACT: it says "never here"
   about something a rule offers, and it can never add what no rule asked for. That asymmetry is
   the whole point - an annotation you see on the map can always be traced to one rule, and a
   group is a place to quieten a rule rather than a second place to invent one.

   Boolean switches: "as the style says" and "never here" are the only two
   answers, and false is the first of them, so a group that has never been touched suppresses
   nothing by construction. */
'use strict';
Jab.define('suppress', {
  fields: {
    caption: { type: 'bool', default: false },
    stamp:   { type: 'bool', default: false },
    number:  { type: 'bool', default: false },
    quantity: { type: 'bool', default: false }
  }
});
