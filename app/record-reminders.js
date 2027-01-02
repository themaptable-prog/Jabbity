/* Follow-ups use a stable record/marker identity. A record that outlives its
   marker keeps its reminder. A reminder that outlives its source stays with
   its group and keeps its name, schedule, and past answers. */
'use strict';

function linkedFollowUps(mids, records) {
  const eids = new Set(records.map(v => v.eid));
  const linked = [];
  for (const g of state.groups) {
    for (const reminder of g.followUps || []) {
      if (mids.has(reminder.mid) || eids.has(reminder.eid)) linked.push({ g, reminder });
    }
  }
  return linked;
}

function hasReminderRoom(g, incoming) {
  if ((g.followUps?.length || 0) + incoming <= Jab.limits.MAX_FOLLOW_UPS) return true;
  toast('“' + g.name + '” cannot take that many reminders. Nothing moved.');
  return false;
}

// The caller checks capacity for the entire selection before moving anything.
function moveLinkedFollowUps(links, destination, mid) {
  const moved = new Set();
  let paused = false;
  for (const { g, reminder } of links) {
    reminder.mid = mid;
    if (g === destination) continue;
    // Moving a Series marker into a Circuit must never authorise logging
    // the next site. Require an explicit review of the new action first.
    if (g.type !== destination.type && reminder.schedule.purpose === 'activity') {
      reminder.schedule = { ...reminder.schedule, needsTypeReview: true,
        pausedAt: reminder.schedule.pausedAt || new Date().toISOString() };
      paused = true;
    }
    g.followUps.splice(g.followUps.indexOf(reminder), 1);
    (destination.followUps ||= []).push(reminder);
    moved.add(reminder.rid);
  }
  if (moved.size) for (const r of state.responses) {
    if (moved.has(r.rid)) r.gid = destination.gid;
  }
  if (paused) queueMicrotask(() => toast('Moved activity reminders paused. Check the new medication action in For review.'));
}

// Main schedules answer against a group's occurrence history. Follow-ups
// answer against their own changes. Convert the answers as part of the merge
// so completed slots cannot ring again under the new group.
function scheduleAsFollowUp(src) {
  const sc = src.schedule;
  const changes = new Map((sc.changes || []).map(c => [Date.parse(c.at), c]));
  const events = new Map(eventsOfGroup(src.gid).map(v => [v.eid, v]));
  for (const o of state.occurrences) {
    if (!answersSchedule(src, o)) continue;
    const at = new Date(o.at).toISOString();
    changes.set(Date.parse(at), { at, kind: o.handled, to: null,
      changedAt: new Date(events.get(o.eid)?.created || at).toISOString() });
  }
  if (changes.size > Jab.limits.MAX_OCCURRENCES) {
    toast('Too many reminder changes to preserve this schedule. Nothing moved.');
    return null;
  }
  // A rolling follow-up must not start following the destination group's taps.
  const startAt = sc.anchor === 'rolling' ? lastActionAt(src) || sc.startAt : sc.startAt;
  const schedule = { ...sc, sid: 'sch-' + mintId(), purpose: 'review', startAt, changes: [...changes.values()] };
  if (scheduleStopped(src) && !schedule.pausedAt) schedule.pausedAt = new Date().toISOString();
  return { rid: 'fu-' + mintId(), mid: null, eid: null, schedule,
    title: (src.name + ' schedule').slice(0, Jab.limits.FOLLOW_UP_TITLE_MAX) };
}

function mergeGroupReminders(src, dst, converted) {
  (dst.followUps ||= []).push(...(src.followUps || []));
  if (converted) dst.followUps.push(converted);
  // Preserve the history, but isolate it from every version of the
  // destination schedule, including legacy schedules without an ID.
  const ids = new Map();
  if (converted) ids.set(src.schedule.sid || null, converted.schedule.sid);
  function moveHistory(rows) {
    for (const row of rows) {
      if (row.gid !== src.gid) continue;
      row.gid = dst.gid;
      if (row.rid) continue;
      const old = row.sid || null;
      if (!ids.has(old)) ids.set(old, 'history-' + mintId());
      row.sid = ids.get(old);
      if (rows === state.responses && converted && row.sid === converted.schedule.sid) row.rid = converted.rid;
    }
  }
  moveHistory(state.occurrences);
  moveHistory(state.responses);
}

function reminderDeleteNotice(count, records, mids) {
  const names = new Set(records.map(v => v.gid));
  for (const id of mids) names.add(byId(id)?.gid);
  const groups = [...names].map(groupById).filter(Boolean);
  const schedules = groups.map(g => g.schedule).filter(Boolean);
  const parts = [];
  if (count) {
    parts.push(count === 1 ? '1 linked reminder will continue.' : count + ' linked reminders will continue.');
    parts.push('Reminders for deleted items stay with their medication.');
  }
  if (schedules.some(s => mids.has(s.targetMid)) ||
      groups.some(g => g.followUps?.some(f => mids.has(f.schedule.targetMid)))) {
    parts.push('Choose a new tally marker before recording from its reminders.');
  }
  if (schedules.length) {
    parts.push(schedules.some(s => s.anchor === 'rolling')
      ? 'Rolling reminders recalculate from the remaining records.'
      : 'Medication schedules and past answers stay in place.');
  }
  return parts.join(' ');
}

async function confirmMarkerDeletion(ids) {
  const mids = new Set(ids);
  const markers = ids.map(byId);
  if (!ids.length || mids.has(NO_MARKER_ID) || markers.some(m => !m)) return null;
  const before = histSnap;
  const records = state.events.filter(v => mids.has(v.mid));
  const recs = records.length;
  const count = linkedFollowUps(mids, records).length;
  const notice = reminderDeleteNotice(count, records, mids);
  const subject = mids.size === 1 ? 'this marker' : mids.size + ' markers';
  const first = await confirmBox('Delete ' + subject + '? ' + notice, recs || notice ? 'Continue' : 'Delete');
  if (first !== 'yes') return null;
  let keep = false;
  if (recs) {
    const answer = await confirmBox('Delete ' + subject + ' and ' + recs + (recs === 1 ? ' record' : ' records') +
      ', or keep the records without a marker? ' + notice, 'Delete records', 'Keep records');
    if (answer !== 'yes' && answer !== 'extra') return null;
    keep = answer === 'extra';
  } else if (notice && await confirmBox('Delete ' + subject + '? ' + notice, 'Delete') !== 'yes') return null;
  if (histSnap !== before || markers.some(m => byId(m.id) !== m)
      || state.events.filter(v => mids.has(v.mid)).length !== recs) {
    toast('The selection changed. Review it before deleting.');
    return null;
  }
  return { keep, recs };
}

async function confirmEventDeletion(records, question) {
  const before = histSnap;
  const mids = new Set();
  const count = linkedFollowUps(mids, records).length;
  const notice = reminderDeleteNotice(count, records, mids);
  if (await confirmBox(question + ' ' + notice, notice ? 'Continue' : 'Delete') !== 'yes') return false;
  if (notice && await confirmBox('Confirm deletion. ' + question + ' ' + notice, 'Delete') !== 'yes') return false;
  const current = new Set(state.events);
  if (histSnap !== before || records.some(v => !current.has(v))) {
    toast('Those records changed. Review them before deleting.');
    return false;
  }
  return true;
}

function recordReminderCount({ gid, mid, eid }) {
  const g = groupById(gid);
  if (!g) return 0;
  const list = g.followUps || [];
  if (eid) return list.filter(f => f.eid === eid).length;
  if (mid) return list.filter(f => f.mid === mid || f.schedule.targetMid === mid).length +
    (g.schedule?.targetMid === mid ? 1 : 0);
  return list.length + (g.schedule ? 1 : 0);
}

// The modal may have changed the marker's group. Commit before resolving the
// target. Invalid edits leave the form open for correction.
function routeRecordReminder({ gid, mid, eid }) {
  if (appLocked) return;
  const editing = modalId;
  closeTallyValuePop(true);
  if (editing && !dismissModal()) return;
  closePlacePop();
  closeMenu();
  if (eid) {
    const v = state.events.find(ev => ev.eid === eid);
    if (!v) return toast('That record no longer exists');
    mid = isOrphanEvent(v) ? null : v.mid;
    gid = v.gid;
  } else if (mid || editing) {
    gid = byId(mid || editing)?.gid;
  }
  if (!groupById(gid)) return toast('Choose a medication before setting a reminder');
  const target = { gid, mid: mid || null, eid: eid || null };
  if (recordReminderCount(target)) window.openReminders(target);
  else window.newReminder(target);
}

function recordReminderButton(ref, compact = false) {
  const { gid, eid, at } = ref;
  const mid = ref.mid === NO_MARKER_ID ? null : ref.mid;
  const target = { gid, mid, eid };
  const count = recordReminderCount(target);
  const type = eid ? 'record' : mid ? 'marker' : 'group';
  const description=type==='group'?'medication':type;
  const label = count
    ? description[0].toUpperCase() + description.slice(1) + ' reminders (' + count + ')'
    : 'Set ' + description + ' reminder';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'record-reminder btn small' + (compact ? ' compact' : '');
  b.dataset.scope = type;
  b.classList.toggle('linked', count > 0);
  b.title = label;
  const context = [groupById(gid)?.name, mid && markerName(byId(mid)),
    at && fmtDay(at), at && fmtClock(at)].filter(Boolean);
  b.setAttribute('aria-label', [label, ...context].join(' · '));
  const bell = svgEl('svg', { viewBox: '0 0 24 24', width: 19, height: 19, fill: 'none',
    stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    'stroke-width': 1.8, 'aria-hidden': true });
  bell.appendChild(svgEl('path', { d: 'M10 21q2 2 4 0M12 2v2M5.5 10.5a6.5 6.5 0 0 1 13 0c0 5 2 5.5 2 7.5h-17c0-2 2-2.5 2-7.5Z' }));
  b.appendChild(bell);
  if (!compact) b.append(label);
  b.addEventListener('click', ev => {
    ev.stopPropagation();
    routeRecordReminder(target);
  });
  return b;
}

// Navigate both ways without relying on a filtered, paginated History row
// being present. Detached records use the same editor as the ladder.
window.visitReminderSource = ({ gid, mid, eid }) => {
  if (appLocked) return false;
  const v = eid && state.events.find(ev => ev.eid === eid);
  if (eid && !v) return false;
  // A previous schedule's answer still names its original group even when
  // the record has since moved to another one.
  if (v) {
    gid = v.gid;
    mid = isOrphanEvent(v) ? null : v.mid;
  }
  if (!groupById(gid)) return false;
  if (v?.pendingLocation) return placePendingRecord(v.eid);
  const m = mid && byId(mid);
  if (mid && (!m || m.gid !== gid)) return false;
  if (modalId && !dismissModal()) return false;
  if (!m && !v) {
    $('set-search').value = '';
    filterSettings();
    showView('settings');
    showSetPage('Groups');
    openGroupDetail(gid);
  } else {
    showView('history');
    if (!m) {
      openEventEditor(ladderRun([v], 'run'), groupById(gid), NO_MARKER);
      $('tally-value-pop').querySelector('input')?.focus({ preventScroll: true });
      return true;
    }
    openModal(mid);
    if (v) {
      if (typeof revealModalRecord === 'function') revealModalRecord(eid);
      const row = [...$('f-events').children].find(el => el.dataset.eid === eid);
      if (!row) return false;
      row.classList.add('reminder-source');
      row.querySelector('.ev-when').focus({ preventScroll: true });
      row.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }
  return true;
};
