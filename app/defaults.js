/* ---------- WHAT A FRESH STORE LOOKS LIKE ----------
   The shapes the app starts from - the default view, the default settings, the zoom views and the
   quick times - and, beside each, the clean* partner that reads a stored one back and repairs it.

   THE DEFAULT AND ITS READER BELONG TOGETHER, which is why they move as one file rather than the
   defaults going one way and the cleaners another. Every one of these pairs answers a single
   question - what does this field look like when nobody has said - and splitting a pair is how a
   store ends up with two answers to it.

   IT LOADS BEFORE app.js: six of these are reached from load() itself, because reading a store IS
   applying a default to every field the file does not carry.

   The counting tools were considered for this batch and left out. By declaration they are ten
   lines, and they reach into `side` and mapEntries - camera and body-map concerns - so they go
   with the body map in Phase C rather than being filed here for being small. */
'use strict';

/* ---------- defaults ---------- */
/* FEAT-30: the limits Hu asked for on both handles */
/* Hu 2026-08-14: the reference is the mean height of all 18-year-olds across all countries -
   165cm, the cut between the male and female averages - so the figure as drawn IS that height and
   bh is 1 there. The ceiling is nine feet. */
const BODY_CM_REF = 165, BODY_CM_MIN = 120, BODY_CM_MAX = 274;

/* Hu 2026-08-14: the width handle needed to go out three times as far. From 1.0 the old
   allowance was 0.35, so three times that is 1.05 - a ceiling of 2.05. */
const BODY_W_MIN = 0.75, BODY_W_MAX = 2.05;

function defaultView() { return { s: 1, tx: 0, ty: 0 }; }

function defaultSettings() {
  return {
    theme: 'system',
    futurePresets: [],
    snooze: { steps: [10], end: 'repeat' },
    reviewSkips: { series: false, circuit: true, countdown: false, tally: false },
    seq: 0,
    view: { front: defaultView(), back: defaultView() },   // FEAT-09, per side
    showLabel: false, showDate: false, showTime: false,    // FEAT-11
    /* numberStart and numberDir retired with the group types: what a number MEANS is now the
       group's own type and ordering, not two app-wide menus a user had to combine. */
    /* Hu's two-colour clean install lives in the shipped Default style now: one rule for the
       newest marker, one for everything else, so a fresh map still reads as "the newest one, and
       the others" from the very first tap. */
    /* cycleMode retired: measured, its two values were exactly the two group orderings. */
    /* THE APP REVEAL, the top of the visibility cascade: force shows everything whatever a
       group or a marker says, hidden hides everything a force below does not rescue, auto
       leaves it to them. A preference rather than a record, so it is outside undo. */
    reveal: 'auto',
    placeSeq: 0,                                            // placement, 'fixed' leaves them be
    autoBackupOn: false,                                    // FEAT-17: opt-in, never on by default
    /* HOW MUCH OF THIS DEVICE THE APP MAY TAKE, in megabytes. Hu: fifteen by default and the
       user may move it - "realistically, we will not write more than a few MB of text", and
       measured in a real browser a log of 8,000 records is 2.57 MB all in, so fifteen is about
       forty-seven thousand records of headroom rather than a limit anyone meets by accident.
       IT GOVERNS THE APP'S OWN BOOKKEEPING AND NEVER THE LOG. See storageUsed below. */
    storageMb: 15,
    drawerPin: null,                                        // FEAT-21: pinned opening height, if any
    /* where the marker page opens, if it has been pinned there. null = unpinned, exactly as
       drawerPin means it - and like drawerPin it needs BOTH homes or the next load drops it. */
    markerCardPin: null,
    remindBackup: true, remindDays: 7,                      // IDEA-43
    lastBackupAt: null, changesSince: 0,
    tapSlop: 12,                                            /* IDEA-04 + A11/B2: ONE distance.
       It is the tap target, it is drawn as a ring on the active marker, and it is therefore
       the spacing a second marker needs - a tap inside it lands on the marker already there
       rather than making a new one. */
    quickExpanded: false,                                   // IDEA-07: dropdown stays as last set
    quickTimes: defaultQuickTimes(),
    activeSetGid: null,                                     // derived: the active group, when it is a set
    circuitShowLast: false,   // Hu 2026-08-26: circuits draw ONE ring - the next site; last is opt-in
    activeGid: null,                                        // FEAT-26: the ONE group new markers join
    savedViews: [],                                         // IDEA-26
    heatColour: '#ff3b30', heatStrength: 35, heatRadius: 18, // IDEA-19 (strength %, radius vb units)
    lock: null,                                             // IDEA-62 {salt,hash,algo,failures,lockedUntil,requestAt,tier}
    animSpeed: null,                                        // IDEA-59 null = follow the system
    uiScale: 100,                                           // IDEA-57
    handMode: 'two',                                        // IDEA-58 two | left | right
    walkthroughSeen: false,                                 // IDEA-60
    /* S17: a store-only tunable - no control anywhere sets it, by design; change it by
       editing a backup file and restoring. The sticky-header prose that stood above it
       described a switch deleted with D3-A. */
    lockAttempts: 10,                                       // A9: tries before the wait bites
    /* FEAT-30: the figure's own size. ONE height and ONE width, shared by front and back -
       not two copies - so adjusting either side is adjusting the same figure. */
    refNipples: false,                                      // off by default, per Hu
    refNavel: true,
    bodyCm: 165,                                            // stored as a value, in centimetres
    bodyW: 1,                                               // width multiplier about the centre
    showHeight: false,                                      // the read-out is off by default
    readingComfort: false,                                  // IDEA-57
    setPage: null,                                          // FEAT-28: the sub-page last open
    /* FEAT-37: the named views. A FIXED list - the user cannot add, rename or delete one - but
       each can be saved over from wherever the camera currently is, and one of them is the view
       Reset goes to. cx/cy are FIGURE coordinates, so a saved view survives the figure being
       resized. "full" carries zoom null, meaning "compute the fit" rather than a stored number. */
    zoomViews: defaultZoomViews(),
    zoomView: 'full'                                        // the one Reset returns to
  };
}

/* FEAT-37: the five that ship. Only "full" is computed; the other four carry a placeholder
   camera that Hu overwrites by navigating to each and pressing Save, which is why not one of
   these numbers is treated as authoritative anywhere in the code. */
function defaultZoomViews() {
  const v = (vid, label, zoom, cx, cy) => ({ vid, label, zoom, cx, cy });
  return [
    v('full', 'Full', null, null, null),
    v('head', 'Head', 3, 100, 50),
    v('torso', 'Torso', 2, 100, 150),
    v('waist', 'Waist', 2.4, 100, 232),
    v('legs', 'Legs', 1.6, 100, 350)
  ];
}

/* the list is fixed, so a stored one is reconciled against the shipped ids rather than trusted:
   an unknown id is dropped and a missing one comes back with its default camera. */
function cleanZoomViews(raw) {
  const src = Array.isArray(raw) ? raw : [];
  return defaultZoomViews().map(def => {
    const got = src.find(z => z && z.vid === def.vid);
    if (!got) return def;
    const num = (n, lo, hi, fb) => Number.isFinite(n) ? clamp(n, lo, hi) : fb;
    return {
      vid: def.vid, label: def.label,
      zoom: got.zoom === null || got.zoom === undefined ? def.zoom : num(Number(got.zoom), ZOOM_MIN, ZOOM_MAX, def.zoom),
      cx: got.cx === null || got.cx === undefined ? def.cx : num(Number(got.cx), -FIG_W, FIG_W * 2, def.cx),
      cy: got.cy === null || got.cy === undefined ? def.cy : num(Number(got.cy), -FIG_H, FIG_H * 2, def.cy)
    };
  });
}

/* IDEA-07: the quick-time options. day is whole days from today (negative = past, out to
   +/-100 so it doubles as a planner); the rule is either a clock time on that day, or an
   offset back/forward from now. All fifteen ship enabled (the popup shows the first three
   ticked ones before More times). */
function defaultQuickTimes() {
  const t = (label, on, day, time) => ({ qid: 'q-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label, on, day, mode: 'time', time });
  const ago = (label, on, hours) => ({ qid: 'q-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label, on, day: 0, mode: 'ago', amount: hours * 60 });
  return [
    ago('An hour ago', true, 1),
    ago('3 hours ago', true, 3),
    t('This morning', true, 0, '08:00'),
    ago('6 hours ago', true, 6),
    ago('9 hours ago', true, 9),
    ago('12 hours ago', true, 12),
    t('This evening', true, 0, '19:00'),
    t('This afternoon', true, 0, '15:00'),
    t('At midday', true, 0, '12:00'),
    t('At dawn', true, 0, '06:00'),
    t('Before dawn', true, 0, '04:30'),
    t('At 3am', true, 0, '03:00'),
    t('Last midnight', true, 0, '00:00'),
    t('Last night', true, -1, '22:00'),
    t('Yesterday evening', true, -1, '19:00')
  ];
}

/* G6: an EMPTY list is a choice - only a MISSING key falls back to the defaults. Deleting
   every quick time used to resurrect all fifteen on the next load. */
function cleanQuickTimes(arr) {
  if (Array.isArray(arr) && arr.length === 0) return [];
  if (!Array.isArray(arr)) return defaultQuickTimes();
  const out = arr.slice(0, 40).map(q => {
    if (!q || typeof q.label !== 'string' || !q.label.trim()) return null;
    const c = {
      qid: typeof q.qid === 'string' && q.qid ? q.qid : 'q-' + Math.random().toString(36).slice(2, 9),
      label: q.label.trim().slice(0, 40),
      on: !!q.on,
      day: clamp(Math.round(Number(q.day) || 0), -100, 100),
      mode: ['time', 'ago', 'ahead'].includes(q.mode) ? q.mode : 'time'
    };
    if (c.mode === 'time') c.time = /^\d{2}:\d{2}$/.test(q.time) ? q.time : '12:00';
    else c.amount = clamp(Math.round(Number(q.amount) || 60), 1, 14400);
    return c;
  }).filter(Boolean);
  return out.length ? out : defaultQuickTimes();
}

/* what a quick option resolves to, right now */
function quickISO(q, now) {
  const base = now ? new Date(now) : new Date();
  if (q.mode === 'ago') return new Date(base.getTime() - q.amount * 60000).toISOString();
  if (q.mode === 'ahead') return new Date(base.getTime() + q.amount * 60000).toISOString();
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (q.day || 0));
  const [hh, mm] = (q.time || '12:00').split(':').map(Number);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}
