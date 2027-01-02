/* ---------- WHAT A MARKER IS ----------
   The marker model: which markers are active, archived or a tally's members; what a marker is
   called and what number it wears; where it sits on its rung; and every way one is made, moved,
   locked, archived or taken away.

   THE MOST-REACHED THING LEFT IN THE PROGRAM - sixty-nine declarations across eight modules ask
   it something, fifty-five of them in the shell. byId alone is the question the whole app asks
   most often.

   IT TOOK TWO NEIGHBOURING SECTIONS WITH IT, AND THAT WAS MEASURED BOTH WAYS. The 26 declarations
   under 'model helpers' alone reach out to EIGHTEEN names in the shell. Adding mintId and the
   thirteen of 'FEAT-14 / FEAT-16: number and cycle resolution' takes that DOWN to thirteen while
   what reaches in goes from 63 to 69. Adding code and removing crossings is the same signal that
   merged the style model into the resolver: it was one thing filed as three.

   THE THIRTEEN THAT REMAIN ARE THE SHELL'S BY RIGHT. Seven are the current interaction - activeId,
   activeLandId, movingId, placePopId, pulseId, selection, side - which is what the person is doing
   right now rather than what the log contains. Four are repainting and dismissing: renderAll,
   renderStage, repositionPlacePop, cancelMove. The last two, labelOf and groupCountCache, sit in
   THE RESOLVER and go when it does.

   IT DID NOT MERGE WITH app/events.js, and that was measured rather than assumed too. A marker and
   a tap are different records, and the dependency between them runs one way: this file asks events
   five things - addEvent, eventsOfMarker, reportedAt, tallyAmountOf, tallyUnit - and events asks
   this file two, byId and mintId. A one-directional layering with five names is ordinary; the
   style model merged because its crossings ran BOTH ways on a single question.

   IT LOADS ABOVE THE STORE, like the event model and for the same reason: save() reaches it, and
   the cost of being wrong about what the boot path touches is a store that refuses to open.
   Nothing here is evaluated at load - slotCache starts empty and invalidateSlots clears it, the
   per-render cache pattern this project uses everywhere so that nothing can go stale behind an
   edit. */
'use strict';

/* ---------- ids: unique through any in-app path ---------- */
function mintId() {
  const exists = id => state.entries.some(e => e.id === id) || state.events.some(v => v.eid === id);
  let id;
  do {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      id = crypto.randomUUID();
    } else {
      state.settings.seq = (state.settings.seq || 0) + 1;
      id = 'j-' + Date.now().toString(36) + '-' + state.settings.seq.toString(36) + '-' +
        Math.random().toString(36).slice(2, 6);
    }
  } while (exists(id));
  return id;
}

/* ---------- model helpers ---------- */
const actives = () => state.entries.filter(e => !e.archived);

const archivedList = () => state.entries.filter(e => e.archived);

const byId = id => (id === NO_MARKER_ID ? NO_MARKER : state.entries.find(e => e.id === id));

/* E4: a tally marker is placed once and counts events - it takes no part in the series push
   order, so it holds no rung. Rung is a position within the SERIES markers only, which is
   what lets the tally block sit above them in the ladder without renumbering anything. */
const isTallyEntry = e => { const g = groupOf(e); return !!(g && g.type === 'tally'); };

const seriesActives = () => actives().filter(e => !isTallyEntry(e));

const tallyActives = () => actives().filter(e => isTallyEntry(e));

/* BUG-18: rung used to cost two full array builds and a linear id lookup on EVERY call -
   byId scanned the log, seriesActives() allocated the actives array and then a second one
   without the tallies, and only then did it search. Called once per marker (the map, the
   ladder badges, a CSV column) that made rendering quadratic on a long log.
   One pass, no allocation, and it stops at the marker it was asked about. */
const tallyGids = () => {
  const s = new Set();
  for (const g of state.groups) if (g.type === 'tally') s.add(g.gid);
  return s;
};

const rungOf = id => {
  const tal = tallyGids();
  let n = 0;
  for (const e of state.entries) {
    if (e.archived || (e.gid && tal.has(e.gid))) continue;   // as isTallyEntry, without the lookup
    n++;
    if (e.id === id) return n;
  }
  return 0;   // archived, a tally marker, or gone
};

/* every rung in one pass, for the callers that need one per row. Same numbering as rungOf:
   ids absent from the map hold no rung. */
function rungMap() {
  const tal = tallyGids();
  const map = new Map();
  let n = 0;
  for (const e of state.entries) {
    if (e.archived || (e.gid && tal.has(e.gid))) continue;
    map.set(e.id, ++n);
  }
  return map;
}

function round2(n) { return Math.round(n * 100) / 100; }

/* invariant: actives (in ladder order) first, archived at the tail */
function normalize() { state.entries = [...actives(), ...archivedList()]; }

function addEntry(xPct, yPct, opts) {
  /* A FINISHED COURSE REUSES RATHER THAN GROWS (Hu's ruling). The group keeps exactly its
     course total for life: the marker used longest ago moves here and records here, so the
     numbers hold still and the number tells you where in the course you are. Placing a
     fourth marker on a course of three used to leave two of them wearing the number 1. */
  const cdG = groupById(opts?.gid || state.settings.activeGid) || homeGroup();
  const pending = opts?.pendingEvent;
  if (pending && (!opts.noEvent || pendingRecord(pending.eid) !== pending || pending.gid !== cdG.gid ||
      !['series','countdown'].includes(cdG.type))) return null;
  if (!opts?.noEvent && !canRecordInGroup(cdG)) return null;
  if (isCircuit(cdG) && !checkSiteCapacity(cdG, 1)) return null;
  if (!pending && cdG.type === 'countdown' && countdownDone(cdG)
      && Number.isFinite(xPct) && !(opts && opts.gid && opts.gid !== cdG.gid)) {
    return reuseCountdownMarker(cdG, xPct, yPct, opts);
  }
  if (!opts?.noEvent && opts?.quantity === undefined && needsQuantityPrompt(cdG, null)) {
    recordWithQuantity(cdG, null, result => addEntry(xPct, yPct, {...opts,gid:cdG.gid,...result}));
    return null;
  }
  if (opts?.manualTap && !opts.noEvent) {
    recordTiming.map(cdG,null,choice=>addEntry(xPct,yPct,{...opts,...choice,manualTap:false,gid:cdG.gid}));
    return null;
  }
  // Validate before enrolling the new marker or reserving a course number.
  const quantity = opts?.noEvent || cdG.type === 'tally' ? null :
    opts?.quantity === undefined ? quantityOf(cdG, null) : opts.quantity;
  if (!validRecordQuantity(quantity)) { toast('Check the amount and unit.'); return null; }
  if (cdG.type === 'countdown') cdG.courseProgress = courseProgress(cdG);
  const commit = beginMapActivity(cdG);
  let recorded;
  if (!pending?.placeSeq) state.settings.placeSeq = (state.settings.placeSeq || 0) + 1;
  const hasPos = Number.isFinite(xPct);
  const at0 = opts?.timingPlan?.now || new Date().toISOString();
  const e = {
    id: mintId(), created: at0, side,
    /* THE GOLDEN SET (REF-33): the marker and its events are separate things. Placing on an open
       series records one event at the same moment; the circuit's layout state records none, and
       passes events: [] here. e.created is when the MARKER was placed either way, and nothing
       edits it. */
    x: hasPos ? round2(clamp(xPct, 0, 100)) : null,
    y: hasPos ? round2(clamp(yPct, 0, 100)) : null,
    label: '', note: '', look: null, size: null,
    seq: pending?.placeSeq || state.settings.placeSeq, pin: null, archived: false,
    gid: null                     // set below - C4: a marker always belongs to a group
  };
  e.gid = cdG.gid;
  // FEAT-26: through the one join door - pin clash, rotation enrolment, events' gid
  assignGroup(e, e.gid);
  if (pending) {
    // Preserve the order reserved at completion even if markers are placed
    // out of order. Do not disturb the relative order of other markers.
    let index = 0;
    state.entries.forEach((prior, i) => {
      if (!prior.archived && prior.gid === e.gid && prior.seq > e.seq) index = i + 1;
    });
    state.entries.splice(index, 0, e);
    const links = [...state.responses, ...(cdG.followUps || [])].filter(r => r.eid === pending.eid);
    const previous = links.map(r => r.mid);
    const prior = {...pending};
    links.forEach(r => { r.mid = e.id; });
    Object.assign(pending,{mid:e.id,pendingLocation:false,placedAt:at0});
    if (!commit(() => {
      state.entries.splice(index, 1);
      delete pending.placedAt;
      delete pending.deadCopy;
      Object.assign(pending,prior);
      links.forEach((r,i) => { r.mid = previous[i]; });
    })) return null;
  } else {
    state.entries.unshift(e);
    // Circuit layout and Tally placement create just a marker.
    if (!opts?.noEvent) recorded = addEvent(e, { ...opts, at:e.created, quantity });
    if (!commit(() => state.entries.shift())) return null;
  }
  pulseId = e.id;
  setActive(e.id);
  if (hasPos) { hotId = e.id; clearTimeout(hotTimer); hotTimer = setTimeout(() => { hotId = null; }, 8000); }
  placePopId = null;   // a new marker owns the popup; never leave it pointing at the old one
  renderAll();
  // G2: the popup no longer appears on placement. A toast naming the group replaces the
  // only confirmation you had that a marker was recorded, and it carries Undo.
  if (hasPos && !(opts && opts.quiet)) {
    const gN = groupOf(e);
    mapRecordToast(recorded, (opts?.noEvent ? 'Marker placed in ' : 'Recorded in ') + (gN ? gN.name : homeGroup().name));
  }
  return e;
}

/* IDEA-05: the marker just placed stays adjustable for a few seconds */
let hotId = null, hotTimer = null;

function nudgeHot(dx, dy) {
  // (the popup is repositioned at the end of a successful nudge - see below)
  const e = hotId && byId(hotId);
  if (!e || e.x === null) return false;
  e.x = round2(clamp(e.x + dx, 0, 100));
  e.y = round2(clamp(e.y + dy, 0, 100));
  save(); renderStage(); repositionPlacePop(); renderLadder();
  return true;
}

function moveToRung(id, rung) {
  // J3: rung is a position among the SERIES markers, so the move works in that partition -
  // splicing into actives() moved the marker to the wrong place, or nowhere, once a tally
  // marker sat in the array
  const e = byId(id);
  if (!e || e.archived || isTallyEntry(e) || id === NO_MARKER_ID) return;
  const series = seriesActives();
  const target = clamp(Math.round(rung), 1, series.length);
  if (series[target - 1] === e) return;
  const without = series.filter(x => x.id !== id);
  without.splice(target - 1, 0, e);
  const tallies = tallyActives();
  state.entries = [...tallies, ...without, ...archivedList()];
  invalidateSlots();
}

function archiveEntry(id) {
  const e = byId(id); if (!e || e.archived) return;
  e.archived = true; normalize();
  dropFromRotations(id);        // B4: an archived marker is not a site the rotation can offer
}

function canRestoreMarkers(markers) {
  const counts = new Map();
  for (const e of markers) counts.set(e.gid, (counts.get(e.gid) || 0) + 1);
  for (const [gid, count] of counts) if (!checkSiteCapacity(groupById(gid), count)) return false;
  return true;
}

function unarchiveEntry(id) {
  const e = byId(id); if (!e || !e.archived) return;
  e.archived = false;
  state.entries = state.entries.filter(x => x.id !== id);
  state.entries.splice(actives().length, 0, e); // bottom rung
  /* BUG-58: while it was away another marker may have taken its locked number. The one that
     stayed live keeps it - a returning marker cannot evict a number in use, and two markers
     drawn with the same digit is the state this prevents. */
  invalidateSlots();
  if (e.pin !== null) {
    const taken = state.entries.some(x => x !== e && !x.archived && x.gid === e.gid && x.pin === e.pin);
    if (taken) e.pin = null;
  }
  /* BUG-64: archiveEntry drops a site from its rotation, so restoring it must offer it back -
     otherwise the rotation quietly shrinks every time a site is rested, which is the exact
     over-use a rotation exists to prevent. Its old position is gone, so it returns at the end. */
  const g = groupOf(e);
  if (g && g.rotation && Array.isArray(g.rotation.order) && !g.rotation.order.includes(e.id)) {
    g.rotation.order.push(e.id);
  }
  normalize();
}

/* Hu 2026-08-14: deleting a marker ASKS what to do with its events - remove them too, or keep
   them with no marker. Keeping is why an event's mid is nullable at all: "no event without a
   marker" governs CREATION, not persistence, so an event may outlive the marker that made it but
   nothing can ever make one without one. Silent either way would be wrong - one choice loses
   history, the other leaves records with nothing to point at. */
async function deleteEntryAsking(id) {
  const plan = await confirmMarkerDeletion([id]);
  if (!plan) return false;
  if (plan.keep) dropEventMarker(id);
  deleteEntry(id);
  return true;
}

function dropEventsOf(id) { removeEvents(v => v.mid === id); }

/* KEEPING THE RECORDS OF A DELETED MARKER. It used to null the mid, which destroyed the identity
   of the marker at the exact instant that identity started to matter - nothing downstream could then
   say what the orphan had been attached to. The reference moves to the sentinel and the copy is
   frozen where it stands: this is the one moment deadCopy stops being refreshed. */
function dropEventMarker(id) {
  const m = byId(id);
  const copy = m ? { id: id, name: markerName(m) } : { id: id };
  for (const v of state.events) if (v.mid === id) { v.deadCopy = copy; v.mid = NO_MARKER_ID; }
}

/* what a person would call this marker - its label if it has one, else the number the ladder and
   the map both show for it */
function markerName(m) {
  if (!m) return '';
  const own = labelOf(m);   // the live group label counts as the name the map shows
  if (own) return own;
  const g = groupOf(m);
  if (g && g.type === 'tally') return tallyAmountOf(m) + ' ' + tallyUnit(g);
  /* Stage 1: the number a marker is CALLED is the number its face WEARS - the per-group slot,
     pin included. The old numberFor(global rung) hybrid diverged the moment a second series
     group or a pin existed. */
  const sl = slotOf(m.id);
  return '#' + (sl ? sl.num : numberFor(rungOf(m.id), g));
}

function deleteEntry(id) {
  if (!id || id === NO_MARKER_ID) return;
  /* events go with the marker unless something has already cut them loose. deleteEntryAsking
     nulls their mid first when the user chooses to keep them, so by the time it reaches here
     there is nothing left matching this id - which makes "keep" and "delete" one code path and
     leaves no route that can orphan an event without being asked. */
  dropEventsOf(id);
  for (const g of state.groups) {
    for (const f of g.followUps || []) if (f.mid === id) f.mid = null;
  }
  state.entries = state.entries.filter(e => e.id !== id);
  selection.delete(id);
  dropFromRotations(id);        // B4: a deleted marker must leave the rotation it was in
  /* A21: a pending move must not outlive the marker it was moving. Right-clicking during a move
     opens the action menu, and deleting from there left movingId pointing at nothing while the
     banner still asked for a new marker - and the next tap on the body was eaten by that move. */
  if (movingId === id) cancelMove(false);
  if (placePopId === id) closePlacePop();
  if (activeId === id) setActive(null);
  if (hotId === id) hotId = null;
  invalidateSlots();
}

/* FEAT-16: pin this marker's number. No other marker may take it — they flow around it
   as markers are added and deleted. */
function lockEntry(id) {
  const e = byId(id), s = slotOf(id);
  if (e && s) e.pin = s.num;
}

function unlockEntry(id) {
  const e = byId(id);
  if (e) e.pin = null;
}

const knownLabels = () => [...new Set(state.entries.map(e => e.label).filter(Boolean))].sort();

/* FEAT-22: remember which marker was last touched or changed */
/* THE ACTIVE SPOT, and the moment it BECOMES active. Being active is a state and the ring
   says so; arriving is an event and the animation says that. Noting it here rather than at the
   seven call sites means every route - a tap, a placement, a duplicate, the action menu, the
   marker's own page - acknowledges itself the same way. It is noted only on a CHANGE: setting
   the same id again (a second tap, a page reopened, a repaint) must not replay it. */
function setActive(id) {
  if (id && id !== activeId) activeLandId = id;
  activeId = id;
}

/* ---------- FEAT-14 / FEAT-16: number and cycle resolution ---------- */
/* WHAT A NUMBER MEANS IS THE TYPE'S TO SAY. There were three app-wide settings here -
   cycleMode, numberStart and numberDir - and between them they produced four behaviours the
   user had to assemble by hand from two unrelated menus. They are the group's now, derived
   from its type and its ordering, and nobody assembles anything:

     series    increasing   the oldest is 1 and nothing renumbers
     series    decreasing   the newest is always 1, everything renumbers behind it
     countdown decreasing   the course total, then each next one lower
     countdown increasing   1 upward, stopping at the course total
     circuit   -            ring order
     tally     -            no number at all; the slot carries the amount

   idx is the 0-based position in the group's own count, not the ladder rung. */
const orderingOf = g => (g && g.ordering === 'decreasing') ? 'decreasing' : 'increasing';

/* WHERE A MARKER SITS IN ITS CIRCUIT'S RING, 1-based, or 0 when it is not in one. The ring IS
   the circuit's order - a circuit numbered off the ladder wore digits that contradicted the
   sequence it exists to walk. */
function ringPos(g, id) {
  if (!g || g.type !== 'circuit' || !g.rotation) return 0;
  const i = g.rotation.order.indexOf(id);
  return i < 0 ? 0 : i + 1;
}

function numberForIndex(idx, g) {
  /* a countdown counts its course DOWN from the total, or UP to it as a limit. Everything
     else counts from 1 - there is no start setting left to disagree with the type. */
  if (g && g.type === 'countdown') {
    /* NO TOTAL YET is the state a countdown is BORN in - newGroup makes it, the card sets the
       total afterwards. Falling back to the cap numbered those markers 10000, 9999, 9998.
       Until a total is set a countdown simply counts, like anything else. */
    if (!Number.isFinite(g.start)) return idx + 1;
    if (orderingOf(g) === 'decreasing') {
      /* placing more than the course holds is the user's business - the course total does not
         move for a delete, so over-running is reachable and ordinary. What it must not do is
         count through zero into negatives, which is not a countdown; it stops at 1 and the
         card says the course is finished. */
      return Math.max(1, g.start - idx);
    }
    /* counting UP, the total is the LIMIT: the plan's "1 upward, stops at the limit" */
    return Math.min(g.start, idx + 1);
  }
  return idx + 1;
}

function numberFor(rung, g) { return numberForIndex(rung - 1, g); }

/* WHICH MARKER THE NEXT TAP REUSES, once the course is run. The one used longest ago, so the
   loop walks the course in the order it was laid and comes back round to the start. */
function countdownReuseTarget(g) {
  if (!g || g.type !== 'countdown' || !countdownDone(g)) return null;
  const mine = seriesActives().filter(e => e.gid === g.gid);
  if (!mine.length) return null;
  const ix = eventIndex();
  let best = null, bestAt = null;
  for (const e of mine) {
    const at = reportedAt(e, ix);
    if (bestAt === null || at < bestAt || (at === bestAt && e.seq < best.seq)) { bestAt = at; best = e; }
  }
  return best;
}

/* THE REUSE ITSELF. It moves and records; it never creates.
   A REUSE IS A PLACEMENT, so it does everything a placement does. The first cut did only the
   half that shows on the body map: the marker moved, and the marker placed on the tap BEFORE it
   was still the active one and still the one the arrow keys adjusted. Every line past the move
   is addEntry's own housekeeping, kept in step with it deliberately. */
function reuseCountdownMarker(g, x, y, opts) {
  const e = countdownReuseTarget(g);
  if (!e) { toast('This course is complete. Extend it in Medications before adding another step.'); return null; }
  if (!opts?.noEvent && opts?.quantity === undefined && needsQuantityPrompt(g, e)) {
    recordWithQuantity(g, e, result => reuseCountdownMarker(g, x, y, {...opts,...result}));
    return null;
  }
  const commit = beginMapActivity(g);
  const prior = {side:e.side,x:e.x,y:e.y};
  const recorded = opts?.noEvent ? null : addEvent(e, {quantity:opts?.quantity});
  if (!opts?.noEvent && !recorded) return null;
  e.side = side;
  e.x = round2(clamp(x, 0, 100));
  e.y = round2(clamp(y, 0, 100));
  if (!commit(() => Object.assign(e,prior))) return null;
  pulseId = e.id;
  setActive(e.id);
  hotId = e.id; clearTimeout(hotTimer); hotTimer = setTimeout(() => { hotId = null; }, 8000);
  placePopId = null;   // a reuse owns the popup too; never leave it pointing at the old marker
  invalidateSlots();
  renderAll();
  /* toastU, not toast: this is the ONE placement that overwrites. The position this marker held
     on the last lap is not recoverable any other way, so the way back is offered where the
     overwrite is announced. */
  if (!(opts && opts.quiet)) {
    mapRecordToast(recorded, 'Reused ' + markerName(e) + ' \u2014 a course of ' + g.start + ' keeps its ' + g.start
      + ' markers');
  }
  return e;
}

function countdownDone(g) {
  if (!g || g.type !== 'countdown') return false;
  const total = Number.isFinite(g.start) ? g.start : 0;
  if (!total) return false;
  return courseProgress(g) >= total;
}

function cycle(list, idx) { return list[((idx % list.length) + list.length) % list.length]; }

/* FEAT-16: which slot each active marker holds.
   DECREASING walks the ladder, so placing a marker renumbers everything below it and the
   newest is always first. INCREASING walks placement order, so the oldest is first and an
   existing marker keeps its number when one is appended. Each group answers for itself now;
   this used to be one app-wide switch called cycleMode, whose two values were measured to mean
   exactly these two things.
   A pinned marker keeps its number and reserves it - everyone else flows around it. */
let slotCache = null;

function invalidateSlots() { slotCache = null; groupCountCache = null; }

// Pending completions reserve their place in the numbering without adding
// a visible marker. Keep any user-defined ladder order for descending Series.
function numberedOrder(g, list, pending) {
  const bySequence = (a,b) => (a.seq || 0) - (b.seq || 0);
  if (g?.type === 'countdown' || orderingOf(g) === 'increasing') {
    return list.concat(pending || []).sort(bySequence);
  }
  if (!pending) return list;
  // Inserting a pending marker puts it after all later markers in this
  // group. Merge from the bottom to apply the same rule in one pass.
  const order = [];
  pending.sort(bySequence);
  let index = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    while (pending[index] && pending[index].seq < list[i].seq) order.push(pending[index++]);
    order.push(list[i]);
  }
  return order.concat(pending.slice(index)).reverse();
}

/* F1/F2: numbering runs PER GROUP. "The next integer" in the copy rule means the next one
   in the incoming marker's own group, which is also what keeps two groups from disturbing
   each other's numbers. A pinned marker reserves its number within its own group only. */
function slots() {
  if (slotCache) return slotCache;
  const map = new Map();
  const byGroup = new Map();
  for (const e of seriesActives()) {
    const k = e.gid || '';
    if (!byGroup.has(k)) byGroup.set(k, []);
    byGroup.get(k).push(e);
  }
  const unplaced = new Map();
  for (const ev of state.events) {
    if (!ev.pendingLocation || !ev.placeSeq || !byGroup.has(ev.gid)) continue;
    if (!unplaced.has(ev.gid)) unplaced.set(ev.gid, []);
    unplaced.get(ev.gid).push({seq:ev.placeSeq});
  }
  for (const [gid, list] of byGroup) {
    const g = gid ? groupById(gid) : null;
    /* A COUNTDOWN IS WALKED ALONG ITS COURSE. "Starts at its start, each next one lower" is
       about the order they were PLACED, so a countdown always walks placement order and its
       ordering decides only which way the numbers run. A series walks the ladder when it is
       decreasing, because there the newest is meant to be first. */
    const order = numberedOrder(g, list, unplaced.get(gid));
    const reserved = new Set(list.filter(e => Number.isFinite(e.pin)).map(e => e.pin));
    /* Q6/Q8: the group's own ladder - position 1 is this GROUP's newest, whatever the ordering
       does to the numbering order. The per-group position rule and the per-group map cap both
       read it, so "the group's Nth" means one thing everywhere. */
    const gposOf = new Map(list.map((e, i) => [e.id, i + 1]));
    let i = 0;
    for (const e of order) {
      /* a circuit wears its RING position, whatever order the walk happens to be in - the ring
         is the thing the group is for, and a number that disagreed with it was noise */
      const rp = ringPos(g, e.id);
      if (rp) {
        map.set(e.id, { num: rp, idx: rp - 1, gid, gpos: gposOf.get(e.id) });
        continue;
      }
      const gpos = gposOf.get(e.id);
      if (Number.isFinite(e.pin)) { map.set(e.id, { num: e.pin, idx: null, gid, gpos }); continue; }
      let num;
      /* THE SEQUENCE DOES NOT ALWAYS ADVANCE, and this walk used to assume it did. numberForIndex
         SATURATES for a countdown on purpose - decreasing stops at 1 rather than counting through
         zero into negatives, increasing stops at the course total - so once a marker pins the
         saturated value there is no further number to step to, and `while (reserved.has(num))`
         span for ever. Measured: four live markers on a course of three, numbers 1,2,3,1, lock
         the one wearing 1, and slots() never returned. Worse than a freeze, because lockEntry
         writes the pin and save() completes BEFORE the render hangs - the store was written with
         the pin in it and every later boot hung on the same walk. An unrecoverable log, reached
         from the ordinary marker menu.
         WHEN IT STOPS ADVANCING, THE NUMBER REPEATS - which is what an over-run course already
         does by design: two markers wearing 1 is the saturation working, not a fault. Giving up
         here duplicates a pinned number, and that is the honest answer; the alternative is a
         number the course could never give. */
      let last = null;
      do {
        num = numberForIndex(i, g);
        i++;
        if (num === last) break;
        last = num;
      } while (reserved.has(num));
      if (e.id) map.set(e.id, { num, idx: i - 1, gid, gpos });
    }
  }
  slotCache = map;
  return map;
}

const slotOf = id => slots().get(id) || null;

/* BUG-72's isGroupNewest stood here, and the slot's `newest` field with it - "is this marker the
   newest one in its OWN group?". Nothing called either. What BUG-72 was about is answered by the
   per-group POSITION now: app/look.js decides `first` by pos === 1, and gpos is what carries it.
   The field was written at three sites and read at one, and that one was this. */

/* ---------- WHERE A MARKER SITS, AND WHAT NUMBER IT WEARS ----------
   A marker's place in its own group, how many its group holds, the number it shows and the two
   rules about when that number is hidden or moved.

   IT WAS UNDER A BANNER READING THE RESOLVER, and the resolver left for app/look.js in A1. What
   the heading described has not been there for eleven batches; these are numbering, and numbering
   is already here - slots, slotOf, numberFor and numberForIndex came out with the marker model
   in C11.

   THE PROOF IT BELONGS HERE WAS ALREADY IN THIS FILE. `invalidateSlots` reads
   `slotCache = null; groupCountCache = null;` - the cache and the line that clears it were in
   different files, four thousand lines apart, and only one of them moved in C11. A cache whose
   invalidator lives elsewhere is a stale read waiting for someone to add a second one.

   `labelOf` came for the same reason: `markerName` calls it, and markerName is here.

   app/look.js READS THREE OF THESE - numberOf, markerPos and groupCount, from resolveLook and
   paintRule - and it loads after this file, so the reference runs backwards, which is the
   direction that cannot be caught out by a temporal dead zone. */

/* ---------- STAGE 1 (groups review, D): one resolution story, told once ----------
   Top-down, first hit wins, the ruled order: the marker's own value > its group's (the five
   look fields behind the one Own-look gate) > a matching rule > the app-wide layer. The
   colour chain ends in two app layers before its default: the newest-marker colour, then the
   colour source - the cycle at this marker's slot, or the single colour. A tally or archived
   marker holds no slot, so those layers pass and its resting colour is the floor's: the old
   three branches' differences are DATA now (no slot, no cycle), not divergent code paths.
   FEAT-14 kept: the cycle governs every style, numbers and symbols take the chosen colours
   too. IDEA-20 kept: a group's own style beats rules and app-wide settings. R6 kept: rules
   apply to archived and tally markers - and the CALLER's word about the rule layer is final
   for every kind now (replay hands null; it used to be honoured only for live series).
   Hu's lock ruling kept: THE LOCK IS THE NUMBER, AND ONLY THE NUMBER - a pinned marker's
   face follows its position (ci falls back to rung-1 when the pin voids the slot index). */
/* ---------- THE RESOLVER ----------
   One walk: the marker's style (its own, else its group's, else the default), then its rules top
   first, and the FIRST one that matches takes the marker WHOLE. Nothing merges. If none match,
   the floor does. The old three-layer, per-field chain is gone entirely: there is no app layer to
   fall through to, because the app's defaults ARE a style now.

   Position is the marker's place in its OWN group, which is what every positional selector reads
   and what the "in turn" rule counts along. */
/* A MARKER'S PLACE IN ITS OWN GROUP. The slot map answers for every live series marker; for a
   preview, an archived marker or a tally member it holds nothing, and then the caller's rung is
   the only honest answer - which is what keeps the card's three previews three different
   markers rather than three copies of the first one. 0 means "no position at all", so a
   positional selector cannot take a marker that has none. */
function markerPos(e, rungIn) {
  const sl = slotOf(e.id);
  if (sl && sl.gpos) return sl.gpos;
  return Number.isFinite(rungIn) ? rungIn : 0;
}

/* HOW MANY LIVE MARKERS THIS GROUP HOLDS - the denominator every "last marker" selector needs.
   Counted once per group and cached beside the slot map, because the honest version walks every
   entry and asks isTallyEntry (which itself walks the groups) for each one: with the resolver
   called several times per marker per frame that was O(entries x groups) per marker, on every
   pointermove. invalidateSlots clears it, exactly as it clears the slots themselves. */
let groupCountCache = null;

function groupCount(e) {
  if (!groupCountCache) {
    groupCountCache = new Map();
    for (const x of state.entries) {
      if (x.archived || isTallyEntry(x)) continue;
      const k = x.gid || '';
      groupCountCache.set(k, (groupCountCache.get(k) || 0) + 1);
    }
  }
  return groupCountCache.get(e.gid || '') || 1;
}

/* the number this marker wears, whatever a rule decides to do with it */
/* ix reaches here because A TALLY MARKER'S NUMBER IS ITS RECORDS. Every other type reads a slot
   and touches nothing; a tally adds up what it was given today, so paintRule -> numberOf ->
   tallyToday -> tallyEvents walks the list once per marker per render and once more per ladder
   row. Measured on a tally fixture: 500 walks in one renderStage against a series group's 0. */
function numberOf(e, pos, ix) {
  const g = groupOf(e);
  /* THE MAIN THING A TALLY SHOWS IS WHAT A TAP WILL ADD (Hu, 2026-08-27). This read today's
     TOTAL, so the face answered "what happened" while the popup answered "what will happen" -
     two questions on one number. The total moved to the line under the marker, on the group's
     own rolling window, where markerTextLines writes it. */
  if (g && g.type === 'tally' && !e.archived) return String(tallyAmountOf(e));
  if (e.archived) return '\u2013';
  const sl = slotOf(e.id);
  /* a marker outside the slot map - a preview - is numbered from the position its caller gave
     it, which is what makes the card's three previews read 1, 2, 3 instead of three 1s */
  return String(sl ? sl.num : numberFor(pos || rungOf(e.id) || 1, g));
}

/* DOES THIS MARKER'S GROUP TAKE ITS NUMBER AWAY? A tally's count IS its number, so a tally
   never suppresses one - the count is what a tally is FOR, and the number annotation is about a
   position, which a tally has none of. The cleaner forces this false on the way in; this is the
   same rule stated where it is USED, so no drawing site has to trust a field it did not check. */
function numberSuppressed(e) {
  const g = groupOf(e);
  if (!g || g.type === 'tally') return false;
  return !!(g.suppress && g.suppress.number);
}

/* WHERE THIS RULE'S NUMBER GOES. 'on' means drawn over the marker's own face, which only a
   shape has - a symbol's face is already carrying its symbol and a picture is a picture. Rather
   than rewriting the user's choice, the impossible one resolves to 'above' for as long as the
   form cannot carry it, and comes back the moment the form can. */
function numberAt(f) {
  const at = (f && f.anno && f.anno.number) || 'off';
  if (at === 'on' && (!f || f.form !== 'shape')) return 'above';
  return at;
}

/* the label, resolved the same way - Q1 retired the stamp-at-join mechanism */
const labelOf = e => e.label || (groupOf(e) && groupOf(e).label) || '';

/* ---------- AND THE TWO WAYS A MARKER CHANGES GROUP ----------
   Copying a marker into another group, moving it there, and the one guard saying whether it may
   go: a tally marker and a series marker are different kinds of record, so crossing between them
   is refused rather than half-done.

   THEY REACH TWO NAMES IN THE SHELL - groupShown and side - and they came here rather than to
   app/groups.js because of which way the crossings run. To groups they reach four names
   (assignGroup, groupById, groupOf, homeGroup) and groups loads FIRST, so from here those are
   backward references; to this file they reach two, and both are local once they arrive. Their
   banner in app.js is 'PASS H: copy, copy-to, and change group', which also held four menu
   functions and the stage's hit test. */

/* ---------- PASS H: copy, copy-to, and change group ----------
   One engine serves all three. H2: a copy carries every value EXCEPT the number lock - two
   markers cannot reserve one number under your own numbering rules. A duplicate is timed
   now because it is a new event. Stage 0 of the groups review retired the copy-then-delete
   move: the menu's "Change group..." minted a new id, dropped the locked number and jumped
   the marker to rung 1, while the modal select and History bulk move changed gid in place -
   one task, two outcomes. A move IS assignGroup now, everywhere. */
function copyEntryInto(src, gid, opts) {
  const keepTime = !!(opts && opts.keepTime);
  const g = groupById(gid || src.gid || homeGroup().gid);
  if (!g || src.id === NO_MARKER_ID || crossesType(src, g.gid) || !checkSiteCapacity(g, 1)) return null;
  state.settings.placeSeq = (state.settings.placeSeq || 0) + 1;
  const copy = {
    id: mintId(),
    /* a copy is a NEW marker, so its create stamp is now. keepTime carried the source's date
       across, which under an immutable create stamp would be a second marker claiming to have been
       placed at a moment it was not. The records it carries keep their own dates. */
    created: keepTime ? src.created : new Date().toISOString(),
    side: src.side, x: src.x, y: src.y,
    label: src.label, note: src.note,
    styleId: src.styleId || null, visible: src.visible || 'auto',
    size: src.size, sizeMode: src.sizeMode,
    seq: state.settings.placeSeq,
    pin: null,                                        // H2: the lock is never copied
    gid: null,
    archived: false
  };
  if (Number.isFinite(src.tallyAmount)) copy.tallyAmount = src.tallyAmount;
  if (src.quantity) copy.quantity = {...src.quantity};
  // J4: a tally marker IS its events - moving it without them destroyed the whole history
  /* a copy does NOT inherit events. An event records a moment on a marker; copying the marker
     does not mean those moments happened twice. */
  state.entries.unshift(copy);
  assignGroup(copy, gid || (src.gid || homeGroup().gid));   // H4: joins the rotation properly
  return copy;
}

/* the same in-place contract as the modal select and History bulk move: the id, the rung and
   the locked number all survive; assignGroup carries the events, swaps the rotations, and lets
   go only of a number already taken in the new group. */
/* MAY THIS MARKER LIVE IN THAT GROUP? ONE ANSWER, and offerMergeGroup has always known it:
   "MERGING ACROSS TYPES CHANGES WHAT THE MARKERS MEAN. A series marker landing in a tally has its
   placement records counted as amounts; a tally marker landing in a series wears a position it
   never had." It enforced that by filtering its destination list and refusing out loud when
   nothing survived. FIVE other doors moved a marker with no such test: the menu's "Change group",
   the menu's "Copy to", the card's group select, and History's bulk Move. Measured: a series
   marker moved into a tally group has its name read back as "200 ml", takes the group's day total
   from 450 to 453, and survives a reload - the loader repairs nothing, because nothing it carries
   is malformed. The records were always fine; it is the group that decides what they MEAN.
   Refusing is what the app already does at the merge. Making these doors ASK and convert instead
   would be a change to the RULE rather than to its enforcement, and that is Hu's to make. */
/* AND IT IS TALLY-VERSUS-THE-REST, not type inequality. There are four types - series, circuit,
   countdown, tally - and only a tally changes what a RECORD MEANS: in one it is a placement, in
   the other it is an amount. series, circuit and countdown are all placement-based, and moving a
   marker between them has always worked and is pinned by rows that predate this. A first cut of
   this guard compared the types for equality and broke four of those rows at once - which is the
   strongest signal available that the guard was wrong rather than the rows.
   (offerMergeGroup still requires exact equality. Merging combines whole groups - schedules,
   rotations, loop counters - so it asks a stricter question than where one marker lives, and it
   is left exactly as it was.) */
function crossesType(e, gid) {
  const from = groupOf(e), to = groupById(gid);
  if (!from || !to) return false;
  return (from.type === 'tally') !== (to.type === 'tally');
}

function moveEntryToGroup(id, gid) {
  const src = byId(id);
  if (!src) return false;
  if (gid && !groupById(gid)) { toast('That medication is gone \u2014 nothing was changed'); return false; }
  if (src.gid === gid) { toast('It is already in that medication'); return false; }
  if (crossesType(src, gid)) {
    const to = groupById(gid);
    /* the REASON, not the rule: a tally counts amounts and everything else records placements */
    toast('\u201c' + to.name + '\u201d ' + (to.type === 'tally'
      ? 'counts amounts, and this marker records placements'
      : 'records placements, and this marker counts amounts') + ' \u2014 nothing was changed');
    return false;
  }
  if (!checkGroupCapacity(gid, [src])) return false;
  assignGroup(src, gid);
  return true;
}
