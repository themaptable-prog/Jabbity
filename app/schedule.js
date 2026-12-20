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
  if (g.type === 'reminder') return null;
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

/* A legacy group has no schedule ID. Its old answers must survive a restart,
   but must not silently answer a replacement with the same group and time.
   Independent reminders always have their own changes, never event answers. */
function scheduleHistoryKey(g) {
  return JSON.stringify([g.gid, (g.schedule ? g.schedule.sid : g.sid) || null]);
}

function answersSchedule(g, occurrence) {
  return g.type !== 'reminder' && g.gid === occurrence.gid
    && (g.schedule?.sid || null) === (occurrence.sid || null);
}

function scheduleHandled(g) {
  if (g.type === 'reminder') return new Set();
  return new Set(state.occurrences.filter(o => answersSchedule(g, o)).map(o => o.at));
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

function scheduleISO(value) {
  if (typeof value !== 'string' || !/^(?:[+-]\d{6}|\d{4})-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function reminderClock(g) {
  const sc = g.schedule;
  if (sc.anchor !== 'rolling' || g.type === 'reminder') return sc;
  return { ...sc, startAt: lastActionAt(g) || sc.startAt };
}

function lastGridIndex(sc, rep, now) {
  const cutoff = sc.endsOn && Date.parse(sc.endsOn) < Date.parse(now) ? sc.endsOn : now;
  const count = slotsBy(sc, rep, cutoff);
  return (sc.anchor === 'rolling' ? count : Math.min(count, slotLimit(sc))) - 1;
}

// Return the actual duration of the shortest rhythm calling for this slot.
// Validate the original instant, not its new time. A legitimate final slot
// can be snoozed until tomorrow, but a removed recurrence cannot reappear.
function scheduleSlotDuration(clock, at) {
  if (!at || (clock.endsOn && Date.parse(at) > Date.parse(clock.endsOn))) return null;
  const rolling = clock.anchor === 'rolling';
  let duration = Infinity;
  for (const rep of clock.repeats) {
    const i = slotsBy(clock, rep, at) - 1;
    if (i < (rolling ? 1 : 0) || (!rolling && i >= slotLimit(clock))) continue;
    if (slotAt(clock, rep, i) !== at) continue;
    const span = Date.parse(slotAt(clock, rep, i + 1)) - Date.parse(at);
    duration = Math.min(duration, span > 0 ? span : repeatMs(rep));
  }
  return Number.isFinite(duration) ? duration : null;
}

function scheduleChanges(sc) {
  const changes = new Map();
  for (const c of sc.changes || []) {
    const at = scheduleISO(c.at);
    if (!at || !Jab.def('scheduleChange').fields.kind.values.includes(c.kind)) continue;
    const shift = c.kind === 'moved' || c.kind === 'snoozed';
    const to = shift ? scheduleISO(c.to) : null;
    // A corrupt move must not suppress the underlying reminder.
    if (shift && !to) continue;
    changes.set(at, { at, to, kind: c.kind });
  }
  return changes;
}

/* Only the caller saves. One edited row per original instant, even after
   several snoozes. A manual action does not fabricate an event in the log. */
function changeReminderInstance(g, at, kind, to = null) {
  const sc = g?.schedule;
  const original = scheduleISO(at);
  if (!sc?.repeats.length || scheduleStopped(g) || !original || !Jab.def('scheduleChange').fields.kind.values.includes(kind)) return false;
  if (scheduleSlotDuration(reminderClock(g), original) === null || scheduleHandled(g).has(original)) return false;
  const shift = kind === 'moved' || kind === 'snoozed';
  const target = scheduleISO(to);
  if (shift ? !target : to !== null) return false;
  const changes = sc.changes || [];
  const index = changes.findIndex(c => scheduleISO(c.at) === original);
  const prior = changes[index];
  // A stale button cannot reopen an already completed, ignored or deleted time.
  // Reopening from history explicitly clears that decision first.
  if (prior && !prior.to) return false;
  const effective = prior?.to || original;
  if (shift && Date.parse(target) === Date.parse(effective)) return false;
  if (kind === 'snoozed' && Date.parse(target) < Date.parse(effective)) return false;
  if (index < 0 && (changes.length >= Jab.limits.MAX_OCCURRENCES || scheduleBreak(sc, original))) return false;
  if (shift && scheduleBreak(sc, target)) return false;
  const row = { at: original, to: target, kind, changedAt: new Date().toISOString() };
  if (index < 0) sc.changes = [...changes, row];
  else sc.changes = changes.map((old, i) => i === index ? row : old);
  return true;
}

/* Build bounded windows on either side of now. Jump directly to each
   rhythm's boundary, merging by original slot to deduplicate overlaps.
   Changes are scanned separately, so a far-future slot moved to today and a
   very old slot snoozed to tomorrow both survive the normal window cap. */
function collectReminderTimes(g, nowIso, ahead, behind, doneSet, uniqueTimes = false) {
  ahead = reminderLimit(ahead);
  behind = reminderLimit(behind);
  const result = { upcoming: [], due: [] };
  const now = nowIso || new Date().toISOString();
  const nowMs = Date.parse(now);
  if ((!ahead && !behind) || !g?.schedule?.repeats.length || !Number.isFinite(nowMs) || scheduleStopped(g)) return result;
  const clock = reminderClock(g);
  const rolling = clock.anchor === 'rolling';
  const min = rolling ? 1 : 0;
  const max = rolling ? Infinity : slotLimit(clock);
  const until = clock.endsOn ? Date.parse(clock.endsOn) : Infinity;
  const done = g.type === 'reminder' ? new Set() : doneSet || scheduleHandled(g);
  const changes = scheduleChanges(clock);
  const earlier = new Map(), later = new Map();
  // On a rolling series only the latest due time is relevant. Clearing it
  // should not bring back yesterday's reminder.
  let clearedThrough = -Infinity;
  for (const rep of clock.repeats) {
    if (ahead) {
      let i = Math.max(min, slotsBy(clock, rep, now));
      for (let found = 0; i < max && found < ahead;) {
        const at = slotAt(clock, rep, i++);
        if (!at || Date.parse(at) > until) break;
        const pause = scheduleBreak(clock, at);
        if (pause) {
          i = Math.max(i, slotsBefore(clock, rep, pause.to));
          continue;
        }
        if (done.has(at) || changes.has(at)) continue;
        later.set(at, { at, when: at, kind: 'scheduled' });
        found++;
      }
    }
    if (!behind) continue;
    let i = lastGridIndex(clock, rep, now);
    for (let found = 0; i >= min && found < behind;) {
      const at = slotAt(clock, rep, i);
      if (!at) break;
      const pause = scheduleBreak(clock, at);
      if (pause || done.has(at) || changes.has(at)) {
        if (rolling) {
          const change = changes.get(at);
          if (!change?.to || Date.parse(change.to) > nowMs) {
            clearedThrough = Math.max(clearedThrough, Date.parse(at));
          }
          break;
        }
        i = pause ? Math.min(i - 1, slotsBefore(clock, rep, pause.from) - 1) : i - 1;
        continue;
      }
      const expiry = Date.parse(at) + scheduleGrace(clock, rep, i, at);
      const old = earlier.get(at);
      if (!old || expiry < old.expiry) earlier.set(at, { at, when: at, kind: 'scheduled', expiry });
      if (rolling) break;
      i--; found++;
    }
  }
  for (const {at, to, kind} of changes.values()) {
    if (!to || done.has(at)) continue;
    const future = Date.parse(to) > nowMs;
    if (!(future ? ahead : behind) || scheduleBreak(clock, to)) continue;
    const span = scheduleSlotDuration(clock, at);
    if (span === null) continue;
    if (future) later.set(at, { at, when: to, kind });
    else earlier.set(at, { at, when: to, kind,
      expiry: Date.parse(to) + Math.round(span * clock.allowance / 100) });
  }
  const order = (a, b) => Date.parse(a.when) - Date.parse(b.when) || Date.parse(a.at) - Date.parse(b.at);
  if (ahead) {
    const times = [...later.values()].sort(order);
    // Distinct instances can share one notification time without sharing
    // their Done, Ignore or Snooze actions in the reminder list.
    result.upcoming = (uniqueTimes ? times.filter((v, i) => !i || v.when !== times[i - 1].when) : times)
      .slice(0, ahead);
  }
  if (behind) result.due = [...earlier.values()]
    .filter(row => Date.parse(row.when) > clearedThrough)
    .sort(order).slice(rolling ? -1 : -behind);
  return result;
}

function reminderLimit(n) {
  return Number.isFinite(n) ? Math.min(Jab.limits.MAX_OCCURRENCES, Math.max(0, Math.floor(n))) : 0;
}

function reminderInstances(g, nowIso, limit = 60) {
  const count = reminderLimit(limit);
  const { upcoming, due } = collectReminderTimes(g, nowIso, count, count);
  return { upcoming, due: due.map(({ at, when, kind }) => ({ at, when, kind })) };
}

function upcomingSlots(g, nowIso, count = 1, doneSet) {
  return collectReminderTimes(g, nowIso, reminderLimit(count), 0, doneSet, true)
    .upcoming.map(v => v.when);
}

function nextDue(g, nowIso) {
  return upcomingSlots(g, nowIso, 1)[0] || null;
}

function scheduleExpiry(sc, at) {
  const change = sc.changes?.find(c => c.to === at || c.at === at);
  const span = scheduleSlotDuration(sc, change?.at || at);
  return span === null ? Infinity : Date.parse(change?.to || at) + Math.round(span * sc.allowance / 100);
}

function mapScheduleTimes(g, nowIso, doneSet, needNext = false) {
  const now = nowIso || new Date().toISOString();
  const nowMs = Date.parse(now);
  const max = Jab.limits.MAX_MISSED_SHOWN;
  const { upcoming, due } = collectReminderTimes(g, now, needNext ? 1 : 0, max + 1, doneSet);
  const active = due.filter(v => v.expiry >= nowMs);
  const dueInstance = active[active.length - 1] || null;
  const missedInstances = !g?.schedule || g.schedule.neverAsk || g.schedule.anchor === 'rolling'
    ? [] : due.filter(v => v.expiry < nowMs).slice(-max);
  return {
    g, due: dueInstance?.when || null, dueInstance, expiry: dueInstance?.expiry ?? Infinity,
    missed: missedInstances.map(v => v.when), missedInstances, next: upcoming[0]?.when || null
  };
}

function currentDue(g, nowIso, doneSet) {
  if (!g?.schedule || scheduleStopped(g)) return null;
  return mapScheduleTimes(g, nowIso, doneSet).due;
}

function missedFor(g, nowIso, doneIn) {
  const sc = g?.schedule;
  if (!sc || sc.anchor !== 'grid' || sc.neverAsk || scheduleStopped(g)) return [];
  const done = doneIn ? doneIn.get(scheduleHistoryKey(g)) || (!sc.sid && doneIn.get(g.gid)) || new Set() : null;
  return mapScheduleTimes(g, nowIso, done).missed;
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
  if (!g || g.type === 'reminder' || !atIso) return null;
  if (!Number.isFinite(Date.parse(atIso))) return null;
  atIso = new Date(atIso).toISOString();
  const already = state.occurrences.find(o => answersSchedule(g, o) && o.at === atIso);
  if (already) return already;
  if (state.occurrences.length >= Jab.limits.MAX_OCCURRENCES) {
    noteTrim('a schedule has reached ' + Jab.limits.MAX_OCCURRENCES + ' handled occurrences');
    return null;
  }
  const o = Jab.clean('occurrence', {
    oid: 'o-' + Math.random().toString(36).slice(2, 9),
    gid: g.gid, sid: g.schedule?.sid, at: atIso,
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

/* Build the strip in priority order. Independent reminders may be supplied by
   the caller; they never consult the parent group's recorded events. */
function schedGroups(nowIso, groups = state.groups) {
  const now = nowIso || new Date().toISOString();
  const doneAll = new Map();
  for (const o of state.occurrences) {
    const key = scheduleHistoryKey(o);
    if (!doneAll.has(key)) doneAll.set(key, new Set());
    doneAll.get(key).add(o.at);
  }
  const out = [];
  for (const g of groups) {
    if (!g.schedule || scheduleStopped(g)) continue;
    const done = doneAll.get(scheduleHistoryKey(g)) || new Set();
    const row = mapScheduleTimes(g, now, done, true);
    if (row.missed.length || row.next || row.due) out.push(row);
  }
  out.sort((a, b) => Number(!!b.due) - Number(!!a.due)
    || b.missed.length - a.missed.length
    || (a.next ? Date.parse(a.next) : Infinity) - (b.next ? Date.parse(b.next) : Infinity));
  return out;
}

/* A record answers the latest effective time within its original interval.
   Return the ORIGINAL slot so a moved or snoozed reminder stays answered
   when its effective time differs from its position on the underlying grid.
   Do not filter by existing event answers. Editing a record must still find
   the slot it originally answered. */
function slotAnswered(g, atIso) {
  const sc = g?.schedule;
  const eventMs = Date.parse(atIso);
  if (!sc?.repeats.length || g.type === 'reminder' || sc.anchor !== 'grid' || !Number.isFinite(eventMs)) return null;
  if (sc.pausedAt && eventMs >= Date.parse(sc.pausedAt)) return null;
  if (scheduleBreak(sc, atIso)) return null;
  const changes = scheduleChanges(sc);
  let best = null, latest = -Infinity;
  for (const rep of sc.repeats) {
    const i = slotsBy(sc, rep, atIso) - 1;
    if (i < 0 || i >= slotLimit(sc)) continue;
    const slot = slotAt(sc, rep, i);
    if (!slot || changes.has(slot) || scheduleBreak(sc, slot)) continue;
    const when = Date.parse(slot);
    if (sc.endsOn && when > Date.parse(sc.endsOn)) continue;
    if (when > latest) { best = slot; latest = when; }
  }
  for (const { at, to } of changes.values()) {
    if (!to || scheduleBreak(sc, to)) continue;
    const when = Date.parse(to);
    if (when > eventMs || when < latest) continue;
    const span = scheduleSlotDuration(sc, at);
    if (span === null || eventMs - when >= span) continue;
    if (when > latest || Date.parse(at) < Date.parse(best)) { best = at; latest = when; }
  }
  return best;
}

function satisfySchedule(gid, atIso, eid) {
  const g = groupById(gid);
  if (!g?.schedule || g.type === 'reminder') return null;
  const slot = slotAnswered(g, atIso);
  return slot ? handleOccurrence(g, slot, 'actioned', eid || null) : null;
}
