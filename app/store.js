/* Jabbity schema 16. The log, portable backups and undo all pass through the
   same decoder. localStorage is the authoritative copy for this installation. */
'use strict';

let storeTooNew = false, storeTooOld = false, storeUnreadable = false;
let storageWarned = false, storeStale = false, reminderSaveBlocked = false;
const storeRefused = () => migrationReadOnly || storeTooNew || storeTooOld || storeUnreadable || storeStale;

// undefined means the initial read failed. null means a verified empty store.
// Never overwrite either a log another tab saved or an erase performed there.
let storedBaseline;
let storeRevision = 0;
function storeCurrent() {
  if (storeStale || storedBaseline === undefined) return false;
  try {
    if (Vault.storage.getItem(STORE_KEY) === storedBaseline) return true;
    storeStale = true;
  } catch (err) { storageWarned = true; }
  if (typeof syncSaveBanner === 'function') syncSaveBanner();
  return false;
}

window.addEventListener('storage', e => {
  if (e.key === null || e.key === Vault.storeKey) storeCurrent();
});
window.addEventListener('pageshow', () => storeCurrent());

// Discard undo only when the replacement write actually succeeds. If it
// fails, a previous, usable stack is especially valuable for recovery.
function withoutStoredUndo(write) {
  const undo = Vault.storage.getItem(UNDO_KEY);
  if (undo !== null) Vault.storage.removeItem(UNDO_KEY);
  try {
    if (!storeCurrent()) return false;
    write();
    return true;
  } catch (err) {
    if (undo !== null && storeCurrent() && Vault.storage.getItem(UNDO_KEY) === null) {
      try { Vault.storage.setItem(UNDO_KEY, undo); } catch (_) {}
    }
    throw err;
  }
}

function rawSave(str) {
  if (storeRefused() || !storeCurrent()) return false;
  try {
    if (storedBaseline !== str) {
      try { Vault.storage.setItem(STORE_KEY, str); }
      catch (err) {
        // Undo is expendable. The existing log and backups are not.
        if (err.name !== 'QuotaExceededError' || !Vault.storage.getItem(UNDO_KEY)) throw err;
        if (!withoutStoredUndo(() => Vault.storage.setItem(STORE_KEY, str))) return false;
      }
      storedBaseline = str;
      storeRevision++;
      retireUpdatePreparation();
    }
    if (storageWarned) { storageWarned = false; syncSaveBanner(); }
    return true;
  } catch (err) {
    storageWarned = true;
    syncSaveBanner();
    return false;
  }
}

function rawClear() {
  if (!storeCurrent()) return false;
  try {
    if (!withoutStoredUndo(() => Vault.storage.removeItem(STORE_KEY))) return false;
    storedBaseline = null;
    reminderSaveBlocked = storageWarned = false;
    storeRevision++;
    return true;
  } catch (err) { return false; }
}

function cleanRotation(g, type) {
  /* THE RING BELONGS TO A CIRCUIT. This read `kind !== 'series'`, which is why a tally could
     never carry one however much the declaration's comment claimed otherwise - measured before
     this stage, the combination was unreachable in any store this app could produce. */
  if (type !== 'circuit') return null;
  const src = (g.rotation && typeof g.rotation === 'object') ? g.rotation : null;
  if (!src) return null;
  const ordIn = Array.isArray(src.order) ? src.order.filter(id => typeof id === 'string') : [];
  if (ordIn.length > MAX_ORDER) noteTrim(ordIn.length - MAX_ORDER + ' rotation entr(y/ies)');
  const out = {
    order: ordIn.slice(-MAX_ORDER),          // B4: the NEWEST survive a trim, not the oldest
    lastId: typeof src.lastId === 'string' ? src.lastId : null,
    skipId: typeof src.skipId === 'string' && ordIn.includes(src.skipId) ? src.skipId : null,
    /* THE GOLDEN SET (REF-33): a circuit is in exactly one of two states. PLACING lays the ring
       out and records no events; RUNNING is the loop, where clicking a marker records one and
       moves the next and last round. `target` is the known count, or null for "keep going until
       the user closes it from a marker". A rotation that does not state which it is arrives
       RUNNING, because a ring already laid out is one being run. */
    state: src.state === 'placing' ? 'placing' : 'running',
    target: Number.isFinite(src.target) ? clamp(Math.round(src.target), 1, MAX_ORDER) : null,
    lastUsedAt: typeof src.lastUsedAt === 'string' && !isNaN(new Date(src.lastUsedAt)) ? src.lastUsedAt : null,
    usedCount: Number.isFinite(src.usedCount) ? Math.max(0, Math.round(src.usedCount)) : 0,
  };
  /* the due rule's cleaner stood here. It is gone with the rule: its INTERVAL half answered
     "when is this owed again" beside the schedule that answers it properly, and its COUNT half
     counted USES rather than laps, so neither half survives translation into the loop model. */
  return out;
}

function cleanTallyCfg(t) {
  const src = t && typeof t === 'object' ? t : {};
  return {
    amount: Number.isFinite(src.amount) ? clamp(Math.round(src.amount), 1, TALLY_MAX) : 1,
    unit: typeof src.unit === 'string' && src.unit.trim() ? src.unit.trim().slice(0, 20) : 'unit',
    window: Number.isFinite(src.window) ? clamp(Math.round(src.window), 0, 3600) : TALLY_WINDOW_S,
    /* a store written before the field takes the default - fifteen minutes, not always */
    recentMin: Number.isFinite(src.recentMin)
      ? clamp(Math.round(src.recentMin), 0, Jab.limits.TALLY_RECENT_MAX) : 15
  };
}

function cleanGroups(arr, entries = []) {
  // Before schema 13, the number of active markers was the course progress.
  // Reused markers can have several events, so counting taps would invent steps.
  const activeCounts = new Map();
  for (const m of entries) if (!m.archived) activeCounts.set(m.gid, (activeCounts.get(m.gid) || 0) + 1);
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  if (arr.length > MAX_GROUPS) noteTrim(arr.length - MAX_GROUPS + ' medication(s)');  // B4: never silent
  return arr.slice(0, MAX_GROUPS).map(g => {
    if (!g || typeof g.name !== 'string') return null;
    const gid = (typeof g.gid === 'string' && g.gid && !seen.has(g.gid)) ? g.gid : 'g-' + Math.random().toString(36).slice(2, 9);
    seen.add(gid);
    /* FOUR TYPES. An unreadable one becomes SERIES - the type carrying the most configuration -
       so a value we cannot read can never strip a group bare. That was the two-value `kind`'s
       rule and it is kept. The coercion has to happen HERE as well as in the declaration:
       measured before this stage, an unknown kind was eaten at both layers, so circuit and
       countdown would never have survived a save and a reload. */
    const type = Jab.vocab.TYPES.includes(g.type) ? g.type
               : (g.kind === 'tally' ? 'tally' : 'series');   // a store written before the types

    /* THE FIELDS COME FROM lib/record.group.js. What stays here is everything no declaration can
       hold: the id, minted on a clash; and every rule about TWO fields - which configuration
       block a type carries at all. The rotation used to be read from EITHER of two shapes, the
       block and the old kind:'set' group with its fields loose at the top level, and that
       fallback was called permanent "because backups written by earlier builds keep arriving
       forever". They do not: both doors refuse anything that is not the current schema, so a
       group states its ring in a rotation block or it has none. */
    const out = Jab.clean('group', Object.assign({}, g, {
      gid: gid, type: type,
      /* a tally has no order to count along, so it is offered no ordering */
      ordering: type === 'tally' ? null : g.ordering,
      /* AND NO NUMBER TO SUPPRESS, for the same reason. A tally's count IS its number, so the
         suppressor met it by accident and did two opposite things depending on the rule: it
         changed nothing when the rule's number was off, and erased the count when it was on.
         Forced false here so the drawing code never meets the exception. */
      suppress: type === 'tally'
        ? Object.assign({}, Jab.clean('suppress', g.suppress || {}), { number: false })
        : g.suppress,
      /* the course total is the countdown's and nothing else's */
      start: type === 'countdown' ? g.start : null,
      courseProgress: type === 'countdown' ? (g.courseProgress ?? activeCounts.get(gid) ?? 0) : null,
      /* the loop and the laps are the circuit's */
      /* THE RING'S ONE ANSWER. A non-circuit carries the default and never reads it. */
      loop: type === 'circuit' ? g.loop : 'continuous',
      loopCount: type === 'circuit' ? g.loopCount : null,
      loopLeft: type === 'circuit' ? g.loopLeft : null,
      loopsDone: type === 'circuit' ? g.loopsDone : 0,
      /* A CIRCUIT ALWAYS HAS A RING, exactly as a tally always has its counter. isCircuit reads
         the TYPE now, so every reader downstream - circuitPlacing, closeCircuit, setMembers -
         is entitled to g.rotation being there. Minting an empty one here is what makes that
         true for a circuit that arrives without one, from a hand-edited store or a migration. */
      rotation: type === 'circuit'
        ? (cleanRotation(g, type) || cleanRotation({ rotation: { order: [] } }, type))
        : null,
      tally: type === 'tally' ? cleanTallyCfg(g.tally) : null,
      /* a schedule is any type's to have - what a group EXPECTS is unrelated to how its markers
         are numbered - so this one is not gated on the type at all */
      schedule: g.schedule || null
    }), null);
    if (!out) return null;
    // Calendar calculations compare original slots by instant. Offset-bearing
    // inputs and UTC spellings must identify the same occurrence.
    const canonicalise = sc => {
      for (const c of sc.changes) {
        c.at = new Date(c.at).toISOString();
        c.changedAt = new Date(c.changedAt).toISOString();
        if (c.to) c.to = new Date(c.to).toISOString();
      }
    };
    if (out.schedule) canonicalise(out.schedule);
    for (const item of out.followUps) canonicalise(item.schedule);
    /* an enum cannot declare "absent" as one of its values, so the tally's missing ordering is
       written after the declaration has run rather than inside it */
    if (type === 'tally') out.ordering = null;
    /* the declaration gives a group a name of 'group' when it has none; the old code refused the
       whole record instead, and the guard above still does that for a non-string name */
    return out;
  }).filter(Boolean);
}

/* BUG-13 REVERSED, deliberately. This moved any marker whose group did not come with a restore
   or a merge into the undeletable group. That was the only answer while every marker had to
   have one; it is a silent rewrite of the user's data, and it is what made a stray impossible
   to see. They are COUNTED now and left alone - the ladder and History put them at the top with
   Attach and Delete, and the count is what the restore reports. */
function homeOrphans() {
  const live = new Set(state.groups.map(g => g.gid));
  let n = 0;
  for (const e of state.entries) if (!e.gid || !live.has(e.gid)) n++;
  syncEventGroups();          // a record still follows its own marker
  return n;
}

function defaultState() {
  return { schema: SCHEMA, entries: [], events: [], settings: defaultSettings(),
           groups: [], styles: [], rules: [], occurrences: [], responses: [] };
}

function cleanEvents(raw, entries, groups) {
  const byMarker = new Map((entries || []).map(e => [e.id, e]));
  const known = new Set(byMarker.keys());
  const gids = new Set((groups || []).map(g => g.gid));
  const seen = new Set();
  /* THE ID IS MINTED LOCALLY, AND IT HAS TO BE. mintId() reads state.entries, and cleanEvents runs
     inside `let state = load()` - so `state` sits in its temporal dead zone and mintId throws a
     ReferenceError. load()'s catch swallowed that, s.events was never assigned, and EVERY event in
     the store was lost, silently, at boot. It fired on exactly the stores that could least afford
     it: the ones migrating from the pre-events shape, whose harvested events carry no eid at all.
     An eid only has to be unique among EVENTS, so the `seen` set below is the whole scope this
     needs - reaching for the global was never necessary, only convenient. */
  const newEid = () => {
    let id;
    do {
      id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : 'e-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    } while (seen.has(id));
    return id;
  };
  const out = [];
  const perGroup = Object.create(null);
  let over = 0;
  /* THE FIELDS COME FROM THE DECLARATION. lib/record.event.js says what an event is; this says what
     only the app can know - the id sets a reference is checked against, and the rules that are
     about more than one field at once. Everything in between - the clamps, the lengths, the
     defaults, dropping what is not declared - is Jab.clean's, written once. */
  const ctx = { known: { marker: known, group: gids } };
  for (const x of Array.isArray(raw) ? raw : []) {
    if (!x || typeof x !== 'object') continue;

    /* A DANGLING REFERENCE IS KEPT, NOT ERASED, and the library cannot know that: `ref` validates
       against what exists, which is exactly what nulls a dangling id. Read raw first, decide the
       sentinel here, and hand the resolved value in. */
    const rawMid = typeof x.mid === 'string' && x.mid ? x.mid : null;
    const mid = rawMid && known.has(rawMid) ? rawMid : (rawMid ? NO_MARKER_ID : null);
    const dead = x.pendingLocation || x.withoutSite ? null : (x.deadCopy && typeof x.deadCopy === 'object') ? x.deadCopy
               : (mid === NO_MARKER_ID && rawMid ? { id: rawMid } : undefined);

    const ev = Jab.clean('event', Object.assign({}, x, {
      /* the sentinel is not in `known`, so it is handed in as already-resolved */
      mid: mid === NO_MARKER_ID ? null : mid,
      deadCopy: dead,
      eid: typeof x.eid === 'string' && x.eid ? x.eid : newEid()
    }), ctx);
    if (!ev) continue;                       // no date, or no id: not a record
    if (mid === NO_MARKER_ID || ev.pendingLocation) ev.mid = NO_MARKER_ID;
    // Count using the same group membership the event will have after restore.
    const parent = byMarker.get(mid);
    if (parent) ev.gid = parent.gid;

    if (seen.has(ev.eid)) ev.eid = newEid(); // an event appears once, structurally
    seen.add(ev.eid);

    /* the create stamp defaults to the reported one - a store written before schema 3 has no
       created, and at that point `at` had never been editable, so it is exactly right */
    if (!ev.created) ev.created = ev.at;

    /* THE CAP IS A DOOR, AND LOADING IS A DOOR. addEvent refuses at MAX_TALLY per group; nothing
       enforced it on the way IN, so a merged or hand-edited store could seat a group past its
       limit and every later tap was refused with no way to see why. */
    const k = ev.gid || '__none';
    perGroup[k] = (perGroup[k] || 0) + 1;
    if (perGroup[k] > MAX_TALLY) { over++; continue; }
    out.push(ev);
  }
  if (over) noteTrim(over + ' record(s) over a medication limit');   // B4: never silent
  return out;
}

/* Events are separate records. An empty event list must stay empty, including
   when a marker came from an older undo snapshot with a synthetic inbox. */
function sanitizeEntries(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const e of arr) {
    if (!e || typeof e.id !== 'string' || !e.id || seen.has(e.id)) continue;
    seen.add(e.id);

    /* THE FIELDS COME FROM lib/record.marker.js. What is left here is only what the declaration
       cannot say: a fallback that reaches into an older shape, a rule about two fields at once, and
       the legacy harvest. Everything else - the clamps, the lengths, the defaults, dropping what is
       not declared - is written once, in the library. */
    /* the `at` -> `created` fallback stood here, for a pre-schema-3 store. Nothing older than
       the current schema reaches this function now, so a marker states its own created date or
       the declaration rejects it. */
    const m = Jab.clean('marker', e, null);
    if (!m) continue;

    /* X AND Y ARE ONE FACT. Either both are a place or neither is - a marker with an x and no y is
       not half-placed, it is unplaced. That is a rule about two fields, so no field can hold it. */
    if (e.x === null || e.y === null || m.x === null || m.y === null) { m.x = null; m.y = null; }

    /* a marker's appearance is a STYLE it points at now, and record.marker's own
       declaration validates that reference - there is no five-field override to clean. */

    delete m.events;

    /* WHAT THIS MARKER'S OWN NUMBER MAY BE depends on the MODE it is in - a static size is
       1..100, a dynamic FACTOR is 10..400 - and bounds that depend on another field are a rule
       about two fields, which a field cannot state about itself. The declaration takes the
       wider of the two and this narrows it, the same exception x and y already carry. */
    if (m.size !== null && m.size !== undefined) {
      const b = sizeBounds(m);
      m.size = clamp(m.size, b.min, b.max);
    }

    out.push(m);
  }
  return out;
}

function cleanView(v) {
  if (!v) return defaultView();
  return {
    s: clamp(Number(v.s) || 1, ZOOM_MIN, ZOOM_MAX),
    tx: Number.isFinite(v.tx) ? v.tx : 0,
    ty: Number.isFinite(v.ty) ? v.ty : 0
  };
}

// Reusable adjustments contain no dates, markers, group identifiers or
// links to a past selection. Only the actual occurrence has that identity.
function validFuturePresets(items) {
  return Array.isArray(items) && items.length<=8 && items.every(item=>
    item && typeof item==='object' && Object.keys(item).length===2 &&
    (item.kind==='shift' && Number.isSafeInteger(item.value) && item.value!==0 &&
       Math.abs(item.value)<=Jab.limits.SNOOZE_MINUTES_MAX ||
     item.kind==='clock' && typeof item.value==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.value)));
}

function applySettings(obj, t) {
  if (!obj) return;
  if (validFuturePresets(obj.futurePresets)) t.futurePresets=obj.futurePresets.map(({kind,value})=>({kind,value}));
  if (THEMES.includes(obj.theme)) t.theme = obj.theme;
  if (obj.snooze != null) t.snooze = Jab.clean('snooze', obj.snooze) || t.snooze;
  for (const type of Jab.vocab.TYPES) {
    if (typeof obj.reviewSkips?.[type] === 'boolean') t.reviewSkips[type] = obj.reviewSkips[type];
  }
  if (Number.isFinite(obj.seq)) t.seq = obj.seq;
  if (obj.view) { t.view = { front: cleanView(obj.view.front), back: cleanView(obj.view.back) }; }
  for (const k of ['showLabel', 'showDate', 'showTime', 'autoBackupOn']) {
    if (typeof obj[k] === 'boolean') t[k] = obj[k];
  }
  /* the top of the visibility cascade. applySettings restores by NAME, so a setting missing
     from this list is written to the store, read back, and silently thrown away. */
  if (Jab.vocab.VIS.includes(obj.reveal)) t.reveal = obj.reveal;
  if (Number.isFinite(obj.placeSeq)) t.placeSeq = obj.placeSeq;
  t.drawerPin = Number.isFinite(obj.drawerPin) ? Math.max(0, Math.round(obj.drawerPin)) : null;
  /* a pin is two finite numbers or it is no pin - a store carrying half of one loads unpinned
     rather than opening the page at NaN, where nothing could reach the reset */
  const mp = obj.markerCardPin;
  t.markerCardPin = (mp && Number.isFinite(mp.x) && Number.isFinite(mp.y))
    ? { x: Math.round(mp.x), y: Math.round(mp.y) } : null;
  if (Number.isFinite(obj.tapSlop)) t.tapSlop = clamp(Math.round(obj.tapSlop), 0, 40);
  /* clamped on the way in as well as at the control: a hand-edited store is the other door */
  if (Number.isFinite(obj.storageMb)) t.storageMb = clamp(Math.round(obj.storageMb), STORAGE_MB_MIN, STORAGE_MB_MAX);
  if (typeof obj.quickExpanded === 'boolean') t.quickExpanded = obj.quickExpanded;
  if (Array.isArray(obj.quickTimes)) t.quickTimes = cleanQuickTimes(obj.quickTimes);

  if (obj.activeSetGid === null || typeof obj.activeSetGid === 'string') t.activeSetGid = obj.activeSetGid;
  if (typeof obj.circuitShowLast === 'boolean') t.circuitShowLast = obj.circuitShowLast;
  if (obj.activeGid === null || typeof obj.activeGid === 'string') t.activeGid = obj.activeGid;
  if (Array.isArray(obj.savedViews)) t.savedViews = cleanSavedViews(obj.savedViews);
  /* exportPresets retired with the export panel (R4): a stored value is simply ignored */
  if (obj.lock === null) t.lock = null;
  else if (obj.lock && typeof obj.lock.hash === 'string' && typeof obj.lock.salt === 'string') {
    t.lock = {
      salt: obj.lock.salt.slice(0, 64), hash: obj.lock.hash.slice(0, 128),
      algo: obj.lock.algo === 'fallback' ? 'fallback' : 'sha256',
      failures: Number.isFinite(obj.lock.failures) ? Math.max(0, Math.round(obj.lock.failures)) : 0,
      tier: Number.isFinite(obj.lock.tier) ? clamp(Math.round(obj.lock.tier), 0, 10) : 0,
      lockedUntil: typeof obj.lock.lockedUntil === 'string' ? obj.lock.lockedUntil : null,
      requestAt: typeof obj.lock.requestAt === 'string' ? obj.lock.requestAt : null
    };
  }
  if (obj.animSpeed === null || ['normal', 'slow', 'off'].includes(obj.animSpeed)) t.animSpeed = obj.animSpeed;
  if ([100, 125, 150].includes(obj.uiScale)) t.uiScale = obj.uiScale;
  if (['two', 'left', 'right'].includes(obj.handMode)) t.handMode = obj.handMode;
  /* a stored `keys` field - the old keyboard bindings - is read by nothing and dropped here
     silently, the same way every undeclared field is: the next save writes a store without it */
  if (typeof obj.walkthroughSeen === 'boolean') t.walkthroughSeen = obj.walkthroughSeen;
  t.zoomViews = cleanZoomViews(obj.zoomViews);                                   // FEAT-37
  if (typeof obj.zoomView === 'string' && t.zoomViews.some(z => z.vid === obj.zoomView)) t.zoomView = obj.zoomView;
  if (Number.isFinite(obj.lockAttempts)) t.lockAttempts = clamp(Math.round(obj.lockAttempts), 3, 50);
  if (typeof obj.refNipples === 'boolean') t.refNipples = obj.refNipples;
  if (typeof obj.refNavel === 'boolean') t.refNavel = obj.refNavel;
  if (typeof obj.showHeight === 'boolean') t.showHeight = obj.showHeight;
  if (Number.isFinite(obj.bodyCm)) t.bodyCm = clamp(Math.round(obj.bodyCm), BODY_CM_MIN, BODY_CM_MAX);
  if (Number.isFinite(obj.bodyW)) t.bodyW = clamp(obj.bodyW, BODY_W_MIN, BODY_W_MAX);
  if (typeof obj.readingComfort === 'boolean') t.readingComfort = obj.readingComfort;
  if (obj.setPage === null || typeof obj.setPage === 'string') t.setPage = obj.setPage;
  if (typeof obj.heatColour === 'string' && HEX.test(obj.heatColour)) t.heatColour = obj.heatColour;
  if (Number.isFinite(obj.heatStrength)) t.heatStrength = clamp(Math.round(obj.heatStrength), 5, 90);
  if (Number.isFinite(obj.heatRadius)) t.heatRadius = clamp(Math.round(obj.heatRadius), 4, 60);
  if (typeof obj.remindBackup === 'boolean') t.remindBackup = obj.remindBackup;
  if (Number.isFinite(obj.remindDays)) t.remindDays = clamp(Math.round(obj.remindDays), 1, 365);
  if (typeof obj.lastBackupAt === 'string' && !isNaN(new Date(obj.lastBackupAt))) t.lastBackupAt = obj.lastBackupAt;
  if (Number.isFinite(obj.changesSince)) t.changesSince = Math.max(0, Math.round(obj.changesSince));
}

// A log usually shares a single zone across many reminders. Validate it
// once per session to avoid building date formatters on every save.
const verifiedScheduleZones = new Set();
function validScheduleZone(zone) {
  if (zone === undefined || verifiedScheduleZones.has(zone)) return true;
  if (typeof zone !== 'string' || !zone || zone.length > Jab.def('schedule').fields.timeZone.max) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    verifiedScheduleZones.add(zone);
    return true;
  } catch (err) { return false; }
}

// Reject malformed reminders before schema defaults or list limits can
// silently invent a new due time, reactivate a deleted slot or truncate a list.
// Pre-reminder schema 12 groups have no followUps, changes or sid fields.
function validateStoredReminders(groups, occurrences, responses = [], events = [], settings = {}) {
  const reminderIds = new Set();
  const isId = x => typeof x === 'string' && x.trim().length > 0;
  const dateOk = x => typeof x === 'string' && Number.isFinite(Date.parse(x));
  const kinds = Jab.def('scheduleChange').fields.kind.values;
  const timing = Jab.def('schedule').fields;
  const inRange = (n, field) => Number.isInteger(n) && n >= field.min && n <= field.max;
  const isoTime = /^((?:[+-]\d{6}|\d{4})-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  function instant(x) {
    const match = typeof x === 'string' && isoTime.exec(x);
    if (!match || !Number.isFinite(Date.parse(x))) return false;
    // Date.parse normalises February 30 into March in some engines. Days
    // 1–28 always exist, avoiding another date conversion for most changes.
    const date = match[1];
    if (Number(date.slice(-2)) <= 28) return true;
    const day = new Date(date + 'T00:00:00Z');
    return Number.isFinite(day.getTime()) && day.toISOString().startsWith(date);
  }
  const validSnooze = cfg => cfg == null || !!Jab.clean('snooze', cfg);
  const validId = v => v == null || isId(v);
  const validText = (v, max) => v == null || (typeof v === 'string' && v.length <= max);
  const validInt = (v, min, max) => v == null || (Number.isSafeInteger(v) && v >= min && v <= max);
  if (settings.futurePresets!==undefined && !validFuturePresets(settings.futurePresets)) {
    throw new Error('Invalid future adjustment presets');
  }
  if (!validSnooze(settings.snooze) || (settings.reviewSkips != null &&
      (typeof settings.reviewSkips !== 'object' || Array.isArray(settings.reviewSkips) ||
        Jab.vocab.TYPES.some(k => k in settings.reviewSkips && typeof settings.reviewSkips[k] !== 'boolean')))) {
    throw new Error('Invalid reminder defaults');
  }
  function validateSchedule(sc) {
    if (!sc || !validId(sc.sid) || !dateOk(sc.startAt)
        || !validSnooze(sc.snooze) || !validId(sc.targetMid)
        || !validScheduleZone(sc.timeZone)
        || (sc.needsTypeReview !== undefined && typeof sc.needsTypeReview !== 'boolean')
        || (sc.needsTypeReview && !sc.pausedAt)
        || (sc.purpose !== undefined && !timing.purpose.values.includes(sc.purpose))
        || (sc.amountMode !== undefined && !timing.amountMode.values.includes(sc.amountMode))
        || (sc.amountMode === 'fixed' && sc.amount == null)
        || !validInt(sc.amount, 1, Jab.limits.TALLY_MAX) || !validText(sc.unit, Jab.limits.UNIT_MAX)
        || !Array.isArray(sc.repeats) || !sc.repeats.length || sc.repeats.length > Jab.limits.MAX_REPEATS
        || (sc.anchor !== undefined && !timing.anchor.values.includes(sc.anchor))
        || (sc.dayClock !== undefined && !timing.dayClock.values.includes(sc.dayClock))
        || (sc.endsAfter != null && !inRange(sc.endsAfter, timing.endsAfter))
        || (sc.allowance !== undefined && !inRange(sc.allowance, timing.allowance))
        || (sc.neverAsk !== undefined && typeof sc.neverAsk !== 'boolean')
        || (sc.endsOn != null && !dateOk(sc.endsOn)) || (sc.pausedAt != null && !dateOk(sc.pausedAt))
        || (sc.pauses != null && (!Array.isArray(sc.pauses) || sc.pauses.length > Jab.limits.MAX_OCCURRENCES
          || sc.pauses.some(p => !p || !dateOk(p.from) || !dateOk(p.to) || Date.parse(p.from) > Date.parse(p.to))))
        || sc.repeats.some(r => !r || !Number.isInteger(r.every) || r.every < 1
          || r.every > Jab.limits.REPEAT_MAX || !Jab.vocab.UNITS.includes(r.unit))) {
      throw new Error('Invalid reminder schedule');
    }
    if (sc.shifts!==undefined) {
      if (!Array.isArray(sc.shifts) || sc.shifts.length>Jab.limits.MAX_OCCURRENCES ||
          sc.anchor!=='grid' || sc.repeats.length!==1) throw Error('Invalid interval adjustments');
      let after=-1, origin=sc.startAt;
      for (const s of sc.shifts) {
        if (!s || !Number.isSafeInteger(s.after) || s.after<=after || s.after>=slotLimit(sc)-1 || !instant(s.origin))
          throw Error('Invalid interval reference');
        const plain={...sc,shifts:null}, rep=sc.repeats[0];
        const at=slotAt({...plain,startAt:origin},rep,s.after-Math.max(0,after));
        const next=slotAt({...plain,startAt:s.origin},rep,1);
        if (!(Date.parse(next)>Date.parse(at))) throw Error('Interval times overlap');
        after=s.after;origin=s.origin;
      }
    }
    if (sc.changes === undefined) return;
    if (!Array.isArray(sc.changes) || sc.changes.length > Jab.limits.MAX_OCCURRENCES) {
      throw new Error('Invalid reminder changes');
    }
    const seen = new Set();
    for (const change of sc.changes) {
      if (!change || !kinds.includes(change.kind) || !instant(change.at) || !instant(change.changedAt)) {
        throw new Error('Invalid reminder change');
      }
      const at = Date.parse(change.at);
      const rescheduled = change.kind === 'moved' || change.kind === 'snoozed';
      if (seen.has(at) || (rescheduled ? !instant(change.to) : change.to !== null)) {
        throw new Error('Duplicate or invalid reminder time');
      }
      seen.add(at);
    }
  }
  for (const g of groups) {
    if (['earlyRule','lateRule'].some(k=>g[k]!==undefined && !Jab.def('group').fields[k].values.includes(g[k])) ||
        !validInt(g.earlyMinutes,0,525600)) throw Error('Invalid timing preferences');
    if (g.notes!=null && typeof g.notes!=='string') throw new Error('Invalid medication notes');
    if (!validSnooze(g.snooze) || !validInt(g.courseProgress, 0, Jab.limits.COUNTDOWN_MAX) ||
        !validId(g.rotation?.skipId) || (g.reviewSkips != null && typeof g.reviewSkips !== 'boolean')) {
      throw new Error('Invalid medication progress or reminder rules');
    }
    if (g.schedule != null) validateSchedule(g.schedule);
    if (g.followUps === undefined) continue;
    if (!Array.isArray(g.followUps) || g.followUps.length > Jab.limits.MAX_FOLLOW_UPS) {
      throw new Error('Invalid follow-up reminders');
    }
    for (const reminder of g.followUps) {
      if (!reminder || !isId(reminder.rid) || reminderIds.has(reminder.rid)
          || typeof reminder.title !== 'string' || reminder.title.length > Jab.limits.FOLLOW_UP_TITLE_MAX
          || (reminder.mid != null && !isId(reminder.mid)) || (reminder.eid != null && !isId(reminder.eid))) {
        throw new Error('Duplicate or invalid follow-up reminder');
      }
      reminderIds.add(reminder.rid);
      validateSchedule(reminder.schedule);
    }
  }
  const groupTypes = new Map(groups.map(g => [g.gid, g.type]));
  for (const v of events) {
    if ((v.timing!==undefined && !Jab.def('event').fields.timing.values.includes(v.timing)) ||
        (v.timingFor!==undefined && !instant(v.timingFor)) ||
        (v.holdClock!==undefined && typeof v.holdClock!=='boolean')) throw Error('Invalid activity timing');
    if ((v.pendingLocation != null && typeof v.pendingLocation !== 'boolean')
        || (v.pendingLocation && ((v.mid && v.mid !== NO_MARKER_ID) || v.placedAt != null
          || !['series', 'countdown'].includes(groupTypes.get(v.gid))))
        || !validInt(v.placeSeq, 0, Number.MAX_SAFE_INTEGER) || !validInt(v.courseStep, 1, Jab.limits.COUNTDOWN_MAX)
        || (v.placedAt != null && !instant(v.placedAt))) throw new Error('Invalid placement');
  }
  if (!Array.isArray(responses)) throw new Error('Missing response history');
  const responseIds = new Set();
  for (const r of responses) {
    if (!r || !isId(r.id) || responseIds.has(r.id) || !groupTypes.has(r.gid)
        || !validId(r.sid) || !validId(r.rid) || !validId(r.mid) || !validId(r.eid)
        || !kinds.includes(r.kind) || !instant(r.at) || !instant(r.when) || !instant(r.changedAt)
        || (r.skippedAt != null && !instant(r.skippedAt))
        || (r.kind === 'snoozed' || r.kind === 'moved' ? !instant(r.to) : r.to != null)
        || (r.review !== undefined && typeof r.review !== 'boolean')
        || !validText(r.title, Jab.limits.FOLLOW_UP_TITLE_MAX) || !validText(r.unit, Jab.limits.UNIT_MAX)
        || !validInt(r.step, 1, Jab.limits.COUNTDOWN_MAX) || !validInt(r.lap, 1, Jab.limits.LOOPS_DONE_MAX)
        || !validInt(r.pos, 1, Jab.limits.MAX_ORDER) || !validInt(r.amount, 1, Jab.limits.TALLY_MAX)) {
      throw new Error('Invalid or duplicate response');
    }
    responseIds.add(r.id);
  }
  // Older answers may refer to a schedule that was removed or replaced.
  for (const answer of occurrences) {
    if (answer.sid != null && !isId(answer.sid)) throw new Error('Invalid schedule identity');
  }
}

// A missing quantity is unknown. An explicit measurement must be usable in
// full, including its original unit. Never treat the legacy event counter as
// a measurement, even when a group now has a default quantity.
function validateStoredQuantities(src) {
  const tally = new Set(src.groups.filter(g => g.type === 'tally').map(g => g.gid));
  function check(item, config = false) {
    const q = item.quantity;
    if (q == null) return;
    if (typeof q !== 'object' || Array.isArray(q) || tally.has(item.gid)) throw new Error('Invalid quantity');
    if (!config && q.value == null && (q.unit == null || typeof q.unit === 'string')) return;
    const clean = Jab.clean(config ? 'quantityCfg' : 'quantity', q);
    if (!clean || (q.unit!==null && (typeof q.unit!=='string' || !q.unit.trim() ||
        q.unit.length > Jab.limits.UNIT_MAX || /[\u0000-\u001f\u007f]/.test(q.unit)))
        || (q.value != null && clean.value !== q.value)
        || (config && ((q.mode != null && q.mode !== clean.mode) ||
          (q.missing != null && q.missing !== clean.missing)))) {
      throw new Error('Invalid quantity or unit');
    }
  }
  for (const g of src.groups) check(g, true);
  for (const m of src.entries) check(m);
  for (const v of src.events) check(v);
}

// A schema number alone cannot distinguish an intact log from a truncated
// one. Validate identities and record counts before committing any collection.
function decodeRecords(src) {
  const ids = { entries: 'id', events: 'eid', groups: 'gid', rules: 'rid', styles: 'sid', occurrences: 'oid' };
  for (const [key, field] of Object.entries(ids)) {
    if (!Array.isArray(src[key])) throw new Error('Missing ' + key);
    const seen = new Set();
    for (const record of src[key]) {
      const id = record && record[field];
      if (typeof id !== 'string' || !id || seen.has(id) || (key === 'entries' && id === NO_MARKER_ID)) {
        throw new Error('Invalid or duplicate id in ' + key);
      }
      seen.add(id);
    }
  }
  const dateOk = s => typeof s === 'string' && Number.isFinite(Date.parse(s));
  for (const marker of src.entries) {
    if (!dateOk(marker.created)) throw new Error('Invalid marker date');
    if ((marker.x == null) !== (marker.y == null) ||
        [marker.x, marker.y].some(n => n != null && (!Number.isFinite(n) || n < 0 || n > 100))) {
      throw new Error('Invalid marker position');
    }
  }
  for (const event of src.events) {
    if (!dateOk(event.at) || (event.created != null && !dateOk(event.created))
        || (event.amount != null && (!Number.isInteger(event.amount) || event.amount < 1 || event.amount > TALLY_MAX))) {
      throw new Error('Invalid record date or amount');
    }
  }
  validateStoredQuantities(src);
  validateStoredReminders(src.groups, src.occurrences, src.responses, src.events, src.settings);
  for (const g of src.groups) {
    if (g.type != null && !Jab.vocab.TYPES.includes(g.type)) throw new Error('Unknown medication type');
  }
  if (!src.groups.length && (src.entries.length || src.events.length || src.occurrences.length)) {
    throw new Error('Missing medications');
  }
  const entries = sanitizeEntries(src.entries);
  const groups = cleanGroups(src.groups, entries);
  const rules = cleanRuleList(src.rules);
  const styles = cleanStyleList(src.styles, rules);
  const events = cleanEvents(src.events, entries, groups);
  // The previous app left answers behind when their group was deleted.
  const live = new Set(groups.map(g => g.gid));
  const answers = src.occurrences.filter(o => {
    if (!o.gid || !dateOk(o.at)) throw new Error('Invalid schedule answer');
    return live.has(o.gid);
  });
  const occurrences = cleanOccurrences(answers, groups, events);
  const responses = (src.responses || []).map(raw => {
    const row = Jab.clean('response', raw);
    for (const key of ['at', 'when', 'changedAt', 'skippedAt', 'to']) {
      if (row[key]) row[key] = new Date(row[key]).toISOString();
    }
    return row;
  });
  const out = { entries, events, groups, rules, styles, occurrences, responses };
  for (const key of Object.keys(ids)) {
    const expected = key === 'occurrences' ? answers : src[key];
    if (out[key].length !== expected.length) throw new Error('Invalid or excessive ' + key);
  }
  reconcileStyleRefs(entries, groups, styles);
  return out;
}

function decodeStore(src) {
  if (!src.settings || typeof src.settings !== 'object' || Array.isArray(src.settings)) {
    throw new Error('Missing settings');
  }
  if ((src.store ?? src.schema) >= 13 && !Array.isArray(src.responses)) {
    throw new Error('Missing reminder responses');
  }
  const s = Object.assign(defaultState(), decodeRecords(src));
  applySettings(src.settings, s.settings);
  return s;
}

function load() {
  try {
    storedBaseline = Vault.storage.getItem(STORE_KEY);
    if (storedBaseline === null) {
      if (readUpdateCopy()) throw new Error('Primary log unavailable after update');
      return defaultState();
    }
    const parsed = JSON.parse(storedBaseline);
    if (parsed.schema > SCHEMA) storeTooNew = true;
    else if (!acceptsStoreVersion(parsed.schema)) storeTooOld = true;
    else {
      const next=decodeStore(parsed);
      verifyOnOpen(parsed,next,storedBaseline);
      return next;
    }
  } catch (err) {
    if (storedBaseline === undefined) storageWarned = true;
    else storeUnreadable = true;
    let copy=null;
    try { copy=readUpdateCopy(); } catch (_) {}
    if (copy || storedBaseline) {
      updateStatus={...copy?.info,version:APP_VER,status:'failed',
        message:'Record validation failed. Saving is paused. Open Settings and Data to save a recovery file.'};
    }
    console.error('Jabbity could not load the stored log.', err.name);
    const fallback=defaultState();
    let lock=copy?.log?.settings?.lock;
    try { lock=JSON.parse(storedBaseline)?.settings?.lock || lock; } catch (_) {}
    if (lock) applySettings({lock},fallback.settings);
    return fallback;
  }
  return defaultState();
}

let state = load();

function saveBlockedWhy() {
  if (migrationReadOnly) return updateStatus.message;
  if (storeStale) return 'Saving paused. This log changed in another tab. Back up any edits here, then reload to open the latest log.';
  if (reminderSaveBlocked) return 'Saving paused. Check quantities, units and reminders or reload the last saved log.';
  if (storageWarned) return 'Storage unavailable. Back up your edits now in Settings before closing this page.';
  if (storeUnreadable && updateStatus?.status==='failed') return updateStatus.message;
  if (storeTooNew || storeTooOld || storeUnreadable) {
    const why = storeTooNew ? 'a newer app version' : storeTooOld ? 'an older app version' : 'an unreadable file';
    return 'Saving paused. This device holds a log from ' + why + '. Keep the original using Back up to a file in Settings.';
  }
  if (overBudget) return 'Record saved. Your ' + state.settings.storageMb
    + ' MB budget is full. Undo history and local safety copies are limited. Back up to a file in Settings.';
  return '';
}

function refreshDeadCopies() {
  // The frozen label lets an event survive deletion of its marker. Compute
  // each marker's label once per save, even when it has thousands of events.
  invalidateSlots();
  const markers = new Map(state.entries.map(m => [m.id, m]));
  const copies = new Map();
  for (const v of state.events) {
    const m = markers.get(v.mid);
    if (!m) continue;
    if (!copies.has(m.id)) copies.set(m.id, { id: m.id, name: markerName(m) });
    v.deadCopy = copies.get(m.id);
  }
}

function save(options) {
  if (storeRefused()) { syncSaveBanner(); return false; }
  try {
    validateStoredQuantities(state);
    validateStoredReminders(state.groups, state.occurrences, state.responses, state.events, state.settings);
  }
  catch (err) {
    if (!options?.transactional) {
      reminderSaveBlocked = storageWarned = true;
      syncSaveBanner();
    }
    return false;
  }
  reminderSaveBlocked = false;
  refreshDeadCopies();
  const snapshot = typeof snapNow === 'function' ? snapNow() : null;
  // Persist the counter in the same commit as the change it counts.
  if (snapshot && histSnap !== null && snapshot !== histSnap && !histApplying && !histSuspend) {
    state.settings.changesSince = (state.settings.changesSince || 0) + 1;
  }
  const saved = rawSave(JSON.stringify(state));
  // Imports and history steps must be all-or-nothing, including their undo stack.
  if (!saved && options && options.transactional) return false;
  if (snapshot) recordHistory(snapshot, options && options.beforeRestore);
  if (!saved) return false;
  const wasOver = overBudget;
  overBudget = storageUsed(UNDO_KEY) > storageBudgetBytes();
  if (overBudget !== wasOver) syncSaveBanner();
  if (typeof scheduleAutoBackup === 'function') scheduleAutoBackup();
  window.dispatchEvent(new Event('jabbity:saved'));
  return true;
}

/* the load-time doors for the two new collections, the same shape as cleanGroups: cap, clean
   each through its own declaration, drop what will not resolve. */
function cleanRuleList(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, Jab.limits.MAX_RULES).map(r => Jab.clean('rule', r)).filter(Boolean);
}

/* the rule ids a style lists are validated against the rules that actually loaded, which is
   why the rules come back first: a style naming a rule that is gone would otherwise keep the
   id, and rulesOf would skip it silently rather than the door reporting it. */
function cleanStyleList(arr, rulesIn) {
  if (!Array.isArray(arr)) return [];
  /* the rules are passed IN rather than read off state: during load the store is still being
     built, so state.rules is the previous one - validating against it would drop a style's
     whole list on the way in */
  const known = new Set((rulesIn || state.rules || []).map(r => r.rid));
  let shipped;
  return arr.slice(0, MAX_STYLES)
    .map(x => {
      const st = Jab.clean('style', x, { known: { rule: known } });
      if (!st) return null;
      // An explicit [] means the user has opened this style to every group.
      // Only pre-fits records inherit the shipped restrictions.
      if (!Array.isArray(x.fits)) {
        if (!shipped) shipped = shippedStyles().styles;
        const original = shipped.find(s => s.sid === st.sid);
        if (original) st.fits = original.fits.slice();
      }
      st.fits = (st.fits || []).filter(t => Jab.vocab.TYPES.includes(t));
      return st;
    }).filter(Boolean);
}

/* EVERY STYLE REFERENCE, SETTLED IN ONE PLACE. A group or a marker can name a style that is not
   there - a hand-edited store, or a Merge that brought the group and left the style behind - and
   the reference used to survive the load untouched while resolveLook quietly fell back to the
   default. Measured: the id came back off disk verbatim, Jab.validate said nothing, and the group
   was repainted. That is the same silent repaint the import fix was written to stop, arriving by
   a different door.
   NULLED, NOT DROPPED, AND SAID OUT LOUD. Null is a real value here - "whatever my group says" -
   so the group keeps its markers and falls back EXPLICITLY, and noteTrim reports it exactly as
   every other dropped thing is reported. Repairing without saying so would hide the fault that
   made it, which is what Jab.validate refuses to do; leaving it would keep a lie in the file. */
function reconcileStyleRefs(entries, groups, styles) {
  const known = new Set((styles || []).map(s => s && s.sid).filter(Boolean));
  let n = 0;
  for (const g of groups || []) if (g && g.styleId && !known.has(g.styleId)) { g.styleId = null; n++; }
  for (const e of entries || []) if (e && e.styleId && !known.has(e.styleId)) { e.styleId = null; n++; }
  if (n) noteTrim(n + (n === 1 ? ' style reference' : ' style references') + ' that pointed nowhere');
  return n;
}

// The budget constrains conveniences. The primary log is always attempted first.
let overBudget = false;

function storageBudgetBytes() {
  const mb = Number(state.settings.storageMb);
  return (Number.isFinite(mb) ? clamp(Math.round(mb), STORAGE_MB_MIN, STORAGE_MB_MAX) : 15)
    * 1024 * 1024;
}

// The budget includes the protected pre-update copy.
const STORAGE_KEYS = () => [STORE_KEY, UNDO_KEY, AUTO_KEY, AUTO_LIST_KEY, UPDATE_COPY_KEY];

function storageUsed(except) {
  let n = 0;
  for (const k of STORAGE_KEYS()) {
    if (k === except) continue;
    try { n += (Vault.storage.getItem(k) || '').length * 2; } catch (err) { /* unreadable is 0 */ }
  }
  return n;
}
