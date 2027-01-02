/* ---------- THE LOOK RESOLVER ----------
   What a marker LOOKS LIKE, and whether it is drawn at all. One walk down the style a marker is
   governed by, through the rules that style holds, producing the face the body map paints - plus
   the three questions everything else asks about that answer: is it hidden, why, and how big.

   THE THIRD MODULE, and a MIDDLE layer rather than a leaf or a consumer. Measured before cutting:
   the tight set of nine reached OUT to 14 names, and pulling the rule and style READERS in with
   it - styleById, ruleById, rulesOf, defaultStyle, paintRule - brought that DOWN to 12 while
   raising what depends on it from 18 to 40. A boundary that gets cheaper as it gets bigger is a
   boundary in the right place.

   IT LOADS BEFORE app.js, for one specific reason: sanitizeEntries calls sizeBounds while the
   store is being read, inside `let state = load()`. That is the fault that lost a log this week -
   sizeBounds was bound two thirds of the way down app.js and did not exist yet - and it is why
   the boot-reach guard had to learn to see ARROW consts before this move could be trusted. It
   could not: it followed `function` declarations only, and sizeBounds is `const sizeBounds = e =>`.

   It reads `state` through styleById and ruleById. That is a read of a global, which works, and
   is also why these are files rather than modules until the store gets an owner. */
'use strict';

/* THE BOUNDS THIS MARKER'S OWN NUMBER MAY TAKE, which depend on the mode it is in. It lives up
   here, with the limits it reads, because sanitizeEntries calls it - and sanitizeEntries runs
   inside load(), at `let state = load()`. Bound where it used to be, two thirds of the way down
   the file, it did not exist yet at that moment: every store holding a marker with a size of its
   own threw ReferenceError, load() caught it, set storeUnreadable, and handed back a clean
   default. Measured: tick "own size" on one marker, reload, and the app shows 0 markers over a
   6,061-character store that is still perfectly intact on disk. Ticking that one box lost the
   whole log at the next boot, with nothing on screen but "your saved data could not be read".
   The third fault of this exact shape in this project; auditBootOrder is the guard against a
   fourth. */
const sizeBounds = e => (e && e.sizeMode === 'dynamic')
  ? { min: Jab.limits.SIZE_FACTOR_MIN, max: Jab.limits.SIZE_FACTOR_MAX }
  : { min: SIZE_MIN, max: SIZE_MAX };

/* WHY this marker is not on the body map, in the words a reader needs - and '' when it IS on
   the map. app, then group, then marker, then the rules: the FIRST level that does not say
   'auto' decides, and no level beneath it is consulted at all, which is what makes the answer
   monotonic - more hiding above can never reveal something.

   This is the ONE walk. visibleOf is defined below as "there is no reason", so the two can
   never disagree: they were separate functions for a day and drifted within it, because this
   one mirrored only the 'hidden' half and named a reason against markers the other was
   forcing visible. The level named is also the level to go and change, which is why the order
   is the cascade's own rather than most-specific-first. */
/* lookIn is a look the CALLER has already resolved. mapEntries had to have one anyway and asked
   this first, so the same resolveLook ran twice per marker with byte-identical arguments on
   adjacent lines - the one question, asked twice, in the hottest loop the app has. Measured after
   the index landed: mapEntries still cost 12 ms for 200 markers, and that was why. */
/* DOES A RULE HIDE THIS MARKER? ONE ANSWER, asked by the map and by every surface that reports
   why a marker is not on it. There were two, and they disagreed in both directions.

   A6 IS CARRIED HERE, where both callers get it: no AGE or POSITION rule hides a TALLY marker,
   because a tally is a permanent control rather than a record that ages out - but a rule aimed at
   it deliberately (archived, or every marker in its own style) is a choice, and the map honours
   it. mapEntries applied that carve-out AFTER asking visibleOf, so at the default reveal setting
   hiddenWhy had already said 'a rule' and the marker was dropped before the carve-out ever ran.
   A6 was dead at 'auto' and only worked under a force. It works everywhere now. */
// Sample markers have isolated context. Never temporarily add fake markers to real data.
const sampleContext = Symbol('sample');
const lookGroup = e => e && e[sampleContext] ? e[sampleContext].group : groupOf(e);
function suppressesNumber(e) {
  if (!e[sampleContext]) return numberSuppressed(e);
  const g = lookGroup(e);
  return !!(g && g.type !== 'tally' && g.suppress && g.suppress.number);
}
function ruleHides(e, lookE) {
  if (!lookE || lookE.form !== 'hidden') return false;
  const sel = (lookE.rule && lookE.rule.selector) || {};
  const ageOrPos = ['older', 'within', 'first', 'last', 'firstn', 'pastn', 'everynth']
    .includes(sel.type);
  return !(ageOrPos && lookGroup(e)?.type === 'tally');
}

function hiddenWhy(e, ix, lookIn) {
  if (!e) return '';
  /* THE FIRST LEVEL THAT DOES NOT SAY "as below" DECIDES, and nothing beneath it is consulted -
     the Settings panel says exactly that about the three levels. A HIDE at that level is the
     answer. A FORCE is NOT an answer: it settles the three levels and hands the question on,
     because the line below has always said the rules are the last word.
     It used to `return ''` on each of the three forces, above the rules check, so with any force
     set a marker a rule hid reported "not hidden" - the CSV's Hidden column went blank on its row
     and on every one of its record rows, and Export -> hidden markers -> "Leave them out" KEPT
     it, since that option filters on the Hidden text being non-empty. The user asked for a report
     without the markers they cannot see and got them. */
  const app = state.settings.reveal;
  const g = lookGroup(e);
  const said = app !== 'auto' ? ['the app', app]
    : (g && g.visible !== 'auto') ? ['its medication', g.visible]
    : (e.visible !== 'auto') ? ['this marker', e.visible]
    : null;
  if (said && said[1] === 'hidden') return said[0];
  /* the rules are the last word, and only ON the map: off it a hidden rule is SKIPPED and the
     next matching rule supplies the look, which is why this asks the map's resolution */
  const f = lookIn || resolveLook(e, undefined, undefined, undefined, ix);
  if (ruleHides(e, f)) return 'a rule';
  return f.fade >= 100 ? '100% fade' : '';
}

/* IS THIS MARKER DRAWN ON THE BODY MAP? The same walk, read as a yes or no. */
function visibleOf(e, ix, lookIn) { return !hiddenWhy(e, ix, lookIn); }

const styleById = sid => state.styles.find(s => s.sid === sid) || null;

const ruleById = rid => state.rules.find(r => r.rid === rid) || null;

/* Own style, group style, compatible default, then the floor if none fit. */
function styleFor(e) {
  const own = e && e.styleId ? styleById(e.styleId) : null;
  if (own) return own;
  const g = lookGroup(e);                       // asked once, not twice in one expression
  return (g && g.styleId && styleById(g.styleId)) || defaultStyle(g?.type);
}

/* the rules a style actually holds, in order, top first. A listed id that no longer resolves is
   skipped rather than nulled - a hole in the list would make every reader test for one. */
function rulesOf(st) {
  if (!st) return [];
  return st.rules.map(ruleById).filter(Boolean);
}

/* An explicit style stays in place even when someone narrows its fits. Inheriting a
   default or creating a new group must choose from compatible styles only. If the user
   has removed all compatible styles, the built-in floor still draws the marker. */
function defaultStyle(type) {
  const fits = st => !type || fitsType(st, type);
  return state.styles.find(st => st.inCycle && fits(st))
    || state.styles.find(st => st.sid === TYPE_DEFAULT_SID[type] && fits(st))
    || state.styles.find(fits) || null;
}

/* DOES THIS RULE TAKE THIS MARKER? pos is the marker's position in its OWN group (1 is what that
   group's type and ordering say it is) and n is how many live markers that group holds.
ix is THE PER-RENDER INDEX, threaded down from whichever render built it, and every
   signature on this chain widens by exactly that one optional argument. Absent, each function
   walks the whole record list as it always did - so a call site nobody threaded is SLOW rather
   than WRONG, and the rows that count whole-list walks per render are what stop slow going
   unnoticed. */
function matchRule(rule, e, pos, n, ix) {
  if (!rule || !e) return false;
  const sel = rule.selector || {};
  const k = sel.n || 1;
  switch (sel.type) {
    case 'every':    return true;
    /* the position is what a turn rule DEALS BY, so a marker that holds none cannot take one:
       at pos 0 the deal was cycle(list, -1), which wraps to the LAST face - not the resting
       one, not the first, the last. The old resolver denied the sequence to exactly these
       markers on purpose, and the floor is what they fall to. */
    case 'turn':     return pos > 0;
    /* pos 0 means the marker holds no position - an archived one, a tally member. A
       positional selector must not take it: "the newest one" said of something that is not in
       the running painted every archived marker in the group the newest-marker colour. */
    case 'first':    return pos === 1;
    case 'last':     return pos > 0 && pos === n;
    case 'firstn':   return pos >= 1 && pos <= k;
    case 'pastn':    return pos > k;
    case 'everynth': return pos > 0 && pos % k === 0;
    case 'archived': return !!e.archived;
    /* THE TWO SELECTORS THAT ASK A MARKER'S DATE, and therefore the whole reason the index
       exists: measured at 200 markers and 8000 records, one age rule made renderStage walk the
       record list 800 times for 6.4 million comparisons. */
    case 'older':    return (Date.now() - reportedAt(e, ix)) > k * (UNIT_MS[sel.unit] || UNIT_MS.days);
    case 'within':   return (Date.now() - reportedAt(e, ix)) <= k * (UNIT_MS[sel.unit] || UNIT_MS.days);
    case 'nextdue': {
      const g = lookGroup(e);
      if (e[sampleContext]) return e[sampleContext].next;
      const nx = g && g.rotation ? nextInSet(g) : null;
      return !!nx && nx.id === e.id;
    }
    case 'lastused': {
      const g = lookGroup(e);
      if (e[sampleContext]) return e[sampleContext].last;
      return !!(g && g.rotation && g.rotation.lastId === e.id);
    }
    default: return false;
  }
}

/* one rule, painted onto one marker. A "turn" rule hands its list out by position; every other
   rule paints the single face it holds. */
function paintRule(rule, e, pos, ix) {
  const turning = rule.selector && rule.selector.type === 'turn' && (rule.turn || []).length;
  const face = turning ? cycle(rule.turn, pos - 1) : null;
  const out = {
    form: rule.form,
    colour: (turning && rule.form === 'shape' && HEX.test(face)) ? face : rule.colour,
    shape: rule.shape,
    /* the RULE's size. sizeOf is what folds a marker's own opinion in - dynamic needs the
       rule's number to be a factor OF, so this must stay the rule's own. */
    size: rule.size,
    fade: rule.fade,
    anno: rule.anno,
    rule: rule
  };
  const glyph = turning && typeof face === 'string' ? face.trim() : '';
  if (rule.form === 'symbol') out.glyph = glyph || rule.symbol.trim() || SYMBOLS[0];
  else if (rule.form === 'picture') out.glyph = glyph || rule.picture.trim() || EMOJI[0];
  if (rule.anno && rule.anno.number !== 'off') {
    out.num = e[sampleContext] ? e[sampleContext].num : numberOf(e, pos, ix);
  }
  return out;
}

/* offMap: the ladder, History and Reports never hide and never fade, so a rule whose form is
   hidden is SKIPPED there and the next matching rule supplies the look. Without it a hidden
   marker had no appearance at all off the map - a blank where its face belongs - because
   hiding is the one thing those surfaces are not allowed to do. */
function resolveLook(e, rungIn, offMap, nIn, ix) {
  const st = styleFor(e);
  // Archived and tally markers have no place in a series, even when a preview passes a rung.
  const pos = (e.archived || lookGroup(e)?.type === 'tally') ? 0
    : e[sampleContext] ? rungIn : markerPos(e, rungIn);
  /* nIn is to the count what rungIn is to the position: a marker outside the slot map - a
     preview, a sample - is not in state.entries, so groupCount floors at 1 and a `last` rule
     matches its FIRST marker. The caller drawing the fiction is the only thing that knows how
     many markers it is pretending to have. */
  const n = Number.isFinite(nIn) ? nIn : groupCount(e);
  for (const rule of rulesOf(st)) {
    if (offMap && rule.form === 'hidden') continue;
    if (!matchRule(rule, e, pos, n, ix)) continue;
    // A tally is a permanent control. If an age-based hide rule cannot hide it,
    // continue to the next rule for an actual face instead of painting a hidden form.
    if (rule.form === 'hidden' && !ruleHides(e, { form: rule.form, rule })) continue;
    return paintRule(rule, e, pos, ix);
  }
  return paintRule(FLOOR_RULE, e, pos, ix);
}

/* faceFor kept its name and its callers. The rule argument the old chain needed is gone - the
   rules ARE the style now - but the RUNG is still meaningful: a marker outside the slot map (a
   preview, an archived marker) has no position of its own, and its caller is the only thing
   that knows which one to pretend. */
function faceFor(e, rung, offMap, nIn, ix) { return resolveLook(e, rung, offMap, nIn, ix); }

const sizeOf = (e, f, ix) => {
  const base = (f || resolveLook(e, undefined, undefined, undefined, ix)).size;
  if (e.size === null || e.size === undefined) return base;
  /* DYNAMIC is a factor, not a size: 150 means half again as big as whatever the winning rule
     gives, so it stays half again as big when the style changes. A fixed number would quietly
     stop meaning that the moment the rule moved. */
  if (e.sizeMode === 'dynamic') {
    return clamp(Math.round(base * (e.size / 100)), SIZE_MIN, SIZE_MAX);
  }
  return e.size;
};

/* ---------- WHAT A STYLE IS ----------
   The style and rule RECORDS themselves: the floor beneath every style, what ships with a fresh
   install, how a new style or rule is made, which style a new group is handed, and the colour a
   group is tinted with.

   IT MERGED INTO THE RESOLVER RATHER THAN BECOMING ITS OWN FILE, and the measurement is the whole
   argument. The two reach into each other in BOTH directions: groupTint and nextCycleStyleId call
   styleById, rulesOf and defaultStyle, while resolveLook falls back to FLOOR_RULE. FOUR crossings,
   both ways, between ninety lines and two hundred. A boundary is only worth drawing where the
   crossings are few, and here drawing one would have filed four crossings rather than removing
   them.

   THIS PARAGRAPH SAID FIVE, AND NAMED matchRule ASKING isPositional AS THE FIFTH. It did not:
   isPositional was called by nothing in the program at all, which a sweep for unreferenced
   declarations turned up long after this file was written, and it has since been deleted. The
   merge still stands - four crossings running both ways is the same argument - but the count was
   wrong, and a file header that states something false about its own file is worse than no
   header. Corrected rather than quietly adjusted, because the number was load-bearing.

   IT IS NOT app/styles.js, which is the style PAGE - the library list and the cards that edit
   these records. What a style IS and how a style is EDITED are different questions, and the page
   loads after the store while this has to be available to anything that resolves an appearance.

   A CORRECTION WORTH KEEPING: this was very nearly filed by a grep count. `ensureStyles` appears
   in app/store.js, which would have made it a boot-time reader and forced it below the store -
   but the occurrence is a COMMENT. Its four real call sites are all in app.js. Reading the count
   rather than the code is the same fault this project keeps finding in its own guards. */

/* THE FLOOR. Beneath every style sits this one rule: every marker, the default appearance,
   visible. It is in no style's list, cannot be edited and cannot be deleted, and it is what makes
   "a marker always has a look" true by construction rather than by every reader remembering to
   check. It is also what shows through when somebody deletes every rule they can see. */
const FLOOR_RULE = Object.freeze(Jab.clean('rule', {
  rid: '__floor', name: 'Default', form: 'shape', shape: 'circle',
  colour: BASE_COLOUR, size: 50, fade: 0,
  selector: { type: 'every', n: 1, unit: 'days' },
  anno: { caption: 'none', captionAt: 'below', stamp: 'none', stampAt: 'above', number: 'on', quantity: 'off' }
}));

/* THE TINT INDEX, and the same idea as the record index: an answer that depends on the GROUP,
   asked once per ROW. MEASURED after the record index landed - renderHistory was still 652 ms at
   200 markers and 8,000 records, and none of it was a record scan. It made 40,200 style lookups
   for 8,000 rows, five per row, and four of those five were groupTint: the idiom
       if (groupTint(g)) el.style.setProperty('--gcol', groupTint(g));
   calls it once to TEST and again to USE, and the row builder carries it twice. A log has a
   handful of groups and the answer depends on nothing else.
   Built per render and thrown away with it, for R2's reason: there is no invalidation to
   forget, so it cannot go stale behind a style edit. */
function tintIndex() {
  const by = new Map();
  for (const g of state.groups) by.set(g.gid, groupTint(g));
  return by;
}

/* Prefer the first catch-all rule to colour a group. Rules beneath it
   cannot win, so moving one of those must not recolour the group chip. */
function groupTint(g) {
  if (!g) return '';
  const rs = rulesOf(styleById(g.styleId) || defaultStyle(g.type)).filter(x => x.form !== 'hidden');
  const r = rs.find(x => x.selector.type === 'every') || rs[rs.length - 1] || FLOOR_RULE;
  /* only a TURN rule deals its list, and only a shape deals colours from it - paintRule gates
     on both, so a chip reading a stale list under any other selector shows a colour the map
     never paints. The same fault lookText was carrying. */
  const deals = (r.selector || {}).type === 'turn' && r.form === 'shape';
  const first = deals && (r.turn || [])[0];
  return first && HEX.test(first) ? first : r.colour;
}

/* which style a new group is handed: the next one flagged into the cycle that no group or marker
   is using yet, else the first flagged one, else the default. Visible, unlike the old round-robin
   cursor - the list is in front of you and its order is yours to change. */
/* DOES THIS STYLE FIT THIS GROUP TYPE? Empty fits means open to all - the state every style
   written before the field was in. */
const fitsType = (st, type) => !st || !Array.isArray(st.fits) || !st.fits.length
  || st.fits.includes(type);

/* the shipped per-type defaults (Hu, 2026-08-26): what a new group of each type is born
   wearing when the cycle pool has nothing fitting to offer. Names, not a rule of their own -
   if the user deletes one, the dealing falls through to defaultStyle like before. */
const TYPE_DEFAULT_SID = { series: 's-numbered', circuit: 's-nextup',
                           countdown: 's-course', tally: 's-badge' };

function nextCycleStyleId(type) {
  /* THE LIST, FILTERED - which is what every screen showing styles already draws, so the order a
     new group takes them in is the order you are reading. It used to sort on a stored `order`
     that only the inCycle checkbox ever wrote.
     FILTERED BY FIT NOW TOO (Hu): a circuit is dealt a circuit style, not whatever the pool
     holds - a style carrying nextdue rules was silently dead on every other type. */
  const pool = state.styles.filter(s => s.inCycle && fitsType(s, type));
  if (!pool.length) return defaultStyle(type)?.sid || null;
  const used = new Set(state.groups.map(g => g.styleId).concat(state.entries.map(e => e.styleId)));
  return (pool.find(s => !used.has(s.sid)) || pool[0]).sid;
}

/* Shipped styles and their rules are ordinary editable records. */
function shippedStyles() {
  const mk = (rid, name, sel, over) => Object.assign(
    Jab.clean('rule', { rid: rid, name: name, selector: sel }), over || {});
  const every = { type: 'every', n: 1, unit: 'days' };
  const rules = [
    mk('r-base', 'Every marker', every, { colour: BASE_COLOUR }),
    mk('r-newest', 'The newest one', { type: 'first', n: 1, unit: 'days' }, { colour: RECENT_COLOUR }),
    mk('r-plain', 'Plain', every, { colour: BASE_COLOUR,
        anno: Jab.clean('anno', { number: 'off' }) }),
    mk('r-turn', 'In turn', { type: 'turn', n: 1, unit: 'days' },
       { turn: ['#e5484d', '#f5a524', '#17a34a', '#4f7cff', '#9a5cf5', '#14b8a6'] }),
    mk('r-old', 'Older than a month', { type: 'older', n: 30, unit: 'days' },
       { colour: '#8b8f98', fade: 40 }),

    /* THE PER-TYPE SET (Hu, 2026-08-26): three style choices per group type, from rules that
       already speak each type's own question - recency for a series, the ring's two ends for a
       circuit, the course for a countdown, presence for a tally. Palette discipline: the accent
       family and the grey the shipped set already uses, nothing new. */
    // series - the fading trail's two steps
    mk('r-old7', 'A week on', { type: 'older', n: 7, unit: 'days' },
       { colour: BASE_COLOUR, fade: 40 }),
    mk('r-old70', 'A month gone', { type: 'older', n: 30, unit: 'days' },
       { colour: '#8b8f98', fade: 70 }),
    // circuit - the ring's two ends, and the quiet body
    mk('r-next-up', 'The next site', { type: 'nextdue', n: 1, unit: 'days' },
       { colour: BASE_COLOUR, size: 80 }),
    mk('r-last-hatch', 'The last site', { type: 'lastused', n: 1, unit: 'days' },
       { colour: '#8b8f98', shape: 'hatch' }),
    mk('r-site-quiet', 'Every site, quietly', every,
       { colour: BASE_COLOUR, shape: 'ring', size: 35, fade: 25 }),
    mk('r-next-green', 'Next in green', { type: 'nextdue', n: 1, unit: 'days' },
       { colour: '#17a34a', size: 70 }),
    mk('r-last-amber', 'Last in amber', { type: 'lastused', n: 1, unit: 'days' },
       { colour: '#f5a524' }),
    mk('r-disc-grey', 'Grey discs', every, { colour: '#8b8f98' }),
    // countdown - the latest stretch of the course, and what is already behind you
    mk('r-first5', 'The latest five', { type: 'firstn', n: 5, unit: 'days' },
       { colour: '#f5a524' }),
    mk('r-dim1', 'Yesterday dims', { type: 'older', n: 1, unit: 'days' },
       { colour: BASE_COLOUR, fade: 50 }),
    // tally - one bold spot, its staleness, and a dot
    mk('r-badge', 'One bold spot', every,
       { colour: BASE_COLOUR, size: 80, anno: Jab.clean('anno', { number: 'off' }) }),
    mk('r-day-bright', 'Used today', { type: 'within', n: 1, unit: 'days' },
       { colour: BASE_COLOUR, size: 80, anno: Jab.clean('anno', { number: 'off' }) }),
    mk('r-stale', 'Three days idle', { type: 'older', n: 3, unit: 'days' },
       { colour: BASE_COLOUR, size: 80, fade: 60, anno: Jab.clean('anno', { number: 'off' }) }),
    mk('r-dot', 'A small dot', every,
       { colour: '#8b8f98', shape: 'ring', size: 25, anno: Jab.clean('anno', { number: 'off' }) }),

    /* THE SHAPE AND SYMBOL PAIR PER TYPE (Hu, 2026-08-26): two more choices each, drawn from the
       forms the rule system already holds - shapes tell markers apart in greyscale and under
       colour-blindness, symbols read at a glance. Same palette discipline as the first set. */
    // series
    mk('r-dia-new', 'The newest diamond', { type: 'first', n: 1, unit: 'days' },
       { colour: RECENT_COLOUR, shape: 'diamond' }),
    mk('r-dia', 'Blue diamonds', every, { colour: BASE_COLOUR, shape: 'diamond' }),
    mk('r-star-new', 'The newest star', { type: 'first', n: 1, unit: 'days' },
       { colour: RECENT_COLOUR, form: 'symbol', symbol: '\u2605' }),
    mk('r-star', 'Blue stars', every, { colour: BASE_COLOUR, form: 'symbol', symbol: '\u2605' }),
    // circuit
    mk('r-next-tri', 'The next site, a triangle', { type: 'nextdue', n: 1, unit: 'days' },
       { colour: BASE_COLOUR, shape: 'triangle', size: 80 }),
    mk('r-last-sq', 'The last site, a square', { type: 'lastused', n: 1, unit: 'days' },
       { colour: '#8b8f98', shape: 'square' }),
    mk('r-site-dia', 'Every site, a small diamond', every,
       { colour: BASE_COLOUR, shape: 'diamond', size: 35, fade: 25 }),
    mk('r-next-star', 'The next site, a star', { type: 'nextdue', n: 1, unit: 'days' },
       { colour: BASE_COLOUR, form: 'symbol', symbol: '\u2605', size: 80 }),
    mk('r-last-moon', 'The last site, a moon', { type: 'lastused', n: 1, unit: 'days' },
       { colour: '#8b8f98', form: 'symbol', symbol: '\u263e' }),
    mk('r-site-disc', 'Every site, a small disc', every,
       { colour: BASE_COLOUR, form: 'symbol', symbol: '\u25cf', size: 35, fade: 25 }),
    // countdown
    mk('r-sq-new', 'The newest square', { type: 'first', n: 1, unit: 'days' },
       { colour: RECENT_COLOUR, shape: 'square' }),
    mk('r-sq', 'Blue squares', every, { colour: BASE_COLOUR, shape: 'square' }),
    mk('r-cross-dim', 'Yesterday\u2019s crosses dim', { type: 'older', n: 1, unit: 'days' },
       { colour: BASE_COLOUR, fade: 50, form: 'symbol', symbol: '\u271a' }),
    mk('r-cross', 'Blue crosses', every, { colour: BASE_COLOUR, form: 'symbol', symbol: '\u271a' }),
    // tally
    mk('r-heart', 'One bold heart', every,
       { colour: BASE_COLOUR, form: 'symbol', symbol: '\u2665', size: 80,
         anno: Jab.clean('anno', { number: 'off' }) }),
    mk('r-dia-badge', 'One bold diamond', every,
       { colour: BASE_COLOUR, shape: 'diamond', size: 80,
         anno: Jab.clean('anno', { number: 'off' }) })
  ];
  const st = (sid, name, type, list, inCycle, fits) =>
    Jab.clean('style', { sid: sid, name: name, type: type, rules: list, inCycle: !!inCycle,
                         fits: fits || [] });
  /* the ORDER of this array is the order of the list and therefore of the cycle pool - there is
     no number to keep in step with it any more.
     THREE CHOICES PER TYPE (Hu, 2026-08-26), each type's first choice flagged into the cycle so
     a new group of that type is born wearing it. Six colours and Plain stay OPEN - they answer
     no type's particular question, which is exactly what open is for. Fading stays open too:
     Fading trail is its series-fitted sibling with the week step added, not a replacement. */
  const styles = [
    st('s-numbered', 'Numbered', 'set', ['r-newest', 'r-base'], true, ['series']),
    st('s-trail', 'Fading trail', 'set', ['r-newest', 'r-old70', 'r-old7', 'r-base'], false, ['series']),
    st('s-turning', 'Six colours', 'set', ['r-turn'], false),
    st('s-fading', 'Fading', 'set', ['r-old', 'r-base'], false),
    st('s-nextup', 'Next up', 'set', ['r-next-up', 'r-last-hatch', 'r-site-quiet'], true, ['circuit']),
    st('s-traffic', 'Traffic', 'set', ['r-next-green', 'r-last-amber', 'r-disc-grey'], false, ['circuit']),
    st('s-quietring', 'Quiet ring', 'set', ['r-site-quiet'], false, ['circuit']),
    st('s-course', 'Course', 'set', ['r-base'], true, ['countdown']),
    st('s-closing', 'Closing stages', 'set', ['r-first5', 'r-base'], false, ['countdown']),
    st('s-donedim', 'Done and dimmed', 'set', ['r-dim1', 'r-base'], false, ['countdown']),
    st('s-badge', 'Badge', 'single', ['r-badge'], true, ['tally']),
    st('s-stale', 'Gone stale', 'set', ['r-day-bright', 'r-stale'], false, ['tally']),
    st('s-dot', 'Small dot', 'single', ['r-dot'], false, ['tally']),
    st('s-diamonds', 'Diamonds', 'set', ['r-dia-new', 'r-dia'], false, ['series']),
    st('s-stars', 'Stars', 'set', ['r-star-new', 'r-star'], false, ['series']),
    st('s-shapedring', 'Shaped ring', 'set', ['r-next-tri', 'r-last-sq', 'r-site-dia'], false, ['circuit']),
    st('s-waypoints', 'Waypoints', 'set', ['r-next-star', 'r-last-moon', 'r-site-disc'], false, ['circuit']),
    st('s-squares', 'Square count', 'set', ['r-sq-new', 'r-sq'], false, ['countdown']),
    st('s-crosses', 'Crosses', 'set', ['r-cross-dim', 'r-cross'], false, ['countdown']),
    st('s-heart', 'Heart badge', 'single', ['r-heart'], false, ['tally']),
    st('s-diabadge', 'Diamond badge', 'single', ['r-dia-badge'], false, ['tally']),
    st('s-plain', 'Plain', 'single', ['r-plain'], false)
  ];
  return { styles, rules };
}

// Seed a fresh library only. Replaying old migrations at every save or boot
// resurrected deleted styles, reverted edits to matching colours, and could
// grow a full library past the cap that the next load enforces.
function ensureStyles() {
  if (state.styles.length) return;
  const ship = shippedStyles();
  const known = new Set(state.rules.map(r => r.rid));
  for (const st of ship.styles) {
    if (state.styles.length >= MAX_STYLES) break;
    const needed = st.rules.filter(id => !known.has(id));
    if (state.rules.length + needed.length > MAX_RULES_LIB) continue;
    for (const rid of needed) {
      state.rules.push(ship.rules.find(rule => rule.rid === rid));
      known.add(rid);
    }
    state.styles.push(st);
  }
  // A partial restore may supply a full rule library without a style list.
  if (!state.styles.length) newStyle('Default', 'single');
}

function newRule(name, sel) {
  if (state.rules.length >= MAX_RULES_LIB) { toast('That is the most rules you can keep (' + MAX_RULES_LIB + ')'); return null; }
  const r = Jab.clean('rule', { rid: 'r-' + Math.random().toString(36).slice(2, 9),
    /* one name, one rule - and the button carries a canned name, so a collision walks past it
       rather than refusing. Two presses of the rule button used to make two "New rule"s. */
    name: freeNameIn(state.rules, 'rid', name || 'rule') });
  if (sel) r.selector = Jab.clean('selector', Object.assign({}, r.selector, { type: sel }));
  state.rules.push(r);
  return r;
}

function newStyle(name, type) {
  if (state.styles.length >= MAX_STYLES) { toast('That is the most styles you can keep (' + MAX_STYLES + ')'); return null; }
  const st = Jab.clean('style', {
    sid: 's-' + Math.random().toString(36).slice(2, 9),
    /* as newRule: the two "+ New style" buttons both carry "New style", so the second press
       walks to a free name instead of making a twin or doing nothing at all */
    name: freeNameIn(state.styles, 'sid', name || 'style'),
    type: STYLE_TYPES.includes(type) ? type : 'single', rules: []
  });
  state.styles.push(st);
  return st;
}

/* the selectors that read a marker's POSITION in its group. A single style may not use them -
   its whole claim is that every marker looks the same, and a positional rule breaks that claim
   on the map while the card's sample goes on showing three identical markers.

   IT HAS ONE CALLER AND HAD ONE ALL ALONG: app/styles.js, the rl-selector change handler, which
   refuses a positional type for a rule any SINGLE style lists. It was deleted anyway - the
   hygiene pass that removed eight unreferenced names took this one with them, and it had a
   reader in the same tree at the same commit. isPositional, the predicate that stood beside it,
   really did have none and stays gone.
   The sweep that missed it asks one direction only: which DECLARATION has no reference. Nothing
   asked the reverse - which reference has no declaration - so the call site went on standing
   over a hole for four commits. That row exists now, and it is what makes this safe to keep.

   `every` is NOT in the list, and matchRule is why: `case 'every': return true` matches every
   marker, so it cannot make one differ from another. The six below can. */
const POSITIONAL = ['first', 'last', 'firstn', 'pastn', 'everynth', 'turn'];

/* ---------- WHAT A MARKER SAYS ----------
   The caption and stamp lines drawn around a marker, the lines of text on the marker itself, and
   the explanation of why it looks the way it does.

   THESE READ THE RESOLVER, WHICH IS WHY THEY ARE HERE AND THE NUMBERING IS NOT. All three call
   `resolveLook`, and `explainLook` also asks `styleFor`, `styleById` and `FLOOR_RULE` so it can
   name which rule won and whether the floor showed through. They are the resolver's output turned
   into words.

   THEY CAME OUT OF THE SAME BANNER AS THE NUMBERING AND WENT SOMEWHERE ELSE. app.js filed ten
   declarations under THE RESOLVER; seven were position and number and belong with the marker
   model, three are text and belong with the look. Cutting the banner as one file would have put a
   cache in one module and the line that clears it in another - which is what it already was. */

// Quantities use the last record at this site, including a deliberately blank
// measurement. Never search backwards for a value or substitute a default.
// Use the last appended record when timestamps tie, just like the quick editor.
function markerAmountText(e, ix) {
  if (e[sampleContext]) return e[sampleContext].amount;
  let last;
  if (ix) {
    const records = eventsOfMarker(e.id, ix);
    const at = ix.latest.get(e.id);
    for (let i = records.length - 1; i >= 0; i--) {
      if (Date.parse(records[i].at) === at) { last = records[i]; break; }
    }
  } else last = markerEditRecord(e.id);
  const q = recordedQuantity(last, lookGroup(e));
  return q ? quantityText(q) : '—';
}

function markerAmountAt(f, e) {
  const at = f?.anno?.quantity;
  if (!at || at === 'off' || lookGroup(e)?.suppress?.quantity) return 'off';
  return at === 'on' && f.form !== 'shape' ? 'below' : at;
}

function markerNumberAt(f, e) {
  const at = suppressesNumber(e) ? 'off' : numberAt(f);
  // A number and amount can both be enabled. Keep the number visible
  // above the face if the amount occupies its centre.
  return at === 'on' && markerAmountAt(f, e) === 'on' ? 'above' : at;
}

/* WHAT THIS RULE WRITES AROUND THE MARKER. The anno part has held caption/stamp/number since
   the model landed and nothing read them - three selects that changed the store and nothing
   else. The app-wide showLabel/showDate/showTime remain underneath as a floor for a rule that
   asks for nothing, so no existing map changes on its own; Stage 3 retires them along with the
   group's suppressors, where the whole cascade is built at once.
   Stacking, per the plan: whatever DEFAULTS to a slot comes first in it, then the other, then
   the number - above reads date/time then number, below reads caption then number. */
function annoLines(f, e, isoIn, floorCaption) {
  const a = (f && f.anno) || {};
  const above = [], below = [];
  const g = lookGroup(e);
  /* THE GROUP MAY ONLY TAKE AWAY. Applied HERE, at the one place the rule's offer is turned
     into text, so subtraction is all it can ever do - a suppressor cannot reach back and add
     something no rule asked for, whatever a later reader of the group might try. */
  const sup = (g && g.suppress) || {};
  /* the app-wide label is a caption too, so it goes through the caption SLOT rather than being
     appended after the fact - tacked on the end it landed under the number, and the plan's
     order for the below slot is caption then number. */
  const cap = sup.caption ? ''
            : a.caption === 'marker' ? (e.label || '')
            : a.caption === 'group' ? (g?.name || '')
            : a.caption === 'markerElseGroup' ? (e.label || g?.name || '')
            : (floorCaption || '');
  /* the caller on the map already has this - reportedIso walks the event list, and paying for
     that walk twice per marker per repaint is a real cost on a long log */
  const iso = isoIn || reportedIso(e);
  const stamp = sup.stamp ? ''
              : a.stamp === 'date' ? fmtDate(iso)
              : a.stamp === 'time' ? fmtTime(iso)
              : a.stamp === 'both' ? [fmtDate(iso), fmtTime(iso)].filter(Boolean).join(' ') : '';
  const at = markerNumberAt(f, e);
  const num = (at === 'above' || at === 'below') ? (f.num || '') : '';
  const put = (slot, where, text) => { if (text && where === slot) return text; return ''; };
  for (const [slot, arr, first] of [['above', above, stamp], ['below', below, cap]]) {
    const other = slot === 'above' ? cap : stamp;
    const firstAt = slot === 'above' ? a.stampAt : a.captionAt;
    const otherAt = slot === 'above' ? a.captionAt : a.stampAt;
    const one = put(slot, firstAt, first);   if (one) arr.push(one);
    const two = put(slot, otherAt, other);   if (two) arr.push(two);
    if (num && at === slot) arr.push(num);
  }
  return { above: above, below: below };
}

/* THE TEXT AROUND A MARKER, composed in ONE place. renderStage built this inline, so the only
   place it existed was the body map - and the three previews whose whole job is to show what a
   marker will look like drew a bare face with nothing round it. The blindest of them is a
   STYLE's own sample, which sits directly beneath the rule editor's caption, stamp and number
   selects: the controls that AUTHOR annotation text had a sample that could not show any of it.

   opts.floor === false leaves out the app-wide caption/date/time switches. Hu's ruling: a
   style's sample shows the STYLE, not what the app is adding underneath - which is the same
   argument that already makes a sample build a throwaway group rather than borrow a real one's
   opinion. One flag, so the hosts differ by an argument and never by their own copy of this. */
function markerTextLines(f, e, st, opts, ix) {
  const floor = !(opts && opts.floor === false);
  const isoE = reportedIso(e, ix);
  const gL = lookGroup(e);
  /* THE RULE DECIDES; the app-wide switch is only a floor beneath a rule that asks for
     nothing, handed in so it stacks in the caption's place rather than after the number. */
  const anno = annoLines(f, e, isoE, (floor && st.showLabel) ? labelOf(e) : '');
  const below = anno.below.slice();
  /* THE TWO TALLY VALUES ARE DIFFERENT FACTS NOW (Hu, 2026-08-27), so the dedup gates that
     stood here are gone with the reason they existed: the face's number is what a tap WILL add,
     this line is what WAS added inside the group's rolling window - fifteen minutes by default,
     up to a year, or 0 for the lifetime total. Suppressing one because the other showed was
     right when both said the same number; they no longer do. */
  if (gL && gL.type === 'tally') {
    const rec = tallyRecent(e, gL, ix);
    below.unshift(rec.sum + ' ' + tallyUnit(gL) + ' ' + rec.words);
  }
  const ruleSaysStamp = f.anno && f.anno.stamp !== 'none';
  /* the group takes the date away whether it came from the RULE or from the app-wide floor
     beneath it - the caption's floor already died inside annoLines, and these two saying
     different things is how a ticked box goes on writing a date */
  const supS = !!(gL && gL.suppress && gL.suppress.stamp);
  const dt = (!floor || ruleSaysStamp || supS) ? ''
           : [st.showDate ? fmtDate(isoE) : '', st.showTime ? fmtTime(isoE) : ''].filter(Boolean).join(' ');
  if (dt) below.push(dt);
  const lines = { above: anno.above, below };
  if (f.anno?.next && f.anno.next !== 'none' && opts?.live !== false) {
    const next = markerReminderLines(e,f.anno,ix,opts?.now);
    const slot=f.anno.nextAt === 'above' ? 'above' : 'below';
    lines.nextAt=slot; lines.nextStart=lines[slot].length; lines.nextCount=next.length;
    lines[slot].push(...next);
  }
  const at = markerAmountAt(f, e);
  if (at !== 'off') {
    const value = markerAmountText(e, ix);
    lines.amountAt = at;
    if (at === 'on') lines.centre = value;
    else lines[at].push(value);
  }
  return lines;
}

/* the same walk, made to speak: which style, which rule, and what that rule decided. "Why does
   this look like this" is one hop now - a style's name and a rule's name. */
function explainLook(e) {
  const st = styleFor(e);
  const r = resolveLook(e);   // one walk; styleFor above is the cheap half and is reused below
  const own = !!(e.styleId && styleById(e.styleId));
  const g0 = groupOf(e);
  const viaGroup = !own && !!(g0 && g0.styleId && styleById(g0.styleId));
  return {
    style: { name: st ? st.name : 'the default',
             source: own ? 'this marker' : viaGroup ? 'its medication' : 'the default' },
    rule: { name: r.rule ? r.rule.name : 'the default', floor: r.rule === FLOOR_RULE },
    colour: { value: r.colour, source: r.rule === FLOOR_RULE ? 'the default' : r.rule.name },
    shape: { value: r.shape, source: r.rule === FLOOR_RULE ? 'the default' : r.rule.name },
    size: { value: sizeOf(e, r),
            source: (e.size !== null && e.size !== undefined) ? 'this marker'
                  : (r.rule === FLOOR_RULE ? 'the default' : r.rule.name) },
    label: e.label ? { value: e.label, source: 'this marker' }
         : (groupOf(e) && groupOf(e).label ? { value: groupOf(e).label, source: 'its medication' }
                                           : { value: '', source: '' })
  };
}
