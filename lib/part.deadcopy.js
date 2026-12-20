/* WHAT AN EVENT REMEMBERS OF A MARKER THAT HAS GONE. A part: no id of its own, meaningless away
   from the event carrying it, dies with it.

   THIS IS REDUNDANT DATA AND IT IS HERE ON PURPOSE. Hu considered three ways for an orphan to say
   which marker it lost - a tombstone list, the raw dangling id, or a copy of the name - and chose
   the copy, knowing it is the field-on-a-record shape the README argues against. Recorded so nobody
   re-litigates it: the alternative was a whole record type to hold two strings, and the redundancy
   is bounded because only one field can ever go stale.

   THE REFRESH RULE, from Hu: every event may carry this, it is kept current while the marker
   resolves, and the one moment it stops being updated is when the marker reference stops being
   valid. So it is written on every save from the live marker, and frozen at the instant the marker
   is deleted - which is the instant its value starts to matter. save() is the single place that
   refresh happens, so there is exactly one place it can be forgotten. */
'use strict';
Jab.define('deadcopy', {
  emptyIsNull: true,
  fields: {
    /* the id it used to point at. Kept as text rather than a ref: a ref is validated against what
       exists, and the whole point of this is naming something that does not. */
    id:   { type: 'text', max: 64, optional: true },
    name: { type: 'text', max: Jab.limits.LABEL_MAX, optional: true }
  }
});
