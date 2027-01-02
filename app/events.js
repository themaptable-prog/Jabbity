/* ---------- WHAT A TAP IS ----------
   The event model: what an event records, which marker and group it belongs to, when it counts as
   having happened, how many a group has room for, and the one function that writes a new one.

   REACHED IN BY THIRTY-SEVEN DECLARATIONS ACROSS SIX MODULES - filter, ladder, look, reports, the
   store and twenty-six in the shell - and out to four names in app.js: byId, isCircuit, mintId and
   satisfySchedule. That ratio is what a model looks like, and it is why this comes out ahead of
   any surface that reads it.

   IT LOADS ABOVE THE STORE. load() does not reach it today, and the placement is not built on
   that: save() and saveBlockedWhy() both do, homeOrphans does, and the cost of being wrong about
   which of those the boot path touches is a store that refuses to open. Nothing here is evaluated
   at load - every declaration is a function - so there is no cost to being early and a known cost
   to being late.

   THE EVENT INDEX IS BUILT PER RENDER AND THROWN AWAY WITH IT, for the reason written on the tint
   index: there is no invalidation to forget, so it cannot go stale behind an edit.

   TWO OF THE BANNER'S SEVENTEEN DECLARATIONS DID NOT COME.
   `overBudget` is the STORE's flag - app/store.js reads it in saveBlockedWhy and writes it in
   save - and it is declared in the shell only by accident of where it was typed. It belongs in
   app/store.js, above load()'s call site, and moving it there is its own change with its own
   temporal-dead-zone risk; it is not something to smuggle in with a model.
   `cleanList` had no callers - recorded here, in the rotation header and in C7, and left in place
   each time. It is deleted now, with the rest of the names nothing called. ladderSummaryFor,
   named beside it as the first such find, turned out NOT to be dead: checks/golden.js:971 calls
   it, and the sweep that reported it does not read checks/. */
'use strict';

/* ---------- tally groups (IDEA-31) ---------- */
/* E1: an event is {at, amount, unit} - when it happened, how much, and of what. The GROUP
   holds the default amount and the unit; a MARKER may override the amount, which is how a
   250ml marker and a 50ml marker give you a choice within one group. The unit is
   recorded at the tap, so renaming a group unit cannot convert old records. */
function tallyUnit(g) { return (g && g.tally && g.tally.unit) || 'unit'; }

/* the marker's OWN amount. Note the name: stage 0 renamed the entry's event list from tally to
   events with a prefix match, which silently caught tallyAmount too - readers became
   e.tallyAmount while sanitizeEntries still WROTE tallyAmount, so a marker's own amount was
   dropped on every save/load round trip. A rename by prefix is a rename of everything that
   starts with it. */
function tallyAmountOf(e) {
  if (Number.isFinite(e.tallyAmount)) return e.tallyAmount;          // the marker's own choice
  const g = groupOf(e);
  return (g && g.tally && Number.isFinite(g.tally.amount)) ? g.tally.amount : 1;
}

/* the marker no longer holds a list - the store does, and the marker is named ON the event */
function tallyEvents(e, ix) { return e ? eventsOfMarker(e.id, ix) : []; }

function sameDay(iso, day) { return new Date(iso).toDateString() === day; }

/* E6: "today" is an AMOUNT now, not a count of taps */
function tallyToday(e, ix) {
  const day = new Date().toDateString();
  const unit = tallyUnit(groupOf(e));
  return tallyEvents(e, ix).filter(ev => (!ev.unit || ev.unit === unit) && sameDay(ev.at, day))
    .reduce((n, ev) => n + (Number.isFinite(ev.amount) ? ev.amount : 1), 0);
}

/* WHAT WAS ADDED HERE RECENTLY (Hu, 2026-08-27): the group's own rolling window, not the
   calendar day - a dose at 23:55 used to vanish from the marker at midnight. recentMin 0 is
   ALWAYS: the lifetime total. Returns the number and the words for it, so every surface that
   says it says it the same way. */
function tallyRecent(e, g, ix) {
  const mins = (g && g.tally && Number.isFinite(g.tally.recentMin)) ? g.tally.recentMin : 15;
  const evs = tallyEvents(e, ix);
  /* the -Infinity cut IS the always case - the mutation sweep proved a separate mins===0 test
     beside it could not change any store's answer, and two guards for one idea is one too many */
  const now = Date.now();
  const cut = mins > 0 ? now - mins * 60000 : -Infinity;
  const unit = tallyUnit(g);
  const sum = evs.filter(ev => {
    const when = Date.parse(ev.at);
    return (!ev.unit || ev.unit === unit) && when >= cut && when <= now;
  })
    .reduce((n, ev) => n + (Number.isFinite(ev.amount) ? ev.amount : 1), 0);
  return { sum, mins, words: mins === 0 ? 'ever' : 'in ' + spanText(mins * 60000) };
}

function groupToday(g) {
  const day = new Date().toDateString();
  const unit = tallyUnit(g);
  return eventsOfGroup(g ? g.gid : null).filter(ev => (!ev.unit || ev.unit === unit) && sameDay(ev.at, day))
    .reduce((n, ev) => n + (Number.isFinite(ev.amount) ? ev.amount : 1), 0);
}

/* Each tap has its own identity, amount and unit. Rows may group them for display. */
function tallyAdd(e) { return addEvent(e); }

/* THE ONE PLACE AN EVENT'S GROUP IS RE-DERIVED. gid is a maintained copy of the marker's, not a
   frozen one (Hu reversed that at v2.85.0), so anything that moves a marker between groups has to
   bring its records - and three paths did not: the loader's orphan re-homing, a backup restore, and
   a group delete. Calling this after each of them is cheaper than remembering the rule three times.
   An event with no marker keeps whatever gid it has: nothing has moved, so nothing follows. */
function syncEventGroups() {
  let n = 0;
  for (const v of state.events) {
    if (isOrphanEvent(v)) continue;
    const m = byId(v.mid);
    if (m && v.gid !== m.gid) { v.gid = m.gid; n++; }
  }
  return n;
}

/* THE DATE A MARKER READS AS, and the only function allowed to answer it. Hu: the datetime that is
   reported is always from an EVENT, never from a marker; where a marker has no event, its create
   stamp is used for sorting. So this returns the most recent reported time of its records, and
   falls back to `created` only when there are none.

   DERIVED, NEVER STORED. Hu proposed a placeholder event held on the marker and replaced when a
   real one arrives - right about behaviour, expensive in where it lives: a stored non-event would
   count in the drawer total, consume the group's cap, sum into a tally, and need a migration to
   mint one per existing marker. Collapsed to the question it exists to answer, it is this. */
function reportedAt(m, ix) {
  if (!m) return 0;
  /* THE INDEX ALREADY WORKED THIS OUT, once, while it was walking every record anyway - see
     eventIndex below. Without one this walks the whole list and parses as it goes, which is the
     same answer at the cost the index exists to remove. */
  let best = ix ? ix.latest.get(m.id) : undefined;
  if (best === undefined) best = null;
  if (!ix) {
    for (const v of state.events) {
      if (v.mid !== m.id) continue;
      const t = new Date(v.at).getTime();
      if (!isNaN(t) && (best === null || t > best)) best = t;
    }
  }
  if (best !== null) return best;
  const c = new Date(m.created).getTime();
  return isNaN(c) ? 0 : c;
}

/* the same answer as an ISO string, for the readers that format rather than compare */
function reportedIso(m, ix) { return m ? new Date(reportedAt(m, ix)).toISOString() : ''; }

/* THE INDEX, and Hu's ruling R2: it is a PER-RENDER LOCAL, threaded through as a parameter -
   deliberately not a cached memo with an invalidation step. The ruling was made on reliability
   first: a local built at the top of a render cannot go stale, because there is nothing to
   forget to invalidate. The memo had a measured live risk - seventeen sites write state.events
   against invalidateSlots' twelve, and seven of them edit a date in place, which changes no
   length, so a length stamp is not an invalidator either.

   WHY IT IS NEEDED, measured at 200 markers and 8000 records: one renderStage made 800
   reportedAt calls - 6.4 million comparisons, 63 ms - and renderStage runs on every pointermove
   of a marker nudge, so that is a 16 fps ceiling on a gesture. One renderLadder made 200
   eventsOfMarker calls and 1400 reportedAt calls: 12.8 million comparisons, 202 ms. Building
   this costs 0.3 ms.

   AN EMPTY LIST, NEVER UNDEFINED. The filter it replaces returned [] for a marker with no
   records and for a marker the log has never held - a sample, a preview, the NO_MARKER sentinel
   - and every caller does .length or a for-of on the result. A Map that returned undefined there
   would not be slower, it would throw.

   AND IT ANSWERS THE DATE, rather than merely narrowing the list to search. The first cut of
   this only grouped the records, and reportedAt still cost 9 ms for 200 markers at 20,000
   records because every resolve re-parsed every ISO string it had just been handed - twice per
   marker per paint. Measured: renderStage was 53.5 ms with one age rule and 21.3 ms without, so
   thirty-two of those milliseconds were date PARSING rather than scanning. This walk is already
   touching every record; working out each marker's latest moment while it is here costs nothing
   and makes reportedAt a lookup. */
function eventIndex(events = state.events) {
  const of = new Map(), latest = new Map();
  for (const v of events) {
    let a = of.get(v.mid);
    if (!a) { a = []; of.set(v.mid, a); }
    a.push(v);
    /* the same test reportedAt applies, in the same place, so the two cannot drift: a date that
       cannot be parsed is SKIPPED rather than counted as the latest */
    const t = new Date(v.at).getTime();
    if (!isNaN(t)) {
      const cur = latest.get(v.mid);
      if (cur === undefined || t > cur) latest.set(v.mid, t);
    }
  }
  return { of: of, latest: latest };
}

/* the two questions the app actually asks of the list. Each takes the index when its caller has
   one and walks when it does not, so a call site nobody threaded is SLOW rather than wrong - and
   the rows that count whole-list walks per render are what stop slow going unnoticed. */
function eventsOfMarker(id, ix) {
  return ix ? (ix.of.get(id) || []) : state.events.filter(v => v.mid === id);
}

// Both quick editors start on the same record, even for tied timestamps.
// Once the user edits its time the popup keeps that precise record selected.
function markerEditRecord(id, eid = null) {
  if (eid) return state.events.find(v => v.eid === eid && v.mid === id);
  return eventsOfMarker(id).reduce((latest, v) =>
    !latest || Date.parse(v.at) >= Date.parse(latest.at) ? v : latest, null);
}

function eventsOfGroup(gid) { return state.events.filter(v => v.gid === gid); }

/* how many more a group can take, and whether it is full */
function groupEventRoom(gid) { return Math.max(0, MAX_TALLY - eventsOfGroup(gid).length); }

// Preflight the entire move. Exceeding a stored limit would make the next
// reload discard records or sites, even though the move looked successful.
function checkGroupCapacity(gid, markers) {
  const g = groupById(gid);
  if (!g) { toast('That medication is no longer available'); return false; }
  const moving = markers.filter(e => e.gid !== gid);
  if (!moving.length) return true;
  const ids = new Set(moving.map(e => e.id));
  const incoming = state.events.filter(v => v.gid !== gid && ids.has(v.mid));
  const extra = linkedFollowUps(ids, incoming).filter(link => link.g !== g).length;
  if (!hasReminderRoom(g, extra)) return false;
  if (incoming.length > groupEventRoom(gid)) {
    toast('“' + g.name + '” cannot take that many records. Nothing moved.');
    return false;
  }
  if (g.type === 'tally' && (moving.some(e => groupOf(e)?.tally && tallyUnit(groupOf(e)) !== tallyUnit(g))
      || incoming.some(v => v.unit && v.unit !== tallyUnit(g)))) {
    toast('Choose a tally with the same unit. Nothing moved.');
    return false;
  }
  if (g.type === 'tally' && (moving.some(e => e.quantity) || incoming.some(v => v.quantity))) {
    toast('Use a Series, Circuit or Countdown medication for these amounts.');
    return false;
  }
  return checkSiteCapacity(g, moving.filter(e => !e.archived).length);
}

function checkSiteCapacity(g, extra) {
  if (!g || !extra) return true;
  if (g.type === 'circuit') {
    if (!g.rotation || g.loop === 'complete' || g.rotation.order.length + extra > MAX_ORDER) {
      toast(g.loop === 'complete' ? circuitDoneText(g) : 'This circuit cannot accept another site. Its limit is ' + MAX_ORDER + '.');
      return false;
    }
  } else if (g.type === 'countdown' && Number.isFinite(g.start)
      && state.entries.filter(e => !e.archived && e.gid === g.gid).length + extra > g.start) {
    toast('This countdown is full. Increase the count in Medications first.');
    return false;
  }
  return true;
}

// Keep the fact that a slot was answered when its record is explicitly
// deleted, but never leave a reference to a record that no longer exists.
function removeEvents(matches) {
  const removed = new Set();
  state.events = state.events.filter(v => {
    if (!matches(v)) return true;
    removed.add(v.eid);
    return false;
  });
  for (const o of state.occurrences) if (removed.has(o.eid)) o.eid = null;
  for (const r of state.responses) if (removed.has(r.eid)) r.eid = null;
  for (const g of state.groups) {
    for (const f of g.followUps || []) if (removed.has(f.eid)) f.eid = f.mid = null;
  }
}

// A corrected timestamp can move the answer between fixed schedule slots.
// Preserve ignored slots and the immutable time of creation. If another tap
// answered the old slot, keep its answer and point to that tap instead.
function setEventTime(record, iso) {
  if (!record || !iso || !Number.isFinite(Date.parse(iso))) return false;
  const ev = state.events.find(v => v.eid === record.eid);
  if (!ev) return false;
  const next = new Date(iso).toISOString();
  if (next === ev.at) return true;
  const g = groupById(ev.gid);
  const prior = slotAnswered(g, ev.at);
  const target = slotAnswered(g, next);
  // Only legacy Series slots were inferred solely from the time. Editing
  // a linked record must never transfer the answer to another reminder.
  if (!ev.timing && prior !== target && g?.type === 'series' && !g.schedule?.sid && !ev.pendingLocation && !ev.placedAt
      && !state.responses.some(r => r.eid === ev.eid && (r.rid || r.sid))) {
    const old = state.occurrences.find(o => o.eid === ev.eid && g && answersSchedule(g, o)
      && o.handled === 'actioned' && o.at === prior);
    const alternate = old && state.events.find(v => v !== ev && v.gid === ev.gid && slotAnswered(g, v.at) === prior);
    if (old && !alternate) state.occurrences.splice(state.occurrences.indexOf(old), 1);
    if (target && !satisfySchedule(ev.gid, next, ev.eid)) {
      if (old && !alternate) state.occurrences.push(old);
      toast('This schedule is full. The record time did not change.');
      return false;
    }
    if (alternate) old.eid = alternate.eid;
    if (old) {
      // A legacy manual answer has a matching History row as well.
      const response = state.responses.find(r=>!r.sid && !r.rid && r.gid===ev.gid &&
        r.kind==='actioned' && r.eid===ev.eid && r.at===prior);
      if (response && alternate) Object.assign(response,{eid:alternate.eid,mid:alternate.mid});
      else if (response) state.responses.splice(state.responses.indexOf(response),1);
    }
  }
  ev.at = next;
  return true;
}

function canRecordInGroup(g) {
  if (isCircuit(g) && (!g.rotation || g.loop === 'complete' || circuitPlacing(g))) {
    toast(g.loop === 'complete' ? circuitDoneText(g) : 'Finish laying out this circuit before recording.');
    return false;
  }
  if (g && groupEventRoom(g.gid) <= 0) {
    toast('“' + (g.name || 'This medication') + '” has reached its limit of ' +
      MAX_TALLY.toLocaleString() + ' records. Start a new medication to keep going.');
    return false;
  }
  return true;
}

// Gather an observation before changing the map or advancing a turn. A
// cancelled prompt leaves no marker, usage count or schedule answer behind.
function recordWithQuantity(g, marker, done, forceAsk = false) {
  if (!g?.quantity || g.type === 'tally' || (!forceAsk && !needsQuantityPrompt(g, marker))) return done({});
  if (appLocked || !canRecordInGroup(g)) return false;
  const snapshot = histSnap;
  const context = () => JSON.stringify([g.quantity, marker?.quantity, state.settings.activeGid, side,
    g.courseProgress, g.loopsDone, g.rotation?.lastId, g.rotation?.skipId, g.rotation?.order]);
  const original = context();
  let used = false;
  window.promptQuantity(g, marker, quantity => {
    if (used || appLocked) return;
    used = true;
    if (groupById(g.gid) !== g || (marker && (byId(marker.id) !== marker || groupOf(marker) !== g)) ||
        histSnap !== snapshot || context() !== original) {
      toast('The site or medication changed. Review it and try again.');
      return;
    }
    done({quantity:quantity ?? null});
  });
  return false;
}

// A missing option means use the current default. Explicit null means
// the user chose to leave the amount unrecorded. Zero is an observation.
function validRecordQuantity(q) {
  return q == null || (quantityValue(q.value) !== null && (q.unit===null || typeof q.unit === 'string' &&
    q.unit.trim().length > 0 && q.unit.length <= Jab.limits.UNIT_MAX && !/[\u0000-\u001f\u007f]/.test(q.unit)));
}

/* the ONE place an event is made. Refuses at the cap rather than dropping the oldest, and says
   how much room is left. Returns the event, or null when the group is full. */
function addEvent(marker, opts) {
  const g = marker ? groupOf(marker) : null;
  const gid = g ? g.gid : null;
  if (!marker || marker.id === NO_MARKER_ID || byId(marker.id) !== marker || !canRecordInGroup(g)) return null;
  const tally = g?.type === 'tally';
  const quantity = tally ? null : opts?.quantity !== undefined ? opts.quantity :
    g?.quantity?.mode === 'default' ? quantityOf(g, marker) : null;
  if (!validRecordQuantity(quantity)) { toast('Check the amount and unit.'); return null; }
  const amount = opts?.amount ?? (tally ? tallyAmountOf(marker) : 1);
  const now = new Date().toISOString();
  const ev = {
    eid: mintId(), gid, mid: marker ? marker.id : null,
    /* both start the same and only one of them can ever change again */
    at: (opts && opts.at) || now,
    created: (opts && opts.created) || (opts && opts.at) || now,
    amount: clamp(Math.round(amount) || 1, 1, TALLY_MAX)
  };
  if (opts?.holdClock) ev.holdClock=true;
  if (opts?.unit || tally) ev.unit = opts?.unit || tallyUnit(g);
  if (quantity) ev.quantity = {value:quantityValue(quantity.value),unit:quantity.unit?.trim()??null};
  /* a circuit event carries where round the loop it was - the ring can be reordered later, so
     this is recorded now rather than derived at read time */
  if (isCircuit(g) && marker) {
    const at = g.rotation.order.indexOf(marker.id);
    if (at >= 0) ev.pos = at + 1;
  }
  state.events.push(ev);
  /* RECORDING IS WHAT A SCHEDULE EXPECTS, so recording answers it. Without this the queue
     counted up while the user kept every appointment, and the only way to clear a slot was a
     button that wrote it off with no record behind it. */
  // Match the still-current turn before advancing it. A direct reply and
  // an off-order one-off must never consume a second scheduled time.
  if (opts?.timingPlan) recordTiming.apply(opts.timingPlan,ev);
  else if (!opts?.noMatch) satisfySchedule(gid, ev.at, ev.eid);
  if (!opts?.extraRecord && opts?.timingPlan?.complete!==false && g?.type === 'countdown' && !countdownDone(g) && courseProgress(g) < Jab.limits.COUNTDOWN_MAX) {
    g.courseProgress = ev.courseStep = courseProgress(g) + 1;
  }
  const left = groupEventRoom(gid);
  if (gid && left && left <= 250) {
    toast('“' + (g.name || 'This medication') + '” has ' + left.toLocaleString() +
      ' records left before it is full.');
  }
  return ev;
}
