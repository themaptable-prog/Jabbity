/* ---------- WHAT THE APP IS MADE OF ----------
   The vocabulary and the limits: the schema number, the storage key, the palette, the symbols and
   emoji, the forms a rule can take, every MAX_, and the handful of pure helpers that have no
   dependencies of their own - clamp, trimNotes, radiusFor, textOn.

   REACHED IN BY 117 REFERENCES AND OUT TO FOUR. That is what a base looks like, and it is why
   this file loads first.

   IT CAME OUT AHEAD OF THE STORE, AND HAD TO. app/store.js is the next module, and `load()` reads
   SCHEMA, STORE_KEY, clamp, MAX_GROUPS and twenty more of these while the store is being read -
   inside `let state = load()`, which will run in store.js before app.js has executed a line. Had
   the store gone first it would have reached forward into names that did not exist yet, which is
   the fault that has cost this project a log twice.

   `clamp` lives here despite sitting a thousand lines further down in app.js. It is the single
   most-reached name in the file - 33 references - and it has no dependencies at all. Where it
   happened to be written is not an argument about where it belongs. */
'use strict';

const APP_VER = '2026.12.30.2';

const ERROR_BANNER = true;

const STORE_KEY = 'jabbity.v1';

const SVG_NS = 'http://www.w3.org/2000/svg';

/* PALETTE stood here - eight hues - and nothing read it. It was written for an app-wide
   colour cycle that refilled to a fixed list when the user's own list was empty; that
   mechanism is gone, and a cycle is now the rule record's `turn` textlist, which defaults to
   empty and is never refilled. Its colours survive in ONE place now, and it is not a palette:
   the shipped "In turn" style deals the first six (app/look.js).

   THIS SAID "two places" UNTIL THE SWEEP ASKED. The second was .mini-marker.swatch, a four-hue
   gradient in styles.css, and it was deleted in 2.187.0 for being a rule nothing has ever worn -
   so the sentence outlived the thing it described by a release. The question it left open,
   whether the cycle and the icon should share one list, went with the icon. */

/* the two a clean install starts with: the most recent marker, and every other marker */
const RECENT_COLOUR = '#e5484d';        // read by the shipped "The newest one" rule

/* THE APP-WIDE DEFAULT MARKER COLOUR IS SPELLED ONCE, AND NOT HERE. It is the rule record's
   own default, which is what every rule already falls to when it says nothing about colour;
   repeating the hex here made a second answer to a question the schema had already answered,
   and it was written out eight times across the app before this. */
const BASE_COLOUR = Jab.def('rule').fields.colour.default;

const SYMBOLS = Jab.vocab.SYMBOLS;

const EMOJI = Jab.vocab.EMOJI;

const THEMES = ['system', 'light', 'dark', 'bubblegum', 'terminal', 'ocean'];

const SHAPES = Jab.vocab.SHAPES;                 // IDEA-56

/* KEY_ACTIONS stood here - the seven single-key shortcuts, defined in the base because
   defaultSettings() read them at load time. The whole keyboard system went with app/keys.js in
   2.189.0, on Hu's ruling: this is a phone app. What KEPT its keys: Escape still closes what is
   open (app/gestures.js), Enter and Space still work the drawer handle (app/ladder.js), and
   Ctrl+Z / Ctrl+Y still undo and redo (app/undo.js) - those are conventions an external
   keyboard expects, not an interface of our own. */

/* THE BUDGET'S BOUNDS. applySettings reads them, and applySettings runs inside `let state =
   load()` - so a const declared after that point is still in its temporal dead zone when load()
   reaches it. It throws, load()'s catch marks the store unreadable, and the whole log is refused.
   That has bitten this project three times: mintId reading `state` from inside cleanEvents,
   sizeBounds read by sanitizeEntries, and HISTORY_DEFAULT read by cleanSavedViews. They live in
   the base now, which is the only place a thing read during boot can safely live. */
const STORAGE_MB_MIN = 1, STORAGE_MB_MAX = 500;


/* FORMS stood here - a second name for Jab.vocab.FORMS that nothing in app/ ever read.
   lib/record.rule.js reaches the vocab directly, which is the one answer. */

/* SELECTORS shared this line and nothing read it; STYLE_TYPES is read by app/look.js:366. */
const STYLE_TYPES = Jab.vocab.STYLE_TYPES;

const MAX_STYLES = Jab.limits.MAX_STYLES, MAX_RULES_LIB = Jab.limits.MAX_RULES;

const UNITS = Jab.vocab.UNITS;

const UNIT_MS = { minutes: 6e4, hours: 36e5, days: 864e5, weeks: 6048e5, months: 2592e6, years: 31536e6 };

const MAX_RECENTS = 5;

const HEX = Jab.vocab.HEX;

const SIZE_MIN = Jab.limits.SIZE_MIN, SIZE_MAX = Jab.limits.SIZE_MAX;

/* sizeBounds moved to app/look.js */
/* FEAT-37: the floor drops below the fit so the figure can be pulled back off the frame edge
   while a resize handle is being dragged - at a hard 1 the top handle had nowhere to go. */
/* WHAT HISTORY SHOWS WHEN NOTHING HAS BEEN CHOSEN, and the five-name sort's one surviving use:
   converting a saved view written before the rule was a whole object (O1). 'rung' was the app's
   own order, which is what sorting by the event date gives. Both live up here, above load(),
   because cleanSavedViews reads them and cleanSavedViews runs inside it - bound at their old
   homes they did not exist yet, so ANY store holding a saved view threw at boot and the whole log
   went unreadable. Measured: save one view, reload, 0 markers and storeUnreadable true; the same
   store without the view loads perfectly. A list, not a tree - nothing collapsed, because a
   record you are looking for should not be folded into a summary of its neighbours; window 0, so
   every record gets its own line whatever its group folds at; sum off, so a row prints what it is
   showing rather than a total nobody asked for. Same shape as the ladder's rule, so the same tool
   reads both. */
const HISTORY_DEFAULT = { key: 'event', dir: 'desc', group: 0, marker: 0, date: 0,
                          sum: 0, headers: 0, timeMode: 'stamp', rep: 'first' };

const HIST_SORT_KEY = { rung: 'event', time: 'event', label: 'marker', side: 'marker', group: 'group' };

const ZOOM_MIN = 0.5, ZOOM_MAX = 8;

const FIG_HEAD_Y = 17;        // the top of the head in figure units, from the person path

/* how much of the frame must stay inside the window at any zoom. Hu: the body could not be moved
   far enough from the edge of its view - at 40 units, a fifth of the figure's width, it never got
   close. 12 is about a marker across: the figure reaches the edge and a grabbable sliver remains,
   because a blank stage that persists across a reopen looks like lost data. */
const CAM_KEEP = 12;

/* Hu 2026-08-14: a tally value tops out at a thousand. */
const TALLY_MAX = Jab.limits.TALLY_MAX;

/* Hu 2026-08-15: taps closer together than this are shown as ONE summed line. It is a DISPLAY
   rule only - every tap stays its own event in the store. One variable, in one place, so the
   settings control that will drive it later has a single thing to write to; it used to be the
   literal 90 in three separate functions, which is exactly the drift that produced A34. */
let TALLY_WINDOW_S = Jab.limits.WINDOW_DEFAULT_S;

/* B4: the caps are still caps - but a cap that deletes your data in silence is a data-loss bug,
   so anything trimmed on load is reported instead of vanishing. */
const MAX_GROUPS = Jab.limits.MAX_GROUPS, MAX_ORDER = Jab.limits.MAX_ORDER;

/* Hu 2026-08-14: ten thousand events PER GROUP, and reaching it REFUSES the next one rather
   than dropping the oldest. BUG-50 was exactly that silent drop - a tap that erases an equal
   older event is the worst kind of loss, because the total does not move. The user is told how
   many are left and that a new group is how you carry on. */
const MAX_TALLY = Jab.limits.MAX_TALLY;

/* HOISTED DELIBERATELY. cleanEvents reads NO_MARKER_ID and cleanEvents runs inside `let state =
   load()`, so declaring these beside byId - below load's call site - put them in their temporal dead
   zone and load threw, which is precisely the fault stage 1 existed to kill. The stage 1 check
   caught it on the first run. Anything load() touches is declared before load(). */
/* THE "NO MARKER" SENTINEL. Hu, 16: an event can never have no marker, so a record whose marker
   was deleted and kept points here instead of at nothing. Every reader then resolves, nothing has to
   branch on null, and the orphan has a place to sit until it is attached or deleted.

   A CONSTANT, NOT AN ENTRY. Putting it in state.entries would have it drawn on the map, given a
   number, offered to circuits, exported and counted, and every one of those readers would need to
   remember to exclude it. It is resolved by byId and lives nowhere else. x and y are null so nothing
   that draws can reach it; created is the lowest date there is and seq is below zero, which is Hu's
   "lowest id, lowest create date, lowest reference" - though what actually pins it to the top of the
   ladder is an explicit rule rather than a hope about sort order. */
const NO_MARKER_ID = 'm-none';

const NO_MARKER = {
  id: NO_MARKER_ID, created: '0000-01-01T00:00:00.000Z', side: 'front',
  x: null, y: null, label: 'No marker', note: '', look: null, size: null,
  seq: -1, pin: null, gid: null, archived: false, orphan: true
};

const isOrphanEvent = v => !v || !v.mid || v.mid === NO_MARKER_ID;

/* C1: the store carries a version now. A store written by a NEWER build is refused rather
   than silently coerced back into the old shape and re-saved lossily - which is what would
   happen otherwise, because a prebuilt edition can share an origin with this one. */
/* 6 (the style system): appearance left the three layers entirely. STYLES and RULES are records
   of their own beside groups and markers; a group and a marker each carry ONE reference. Every
   app-wide look setting, the group's five style fields and the marker's look override are gone.
   An older build would find no appearance at all, so it must refuse this store outright.
   5: one new-group template. 4: the flattened group layer. */
// Older clients must refuse stores with optional decimal quantities. Readers
// can still migrate schema 12 and schema 13 without guessing amounts.
// 16 preserves explicit recording choices and changes to future intervals.
const SCHEMA = 16;
const acceptsStoreVersion = n => n === SCHEMA || n === 15 || n === 14 || n === 13 || n === 12;

const SITE_NAME = 'Site';

let trimNotes = [];

function noteTrim(what) { if (!trimNotes.includes(what)) trimNotes.push(what); }

/* FEAT-23: the FIGURE box - the fixed coordinate system every stored marker is a percentage
   of. The camera window (the svg viewBox) is fitted to the element's real shape by
   fitStage(); the figure box itself never changes, so a marker means the same place on the
   body whatever screen it is shown on. */
const FIG_W = 200, FIG_H = 476;

/* size 1..100 -> marker radius in viewBox units */
const radiusFor = size => 2 + clamp(size, SIZE_MIN, SIZE_MAX) * 0.16;

/* A marker disc can be any colour — a palette entry, a theme colour, or one the user picked —
   so the glyph on it cannot use a fixed theme variable. Picking whichever of white or black
   contrasts better is worst-case 4.58:1: the two curves cross at luminance 0.179, where both
   give (0.179 + 0.05) / 0.05. That clears WCAG AA against every possible disc colour — but only
   with TRUE black; a near-black like #101418 drops the guarantee to 4.31, which is why this is
   #000000 and not a softer shade. */
function textOn(hex) {
  if (!HEX.test(hex || '')) return '#ffffff';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) > 0.179 ? '#000000' : '#ffffff';
}

function clamp(n, lo, hi) { return Math.min(Math.max(n, lo), hi); }
