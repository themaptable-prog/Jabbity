/* Every cap, every vocabulary, written once. A limit that appears in two files is a limit that will
   one day disagree with itself, so nothing below is repeated in app.js — app.js reads these.

   Loaded first, before schema.js and before any record file, because the declarations reference
   these values directly rather than by name. */
'use strict';
var Jab = Jab || {};

Jab.limits = {
  /* markers */
  SIZE_MIN: 1,
  SIZE_MAX: 100,
  /* a DYNAMIC size is a percentage of what the winning rule gives, so it has to be able to go
     ABOVE 100 or the mode can only ever shrink - which made "half again as big", the whole
     reason the mode exists, unreachable. The declaration takes the wider of the two ranges and
     the group's... the MARKER's cleaner narrows it to the mode this marker is actually in,
     because bounds that depend on another field are a rule about two fields. */
  SIZE_FACTOR_MIN: 10,
  SIZE_FACTOR_MAX: 400,
  LABEL_MAX: 60,          // characters, on a marker and on a group

  /* events */
  QUANTITY_MAX: 1000000,
  QUANTITY_SCALE: 10000,
  TALLY_MAX: 1000,        // the largest amount ONE event can carry
  MAX_TALLY: 10000,       // the most events ONE group can hold
  UNIT_MAX: 24,           // characters, on an event's unit
  GROUP_UNIT_MAX: 20,     // characters, on a group's default unit — shorter, historically

  /* styles and rules — the appearance system */
  MAX_STYLES: 60,
  MAX_RULES: 200,          // rules are shared, so one store holds more of them than styles
  MAX_STYLE_RULES: 30,     // the most rules ONE style may list
  MAX_TURN: 20,            // the most faces an "in turn" rule hands out
  COUNTDOWN_MAX: 10000,    // the most a countdown can be set to count
  SNOOZE_MINUTES_MAX: 525600, // one year per delay, no fixed number of steps
  REPEAT_MAX: 1000,        // the largest N in "every N hours"
  MAX_REPEATS: 6,          // the most rhythms one schedule can hold
  MAX_FOLLOW_UPS: 500,     // independently scheduled reminders per group
  FOLLOW_UP_TITLE_MAX: 80,
  MAX_OCCURRENCES: 10000,  // the most handled occurrences kept, and the largest "ends after N"
  MAX_MISSED_SHOWN: 50,    // the most a missed queue ever offers - it collapses into a count
  MAX_MISSED_SCAN: 5000,   // how far back the queue looks before giving up on a stale schedule
  MAP_SHOWN: 200,          // the most markers the body map draws at once - the newest win, and
                           // the map says how many it is holding back. Display only: the ladder,
                           // History and every export still carry the whole log.
  SELECTOR_N_MAX: 100000,  // the largest N a selector can name - "the last 5", "every 3rd"

  /* groups */
  MAX_GROUPS: 60,
  MAX_ORDER: 500,         // the most markers one circuit can put in its ring
  LOOPS_DONE_MAX: 999999, // how many completed loops a circuit will go on counting to
  NAME_MAX: 40,
  /* NUM_MIN and NUM_MAX stood here, -9999 and 9999, and nothing in the app or the harness ever
     read either. They look like the generic bounds for the two int fields that still have none -
     marker.seq and marker.pin - but wiring them there would cap a counter and a ladder position
     that have never been capped, which is a change to the model rather than a tidy-up. Deleted
     as what they were: a cap written down and never applied. */
  WINDOW_MAX: 3600,       // seconds; a group's own combining window, 0 turns it off
  TALLY_RECENT_MAX: 525600, // minutes; a year - the longest "recently added" window a tally
                            // shows on its marker. 0 means always: the lifetime total.

  /* the default combining window. A let in app.js and read from there, because Hu asked for one
     variable rather than three literals and it is set at runtime; this is the value it starts on. */
  WINDOW_DEFAULT_S: 15
};

/* The vocabularies. A value outside these lists is not "unknown", it is invalid — every reader
   treats them as closed sets, which is what stops a hand-edited file reaching a CSS property. */
Jab.vocab = {
  /* THE FORM A MARKER TAKES. The old four "styles" collapsed: number and colour were both a
     shape, differing only in whether a digit was drawn on it, and that is an annotation now.
     `hidden` is a form because a hidden marker has no shape, colour or size worth resolving. */
  FORMS:   ['shape', 'symbol', 'picture', 'hidden'],
  SHAPES:  ['circle', 'square', 'triangle', 'diamond', 'ring', 'hatch'],

  /* WHICH MARKERS A RULE MATCHES. Position ones read the group's own order; older/within read the
     last use; archived reads the state; nextdue/lastused read the circuit. */
  SELECTORS: ['every', 'first', 'last', 'firstn', 'pastn', 'everynth', 'turn',
              'older', 'within', 'archived', 'nextdue', 'lastused'],
  STYLE_TYPES: ['set', 'single'],

  /* what is written around a marker */
  CAPTIONS: ['none', 'marker', 'group', 'markerElseGroup'],
  STAMPS:   ['none', 'date', 'time', 'both'],
  ANNO_AT:  ['above', 'below'],
  NUM_AT:   ['off', 'above', 'below', 'on'],

  UNITS:   ['minutes', 'hours', 'days', 'weeks', 'months', 'years'],
  SYMBOLS: ['●', '▲', '■', '◆', '★', '♥', '✚', '☾'],
  /* THE PICTURE SHELF (Hu, 2026-08-27): grown for what this app marks - medical sites. The
     original eight stay (a stored picture keeps its face); the syringe, pill, blood drop and
     cold join them. Free entry still takes any emoji; this is the shelf, not the fence. */
  EMOJI:   ['\u{1FA79}', '\u{1F489}', '\u{1F48A}', '\u{1FA78}', '⚡', '\u{1F525}',
            '\u{1F4A7}', '❄', '⭐', '❗', '\u{1F3AF}', '\u{1F41D}'],
  SIDES:   ['front', 'back'],
  /* THE FOUR TYPES. A group is exactly one of them and is one for life - the type decides what
     a marker's number MEANS, so changing it would rewrite the vocabulary of a log already
     written. KINDS ('series' | 'tally') was its two-value ancestor. */
  TYPES:   ['series', 'circuit', 'countdown', 'tally'],
  /* increasing counts up from the oldest; decreasing puts the newest first and renumbers the
     rest behind it. Changeable, unlike the type - it only decides what digit is printed, and
     the flip is visible, reversible and touches no record (D-4). */
  ORDERINGS: ['increasing', 'decreasing'],
  /* THE THREE VISIBILITY STATES, the same three at every level of the cascade:
       auto   - say nothing, defer to the level below
       force  - show, whatever anything below says
       hidden - hide, whatever anything below says
     'auto' is first because it is the default and the only one most records will ever hold. */
  VIS: ['auto', 'force', 'hidden'],
  /* a GRID counts from a fixed start and can therefore be late; ROLLING counts from the last
     action and so can never be. Being able to be late is the point of a schedule, which is why
     the grid leads and is the default. */
  ANCHORS: ['grid', 'rolling'],
  HANDLED: ['actioned', 'ignored'],
  /* a marker's own size is either a FIXED number, or a percentage of whatever the winning rule
     gives it - so "half again as big" survives a change of style, where a fixed 75 would quietly
     stop meaning that the moment the rule moved. */
  SIZEMODES: ['static', 'dynamic'],
  HEX:     /^#[0-9a-f]{6}$/i
};
