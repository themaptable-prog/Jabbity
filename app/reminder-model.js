/* Project each independent reminder onto the same schedule engine as the map.
   Its schedule is shared with the actual saved row. Never attach a reminder
   to a group by its display name or its position in a list. */
'use strict';
function reminderSources(groups = state.groups) {
  const sources = [];
  for (const g of groups) {
    if (g.schedule) sources.push(g);
    for (const item of g.followUps || []) {
      sources.push({ ...item, gid:g.gid, type:'reminder', name:item.title || g.name });
    }
  }
  return sources;
}

// Older independent reminders are deliberately opt-in to logging activity.
// A review of a previous event can never create a second event by accident.
function isActivityReminder(g) {
  return !!g && (g.rid || g.type === 'reminder' ? g.schedule?.purpose === 'activity' : true);
}

function reminderOwner(g) {
  return g.rid || g.type === 'reminder' ? groupById(g.gid) : g;
}

function sameReminderSource(g, response) {
  return g.gid === response.gid && (g.rid || null) === (response.rid || null)
    && (g.schedule?.sid || null) === (response.sid || null);
}

// The original scheduled instant never changes even after repeated snoozes.
// Use the latest matching response, regardless of backup merge order.
function latestReminderResponse(g, at) {
  let latest = null;
  for (const r of state.responses || []) {
    if (r.at === at && sameReminderSource(g, r)
        && (!latest || Date.parse(r.changedAt) >= Date.parse(latest.changedAt))) latest = r;
  }
  return latest;
}

function reminderResponse(g, at, when, kind, to, target = {}, changedAt = new Date().toISOString()) {
  const owner = reminderOwner(g);
  if (!owner) return null;
  const review = kind === 'ignored' && (owner.reviewSkips ?? state.settings.reviewSkips?.[owner.type] ?? owner.type === 'circuit');
  return Jab.clean('response', {
    id:'reply-'+mintId(), gid:g.gid, rid:g.rid || null, sid:g.schedule.sid || null,
    title:g.name || owner.name || 'Reminder', at, when, kind, to, changedAt, review,
    mid:target.mid || null, eid:target.eid || null, step:target.step ?? null,
    lap:target.lap ?? null, pos:target.pos ?? null, amount:target.amount ?? null, unit:target.unit || null
  });
}

// A snooze changes the alert time only. Follow the chain for this exact
// occurrence back to its most recent explicit move, or the original slot.
function missedMedication(row,includeDue=false) {
  const g=row.g, owner=reminderOwner(g);
  if (!owner || !isActivityReminder(g) || row.blocked || (!includeDue && (g.schedule.anchor==='rolling' || !(row.expiry<Date.now()))) || (owner.type==='tally' && !owner.use)) return null;
  const action=({dose:'Taken',apply:'Applied'})[owner.use || 'dose'];
  if (!action) return null;
  let at=row.when;
  if (row.kind==='snoozed') {
    const trail=state.responses.filter(r=>r.at===row.at && sameReminderSource(g,r))
      .sort((a,b)=>Date.parse(a.changedAt)-Date.parse(b.changedAt)).reverse();
    at=row.at;
    let until=row.when;
    for (const r of trail) {
      if (r.to!==until) continue;
      if (r.kind==='moved') {at=r.to; break;}
      if (r.kind!=='snoozed') break;
      at=until=r.when;
    }
  }
  return Date.parse(at)<=Date.now()?{at,action,label:action+' on time'}:null;
}

function singleReminder(sc) {
  return sc.anchor==='grid' && sc.endsAfter===1;
}

function liveReminder(source) {
  const g = groupById(source.gid);
  if (!g) return null;
  if (!source.rid) return g.schedule ? g : null;
  return (g.followUps || []).find(item => item.rid === source.rid) || null;
}

// Before the separate response log, a schedule kept only its last change
// per time. Retain that information when replacing or deleting the series.
// Imported decisions must never create activity or new review work.
function preserveReminderChanges(source, changes) {
  if (!changes?.length) return;
  const recorded = new Set(state.responses.filter(r => sameReminderSource(source, r)).map(r => r.at));
  for (const c of changes) {
    const at = scheduleISO(c.at);
    if (recorded.has(at)) continue;
    const old = reminderResponse(source, at, at, c.kind, c.to, { mid:source.mid, eid:source.eid }, c.changedAt);
    if (old) state.responses.push({ ...old, review:false });
  }
}

function recordSingleDeletion(g) {
  const sc = g.schedule;
  const at = scheduleISO(sc.startAt);
  const change = scheduleChanges(sc).get(at);
  if (!at || (change && !change.to) || scheduleHandled(g).has(at)) return;
  const projected = orderedReminder(g) && !sameReminderTurn(g, at, activeReminderStep(g));
  const target = projected ? {} : isActivityReminder(g) ? activityTarget(g, at) : { mid:g.mid, eid:g.eid };
  const response = reminderResponse(g, at, change?.to || at, 'deleted', null, target);
  if (response) state.responses.push(response);
}

// The write and the undo snapshot must succeed together. A failed write
// must leave the visible list and the operating system queue unchanged.
function commitReminder(target, field, value, message) {
  const old = target[field], count = state.settings.changesSince;
  const replies = state.responses.length;
  if (field === 'schedule' && value && value !== old) rememberCalendarZone(value, old);
  if (field === 'followUps') {
    for (const item of value) {
      const prior = old?.find(v => v.rid === item.rid)?.schedule;
      if (item.schedule !== prior) rememberCalendarZone(item.schedule, prior || null);
    }
  }
  if (target.gid && (field === 'schedule' || field === 'followUps')) {
    for (const g of reminderSources([target])) {
      if (field === 'schedule' ? !!g.rid : !g.rid) continue;
      const replacement = g.rid ? value.find(f => g.rid === f.rid)?.schedule : value;
      if (!replacement || replacement.sid !== g.schedule.sid) preserveReminderChanges(g, g.schedule.changes);
      if (!replacement && singleReminder(g.schedule)) recordSingleDeletion(g);
    }
  }
  target[field] = value;
  if (!save({transactional:true})) {
    target[field] = old;
    state.responses.length = replies;
    state.settings.changesSince = count;
    toast('Reminder unchanged. Check storage and the reminder limits.');
    return false;
  }
  renderAll();
  toast(message);
  return true;
}

// Offer a scoped undo only while this completion is still the latest saved
// edit. A later change to any marker or course must never be rolled back
// by a button labelled for this record.
let latestCompletionUndo=null;
window.addEventListener('jabbity:cleared',()=>{latestCompletionUndo=null;});
function canUndoCompletion(response) {
  const entry=latestCompletionUndo;
  return entry && response===entry.response && histSnap===entry.after &&
    histPast[histPast.length-1]===entry.before && !histSuspend && !histApplying;
}

// A reply can advance a circuit, add a record and put a placement in For
// review. Save all of these with the response or restore every live value.
function answerReminder(g, at, kind, to = null, options = {}) {
  const live = liveReminder(g), owner = reminderOwner(g);
  if (!live || !owner || live.schedule !== g.schedule || scheduleStopped(g)) return false;
  at = scheduleISO(at);
  const sc = g.schedule;
  const when = scheduleChanges(sc).get(at)?.to || at;
  if (!at || (options.when && scheduleISO(options.when) !== when) ||
      ('sid' in options && (options.sid || null) !== (sc.sid || null))) {
    toast('That reminder changed. Review its new time.');
    return false;
  }
  const activity = isActivityReminder(g);
  const answering = kind === 'actioned' || kind === 'ignored';
  const projected = orderedReminder(g) && !sameReminderTurn(g, at, activeReminderStep(g));
  if (projected && (answering || kind === 'snoozed')) {
    toast('Respond to the earlier turn first.');
    return false;
  }
  if (!projected && activity && ((answering && options.retarget !== true) || kind === 'snoozed' || kind === 'moved')) {
    const expected = activityTarget(g, at);
    if (['mid','step','lap','pos'].some(key => options[key] != null && expected[key] != null && options[key] !== expected[key])) {
      toast('The target has changed. Review this reminder again.');
      return false;
    }
  }
  const edited = { ...g, schedule:{ ...sc } };
  if (!changeReminderInstance(edited, at, kind, to)) {
    toast('Could not change this time. Review the current schedule.');
    return false;
  }
  const before=histSnap;
  const saved = { ...owner };
  if (owner.rotation) saved.rotation = { ...owner.rotation, order:owner.rotation.order.slice() };
  const settings = { ...state.settings };
  const events = state.events.length, answers = state.occurrences.length, responses = state.responses.length;
  const rollback = () => {
    live.schedule = sc;
    for (const key of Object.keys(owner)) if (!(key in saved)) delete owner[key];
    for (const key of Object.keys(state.settings)) if (!(key in settings)) delete state.settings[key];
    Object.assign(owner, saved);
    Object.assign(state.settings, settings);
    state.events.length = events;
    state.occurrences.length = answers;
    state.responses.length = responses;
    invalidateSlots();
  };
  // A projected time can be moved or removed without tying it to today's
  // marker. Its actual turn is only known after the preceding replies.
  const target = projected ? {} : !activity ? { mid:g.mid, eid:g.eid }
    : answering ? applyActivity(g, kind, { ...options, at }) : activityTarget(g, at);
  if (activity && answering && !target) { rollback(); return false; }
  const previous = sc.changes.find(c => c.at === at);
  if (previous?.to) preserveReminderChanges(g, [previous]);
  const response = reminderResponse(g, at, when, kind, scheduleISO(to), target || {});
  if (response) state.responses.push(response);
  live.schedule = edited.schedule;
  if (!response || !save({transactional:true})) {
    rollback();
    toast('No changes saved. Check storage and try again.');
    return false;
  }
  latestCompletionUndo=activity && kind==='actioned' && before && histPast[histPast.length-1]===before
    ? {response,before,after:histSnap} : null;
  renderAll();
  const placement = activity && target?.eid && state.events.some(v => v.eid === target.eid && v.pendingLocation);
  toast({
    actioned:placement ? 'Recorded · Location needed in For review' : activity ? 'Activity recorded' : 'Review complete',
    ignored:response.review ? 'Skipped · Saved in For review' : 'Skipped', deleted:'One reminder deleted',
    moved:'Reminder moved', snoozed:'Reminder snoozed'
  }[kind]);
  return true;
}

// Only a manual review or an older acknowledgement can be reopened here.
// Activity outcomes have their own correction path, with progress checks.
function reopenReminder(g, at) {
  const live = liveReminder(g);
  if (!live || live.schedule !== g.schedule || scheduleStopped(g) ||
      !g.schedule.changes.some(c => c.at === at && ['actioned','ignored'].includes(c.kind))) return false;
  const responses = state.responses;
  const answer = latestReminderResponse(g, at);
  if (answer && isActivityReminder(g)) return false;
  if (answer) state.responses = responses.filter(r => r !== answer);
  const next = { ...g.schedule, changes:g.schedule.changes.filter(c => c.at !== at) };
  if (commitReminder(live, 'schedule', next, 'Reminder reopened')) return true;
  state.responses = responses;
  return false;
}

async function deleteReminderSeries(g) {
  const group = groupById(g.gid), original = g.schedule;
  if (!group || !original) return false;
  const name = g.rid ? g.name : group.name;
  const single = singleReminder(original);
  const label = single ? 'reminder' : 'series';
  const effect = single ? 'This removes the pending alert.' :
    'This removes all remaining times and snoozes in this series.';
  if (!await confirmBox('Delete the '+label+' “'+name+'”? '+effect+' Response history, records, pending placements and other schedules stay in place.', 'Continue')) return false;
  if (!await confirmBox('Confirm deletion of the '+label+' “'+name+'” in '+group.name+'?', 'Delete '+label)) return false;
  if (liveReminder(g)?.schedule !== original || group !== groupById(g.gid)) {
    toast('The schedule changed. Review it before deleting.');
    return false;
  }
  return g.rid
    ? commitReminder(group, 'followUps', group.followUps.filter(f=>f.rid!==g.rid), single?'Reminder deleted':'Series deleted')
    : commitReminder(group, 'schedule', null, 'Medication schedule removed');
}
