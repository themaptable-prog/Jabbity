/* ONE RHYTHM: every N of something. A schedule holds an ordered LIST of these - usually one, but
   "every 8 hours and also every Monday" is a real thing to want and a single interval cannot say
   it. The list is why this is a part rather than two fields on the schedule. */
'use strict';
Jab.define('repeat', {
  fields: {
    every: { type: 'int', min: 1, max: Jab.limits.REPEAT_MAX, default: 1 },
    unit:  { type: 'enum', values: Jab.vocab.UNITS, default: 'days' }
  }
});
