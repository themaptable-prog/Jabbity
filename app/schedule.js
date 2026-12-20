/* ---------- WHAT A GROUP EXPECTS, AND WHEN ----------
   The schedule engine. Given a group's rhythm and an anchor, which moments does it call for, how
   many have fallen by now, which of those were answered, and what is still owed.

   TIME IS COMPUTED HERE, NEVER WALKED - the invariant this whole engine is built on. An earlier
   version stepped one interval at a time from the anchor to now, and every fault the review found
   came from that single decision: a migrated \"every 1 minute\" schedule anchored at 1970 took 74
   SECONDS in one call, the cap trimmed the OLDEST slots so recent misses were unreachable, and
   each slot was derived from the one before it, so a monthly schedule anchored on the 31st lost
   the 31st forever the first time it met a short month.

   This script precedes store loading so cleanOccurrences is available at boot. */
'use strict';

/* All arithmetic starts from the original anchor. Clock units count elapsed
   time. Calendar days and weeks keep the local time across offset changes.
   Months and years clamp to month end without shifting subsequent slots. */
function slotAt(sc, rep, i) {
  const n = Math.max(1, rep.every || 1) * i;
  const d = new Date(sc.startAt);
  if (n && (rep.unit === 'months' || rep.unit === 'years')) {
    const month = d.getMonth() + (rep.unit === 'years' ? n * 12 : n);
    const end = new Date(0);
    end.setUTCFullYear(d.getFullYear(), month + 1, 0);
    d.setFullYear(d.getFullYear(), month, Math.min(d.getDate(), end.getUTCDate()));
  } else if (n && sc.dayClock !== 'elapsed' && (rep.unit === 'days' || rep.unit === 'weeks')) {
    d.setDate(d.getDate() + n * (rep.unit === 'weeks' ? 7 : 1));
  } else if (n) {
    d.setTime(d.getTime() + n * (UNIT_MS[rep.unit] || UNIT_MS.days));
  }
  // Even a valid anchor may have its next occurrence beyond Date's range.
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

/* Count slots including the anchor. Calendar differences give an estimate
   that can be off near the boundary (e.g. immediately before today's time).
   Compare instants, not text, so offset-bearing imports work as well. */
function slotsBy(sc, rep, upTo) {
  const n = Math.max(1, rep.every || 1);
  const a = Date.parse(sc.startAt), b = Date.parse(upTo);
  if (!(b >= a)) return 0;
  const A = new Date(a), B = new Date(b);
  let i;
  if (rep.unit === 'months' || rep.unit === 'years') {
    const m = (B.getFullYear() - A.getFullYear()) * 12 + B.getMonth() - A.getMonth();
    i = Math.floor(m / (rep.unit === 'years' ? n * 12 : n));
  } else if (sc.dayClock !== 'elapsed' && (rep.unit === 'days' || rep.unit === 'weeks')) {
    const day = d => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / UNIT_MS.days);
    i = Math.floor((day(B) - day(A)) / (rep.unit === 'weeks' ? n * 7 : n));
  } else {
    return Math.floor((b - a) / repeatMs(rep)) + 1;
  }
  i = Math.max(0, i);
  while (i > 0 && !(Date.parse(slotAt(sc, rep, i)) <= b)) i--;
  while (Date.parse(slotAt(sc, rep, i + 1)) <= b) i++;
  return i + 1;
}

/* The allowance is a percentage of the actual interval. A February interval,
   a 31-day month and a 25-hour day can each have a different duration. */
const repeatMs = rep => Math.max(1, rep.every || 1) * (UNIT_MS[rep.unit] || UNIT_MS.days);
function scheduleGrace(sc, rep, i, at) {
  if (!sc.allowance) return 0;
  const fixed = rep.unit === 'minutes' || rep.unit === 'hours'
    || (sc.dayClock === 'elapsed' && (rep.unit === 'days' || rep.unit === 'weeks'));
  const duration = fixed ? repeatMs(rep) : Date.parse(slotAt(sc, rep, i + 1)) - Date.parse(at);
  return Math.round((Number.isFinite(duration) ? duration : repeatMs(rep)) * sc.allowance / 100);
}

function slotLimit(sc) {
  return Number.isFinite(sc.endsAfter) ? sc.endsAfter : Infinity;
}

function lastActionAt(g) {
  let best = -Infinity;
  for (const v of state.events) {
    if (v.gid !== g.gid) continue;
    const at = Date.parse(v.at);
    if (at > best) best = at;
  }
  return Number.isFinite(best) ? new Date(best).toISOString() : null;
}

function scheduleStopped(g) {
  if (!g || g.schedule?.pausedAt) return true;
  if (g.type === 'countdown') return countdownDone(g);
  if (g.type === 'circuit') return g.loop === 'complete';
  return false;
}

function scheduleEnded(g, nowIso) {
  const sc = g && g.schedule;
  if (!sc || !sc.repeats.length || scheduleStopped(g)) return false;
  if (!sc.endsOn && !(sc.anchor === 'grid' && Number.isFinite(sc.endsAfter))) return false;
  return !nextDue(g, nowIso) && !currentDue(g, nowIso);
}

function scheduleHandled(g) {
  return new Set(state.occurrences.filter(o => o.gid === g.gid).map(o => o.at));
}

function slotsBefore(sc, rep, instant) {
  const before = new Date(Date.parse(instant) - 1);
  return isNaN(before) ? 0 : slotsBy(sc, rep, before.toISOString());
}

function scheduleBreak(sc, at) {
  if (!sc.pauses?.length) return null;
  const t = Date.parse(at);
  return sc.pauses.find(p => Date.parse(p.from) <= t && t < Date.parse(p.to));
}

/* Merge the rhythms without duplicate reminders. Staying on the original
   anchor avoids month-end drift when scheduling several future notifications.
   Rolling starts one full interval after the latest record. A fixed schedule
   starts at its anchor, including when that anchor is still in the future. */
function upcomingSlots(g, nowIso, count = 1, doneSet) {
  const sc = g && g.schedule;
  if (!sc?.repeats.length || scheduleStopped(g) || !Number.isFinite(count) || count < 1) return [];
  const now = nowIso || new Date().toISOString();
  const rolling = sc.anchor === 'rolling';
  const clock = rolling ? { ...sc, startAt: lastActionAt(g) || sc.startAt } : sc;
  const limit = rolling ? Infinity : slotLimit(sc);
  const until = sc.endsOn ? Date.parse(sc.endsOn) : Infinity;
  const done = rolling ? new Set() : doneSet || scheduleHandled(g);
  const cursors = sc.repeats.map(rep => {
    let i = Math.max(rolling ? 1 : 0, slotsBy(clock, rep, now));
    function advance() {
      while (i < limit) {
        const at = slotAt(clock, rep, i++);
        if (!at || Date.parse(at) > until) break;
        const pause = scheduleBreak(sc, at);
        if (pause) {
          i = Math.max(i, slotsBefore(clock, rep, pause.to));
          continue;
        }
        if (!done.has(at)) return at;
      }
      return null;
    }
    return { at: advance(), advance };
  });
  const out = [];
  while (out.length < Math.min(Math.floor(count), Jab.limits.MAX_OCCURRENCES)) {
    let best = null;
    for (const c of cursors) {
      if (c.at && (!best || Date.parse(c.at) < Date.parse(best))) best = c.at;
    }
    if (!best) break;
    out.push(best);
    for (const c of cursors) if (c.at === best) c.at = c.advance();
  }
  return out;
}

function nextDue(g, nowIso) {
  return upcomingSlots(g, nowIso, 1)[0] || null;
}

// Start the scan at the end of the schedule even if it ended years ago.
function lastGridIndex(sc, rep, now) {
  const cutoff = sc.endsOn && Date.parse(sc.endsOn) < Date.parse(now) ? sc.endsOn : now;
  return Math.min(slotsBy(sc, rep, cutoff), slotLimit(sc)) - 1;
}

// At a shared slot the shortest applicable grace period wins. A slot must
// never appear as both currently due on one rhythm and missed on another.
function scheduleExpiry(sc, at) {
  let expiry = Infinity;
  for (const rep of sc.repeats) {
    const i = slotsBy(sc, rep, at) - 1;
    if (i >= 0 && i < slotLimit(sc) && slotAt(sc, rep, i) === at) {
      expiry = Math.min(expiry, Date.parse(at) + scheduleGrace(sc, rep, i, at));
    }
  }
  return expiry;
}

// A just-due slot is distinct from the next one and from a missed one.
// Only show a slot that an entry made right now could answer.
function currentDue(g, nowIso, doneSet) {
  if (scheduleStopped(g)) return null;
  const now = nowIso || new Date().toISOString();
  const at = slotAnswered(g, now);
  if (!at || (doneSet || scheduleHandled(g)).has(at)) return null;
  return Date.parse(now) <= scheduleExpiry(g.schedule, at) ? at : null;
}

/* Scan backwards per rhythm, then take the newest unique slots across all
   rhythms. Previously the first rhythm could fill the whole queue on its own. */
function missedFor(g, nowIso, doneIn) {
  const sc = g && g.schedule;
  if (!sc || sc.anchor !== 'grid' || sc.neverAsk || scheduleStopped(g)) return [];
  const now = nowIso || new Date().toISOString();
  const nowMs = Date.parse(now);
  const done = doneIn ? (doneIn.get(g.gid) || new Set()) : scheduleHandled(g);
  const seen = new Set();
  const cap = Jab.limits.MAX_MISSED_SHOWN;
  for (const rep of sc.repeats) {
    let i = lastGridIndex(sc, rep, now);
    let looked = 0, found = 0;
    while (i >= 0 && found < cap && looked++ < Jab.limits.MAX_MISSED_SCAN) {
      const slot = slotAt(sc, rep, i);
      if (!slot) break;
      const pause = scheduleBreak(sc, slot);
      if (pause) {
        i = Math.min(i - 1, slotsBefore(sc, rep, pause.from) - 1);
        continue;
      }
      if (!done.has(slot) && Date.parse(slot) + scheduleGrace(sc, rep, i, slot) < nowMs) {
        seen.add(slot);
        found++;
      }
      i--;
    }
  }
  return [...seen].sort((a, b) => Date.parse(a) - Date.parse(b)).slice(-cap);
}

/* WRITING DOWN WHAT HAPPENED TO A SLOT. Actioned or ignored, and the record it made. A slot can
   only be handled once - the moment IS its identity, which is why the grid slot rather than the
   moment of handling is what gets stored.

   NOTHING IS EVICTED. The first version shifted the oldest out at the cap, and because the queue
   is computed from the schedule rather than stored, the evicted slot simply came back as missed:
   every action taken to clear the queue put one item straight back into it. The queue looks
   BACKWARD over a bounded window now, so an ancient handled slot falls out of consideration by
   TIME and never needs evicting; the cap refuses instead of forgetting, and says so. */
function handleOccurrence(g, atIso, how, eid) {
  if (!g || !atIso) return null;
  if (!Number.isFinite(Date.parse(atIso))) return null;
  atIso = new Date(atIso).toISOString();
  const already = state.occurrences.find(o => o.gid === g.gid && o.at === atIso);
  if (already) return already;
  if (state.occurrences.length >= Jab.limits.MAX_OCCURRENCES) {
    noteTrim('a schedule has reached ' + Jab.limits.MAX_OCCURRENCES + ' handled occurrences');
    return null;
  }
  const o = Jab.clean('occurrence', {
    oid: 'o-' + Math.random().toString(36).slice(2, 9),
    gid: g.gid, at: atIso,
    handled: Jab.vocab.HANDLED.includes(how) ? how : 'ignored',
    eid: eid || null
  });
  if (!o) return null;
  state.occurrences.push(o);
  return o;
}

/* the load door, the same shape as cleanRuleList: cap, clean each through its declaration, drop
   what will not resolve. Occurrences name a group AND an event, so they are cleaned last. */
function cleanOccurrences(arr, groups, events) {
  if (!Array.isArray(arr)) return [];
  const gids = new Set((groups || []).map(g => g && g.gid));
  const eids = new Set((events || []).map(v => v && v.eid));
  if (arr.length > Jab.limits.MAX_OCCURRENCES) {
    noteTrim(arr.length - Jab.limits.MAX_OCCURRENCES + ' handled occurrence(s)');
  }
  return arr.slice(-Jab.limits.MAX_OCCURRENCES)
    .map(o => Jab.clean('occurrence', o))
    .filter(o => o && gids.has(o.gid))
    .map(o => ({ ...o, at: new Date(o.at).toISOString() }))
    /* a record that has been deleted leaves the occurrence standing - it still happened - but
       the reference to it goes, rather than dangling */
    .map(o => (o.eid && !eids.has(o.eid)) ? Object.assign({}, o, { eid: null }) : o);
}

/* The strip and the schedule editor both display elapsed time. */
function spanText(ms) {
  if (ms > 0 && ms < 60000) return '<1m';
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60), rm = m % 60;
  if (h < 48) return rm ? h + 'h ' + rm + 'm' : h + 'h';
  return Math.round(h / 24) + 'd';
}

/* the allowance as a TIME on this schedule's own rhythm */
function allowanceText(sc) {
  if (!sc || !sc.repeats.length) return '';
  const rep = sc.repeats[0];
  const i = Math.max(0, lastGridIndex(sc, rep, new Date().toISOString()));
  return spanText(scheduleGrace(sc, rep, i, slotAt(sc, rep, i)));
}

/* Build the strip in priority order, including groups with only a current slot. */
function schedGroups(nowIso) {
  const now = nowIso || new Date().toISOString();
  /* ONE pass over the occurrences for the whole strip. missedFor scanned the entire list once
     per scheduled group, so a store with sixty schedules paid sixty full scans on every marker
     tap - and renderAll runs on every marker tap. */
  const doneAll = new Map();
  for (const o of state.occurrences) {
    if (!doneAll.has(o.gid)) doneAll.set(o.gid, new Set());
    doneAll.get(o.gid).add(o.at);
  }
  const out = [];
  for (const g of state.groups) {
    if (!g.schedule) continue;
    /* A STOPPED SCHEDULE IS NOT DUE ANYTHING, so the strip - which is for what is owed - has
       nothing to show for it. It used to be listed, which meant "the course is finished" was
       re-announced on every repaint forever and the strip could never collapse again; and
       because its next is null, it also sorted to the FRONT and suppressed the timing line of
       whichever group actually had something coming. The standing fact lives on the group's
       own card, which already states it. */
    if (scheduleStopped(g)) continue;
    const done = doneAll.get(g.gid) || new Set();
    const missed = missedFor(g, now, doneAll);
    const next = upcomingSlots(g, now, 1, done)[0] || null;
    const due = currentDue(g, now, done);
    if (!missed.length && !next && !due) continue;
    out.push({ g, missed, next, due });
  }
  // A current slot needs attention before an older backlog or tomorrow's slot.
  out.sort((a, b) => Number(!!b.due) - Number(!!a.due)
    || b.missed.length - a.missed.length
    || (a.next ? Date.parse(a.next) : Infinity) - (b.next ? Date.parse(b.next) : Infinity));
  return out;
}

/* Match the latest valid grid time in its interval. An ended schedule must
   not keep adding occurrences forever. Use the real next boundary so a late
   entry on a 31-day month or 25-hour day still matches its correct slot. */
function slotAnswered(g, atIso) {
  const sc = g && g.schedule;
  if (!sc || sc.anchor !== 'grid' || !sc.repeats.length) return null;
  if (sc.pausedAt && Date.parse(atIso) >= Date.parse(sc.pausedAt)) return null;
  let best = null;
  for (const rep of sc.repeats) {
    const i = slotsBy(sc, rep, atIso) - 1;
    if (i < 0 || i >= slotLimit(sc)) continue;
    const slot = slotAt(sc, rep, i);
    if (!slot || (sc.endsOn && Date.parse(slot) > Date.parse(sc.endsOn))) continue;
    if (scheduleBreak(sc, slot)) continue;
    if (!best || Date.parse(slot) > Date.parse(best)) best = slot;
  }
  return best;
}

/* RECORDING SATISFIES THE SCHEDULE. Called wherever a record is made, so the queue answers to
   what the user DID rather than only to what they pressed on a strip. Without this the feature
   failed at its own purpose: the queue counted up while the user kept every appointment. */
function satisfySchedule(gid, atIso, eid) {
  const g = groupById(gid);
  if (!g || !g.schedule) return null;
  const slot = slotAnswered(g, atIso);
  if (!slot) return null;
  return handleOccurrence(g, slot, 'actioned', eid || null);
}
