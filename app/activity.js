/* A scheduled activity can be answered before the user places its marker.
   One completion writes one record. Placing it later only attaches a marker.
   The scheduler commits the response, activity and progress together. */
'use strict';

function courseProgress(g) {
  if (g?.type !== 'countdown') return 0;
  // Legacy courses may have reused existing markers for additional events.
  // Only use the visible count when no progress has been migrated yet.
  return Number.isInteger(g.courseProgress) ? g.courseProgress :
    state.entries.filter(e => e.gid === g.gid && !e.archived).length;
}

// A manual tap can also answer a reminder. Snapshot only the fields a tap
// can change. This avoids copying the full log for every press.
function beginMapActivity(g) {
  const prior = { ...g, rotation:g.rotation && {...g.rotation, order:g.rotation.order.slice()} };
  const schedules = reminderSources([g]).map(s => [liveReminder(s),s.schedule,s.schedule.changes,s.schedule.timeZone]);
  const records = state.events.length, replies = state.responses.length, answers = state.occurrences.length;
  const {placeSeq,changesSince} = state.settings;
  return function commit(restoreMarker) {
    if (save({transactional:true})) return true;
    state.events.length = records;
    state.responses.length = replies;
    state.occurrences.length = answers;
    Object.assign(g, prior);
    for (const [item,schedule,changes,timeZone] of schedules) {
      if (item) item.schedule=schedule;
      schedule.changes = changes;
      if (timeZone === undefined) delete schedule.timeZone;
      else schedule.timeZone = timeZone;
    }
    Object.assign(state.settings,{placeSeq,changesSince});
    restoreMarker?.();
    refreshDeadCopies();
    toast('Could not save. Your records and reminders are unchanged.');
    return false;
  };
}

function activityTarget(source, at) {
  const g = groupById(source.gid);
  const sc = source.schedule;
  const target = { mid:null, eid:null, step:null, lap:null, pos:null, amount:null, unit:null };
  if (!g || !sc || (source.rid && sc.purpose !== 'activity')) return target;
  const previous = at && latestReminderResponse(source, at);
  const pinned = previous && (previous.kind === 'snoozed' || previous.kind === 'moved') ? previous : null;
  if (g.type === 'circuit') {
    target.mid = pinned?.mid || nextInSet(g)?.id || null;
    target.lap = pinned?.lap || (g.loopsDone || 0) + 1;
    target.pos = pinned?.pos || (target.mid && (g.rotation?.order.indexOf(target.mid) + 1 || null));
  } else if (g.type === 'countdown') {
    target.step = pinned?.step || courseProgress(g) + 1;
  } else if (g.type === 'tally') {
    target.mid = pinned?.mid || sc.targetMid || null;
    target.unit = pinned?.unit || sc.unit || tallyUnit(g);
    const marker = target.mid && byId(target.mid);
    target.amount = pinned?.amount ?? (sc.amountMode === 'ask' ? null
      : sc.amountMode === 'fixed' ? sc.amount : marker ? tallyAmountOf(marker) : null);
  }
  return target;
}

// A Series or Countdown creates a new marker later. Only a Circuit has
// a known site whose own default may apply when we answer a reminder.
function reminderQuantityRule(group, marker) {
  if (!group?.quantity || group.type==='tally') return null;
  return JSON.stringify([group.quantity.unit, group.quantity.mode, quantityOf(group,marker)?.value]);
}

// undefined rejects a reply. null is a deliberate unmeasured record.
function activityReplyQuantity(group, marker, options) {
  const rule=reminderQuantityRule(group,marker);
  const reject=message=>{toast(message);return undefined;};
  if ('quantityRule' in options && options.quantityRule!==rule)
    return reject('The amount settings changed. Review this reminder again.');
  if (options.quantity===null) return null;
  if (options.quantity!==undefined) {
    const value=quantityValue(options.quantity?.value);
    if (!rule || value===null || options.quantity?.unit!==group.quantity.unit)
      return reject('Check the amount and unit before recording.');
    return {value,unit:group.quantity.unit};
  }
  if (needsQuantityPrompt(group,marker)) return reject('Enter the amount or choose to record without one.');
  return quantityOf(group,marker);
}

// A rejected reply leaves the original reminder open. No record is written
// on a skip, even if it advances a circuit or closes its final lap.
function applyActivity(source, kind, options = {}) {
  const g = groupById(source.gid);
  const fail = message => { toast(message); return null; };
  if (!g || !['actioned','ignored'].includes(kind) ||
      (source.rid && source.schedule.purpose !== 'activity')) return null;
  // Only an explicit in-app decision can replace a pinned target. Re-read
  // the live turn and require the displayed choice to match it.
  const retarget = options.retarget === true;
  const t = activityTarget(source, retarget ? null : options.at);
  const completed = kind === 'actioned';
  const now = new Date().toISOString();
  const actual = options.activityAt || now;
  if (!Number.isFinite(Date.parse(actual)) || Date.parse(actual) > Date.now()) {
    return fail('Choose a completion time up to now.');
  }
  if (completed && !canRecordInGroup(g)) return null;
  let marker;
  if (g.type === 'circuit') {
    marker = t.mid && byId(t.mid);
    if (circuitPlacing(g) || !marker || marker.id !== nextInSet(g)?.id ||
        t.pos !== g.rotation.order.indexOf(t.mid) + 1 || t.lap !== (g.loopsDone || 0) + 1 ||
        ((retarget || options.mid) && options.mid !== t.mid) ||
        (options.pos != null && options.pos !== t.pos) || (options.lap != null && options.lap !== t.lap)) {
      return fail('The circuit has changed. Review the next site before continuing.');
    }
  } else if (g.type === 'countdown') {
    if (countdownDone(g) || t.step !== courseProgress(g) + 1 || t.step > Jab.limits.COUNTDOWN_MAX ||
        ((retarget || options.step != null) && options.step !== t.step)) {
      return fail('This step has changed. Review the remaining count.');
    }
  } else if (g.type === 'tally') {
    if (retarget) {
      if (!options.mid || (completed && options.amount == null)) return fail('Confirm the marker and amount for this time.');
      t.mid = options.mid;
      t.unit = tallyUnit(g);
    } else {
      if (t.mid && options.mid && t.mid !== options.mid) return fail('This reminder belongs to another marker.');
      t.mid ||= options.mid || null;
    }
    marker = t.mid && byId(t.mid);
    if (completed) {
      if (!marker || marker.archived || marker.gid !== g.gid || t.unit !== tallyUnit(g) ||
          (options.unit && options.unit !== t.unit)) {
        return fail('Check the marker and unit on this schedule before logging.');
      }
      const amount = options.amount ?? t.amount ??
        (source.schedule.amountMode === 'ask' || source.schedule.amountMode === 'fixed' ? null : tallyAmountOf(marker));
      if (!Number.isInteger(amount) || amount < 1 || amount > TALLY_MAX) {
        return fail('Enter an amount from 1 to ' + TALLY_MAX + '.');
      }
      t.amount = amount;
    }
  }
  if (completed) {
    const quantity = g.type==='tally' ? null : activityReplyQuantity(g,marker,options);
    if (quantity===undefined) return null;
    if (marker) {
      const ev = addEvent(marker, { at:actual, created:now, amount:t.amount, unit:t.unit, quantity, noMatch:true, extraRecord:options.extraRecord });
      if (!ev) return null;
      t.eid = ev.eid;
    } else {
      // Reserve the numbering position now so out-of-order placement cannot
      // reverse the sequence of completed activities.
      state.settings.placeSeq = (state.settings.placeSeq || 0) + 1;
      const ev = { eid:mintId(), gid:g.gid, mid:NO_MARKER_ID, amount:1, at:actual, created:now,
        ...(g.trackSite===false ? {withoutSite:true} : {pendingLocation:true}), placeSeq:state.settings.placeSeq };
      if (quantity) ev.quantity=quantity;
      if (g.type === 'countdown' && !options.extraRecord) g.courseProgress = ev.courseStep = t.step;
      state.events.push(ev);
      t.eid = ev.eid;
    }
  }
  if (completed && t.eid) {
    const v=state.events.find(e=>e.eid===t.eid);
    if (options.holdClock) v.holdClock=true;
    if (options.note) v.note=options.note.slice(0,1500);
    if (options.recordedBy || Vault.who?.name) v.recordedBy=String(options.recordedBy || Vault.who.name).slice(0,128);
  }
  if (g.type === 'circuit' && !options.extraRecord) advanceSet(g, marker.id, !completed, actual);
  return t;
}

// A correction belongs to the skipped turn even if the live circuit has
// subsequently advanced, or that skip finished its final counted lap.
function correctSkippedTurn(response, iso, options={}) {
  const at = scheduleISO(iso);
  const g = groupById(response?.gid);
  const m = response?.mid && byId(response.mid);
  if (!at || Date.parse(at)>Date.now()) { toast('Choose a time up to now.'); return false; }
  if (!state.responses.includes(response) || response.kind !== 'ignored' || response.eid ||
      !response.lap || !response.pos || g?.type !== 'circuit' || !m || m.gid !== g.gid ||
      groupEventRoom(g.gid) <= 0) {
    toast('The skipped turn is unavailable. Review the marker and medication.'); return false;
  }
  const now = new Date().toISOString();
  const ev = { eid:mintId(), gid:g.gid, mid:m.id, amount:1, pos:response.pos, at, created:now };
  const quantity=activityReplyQuantity(g,m,options);
  if (quantity===undefined) return false;
  if (quantity) ev.quantity=quantity;
  const old = {...response}, rotation = {...g.rotation}, count = state.settings.changesSince;
  const schedule = response.rid ? g.followUps?.find(f=>f.rid===response.rid)?.schedule : g.schedule;
  const change = schedule && (schedule.sid || null) === (response.sid || null) &&
    schedule.changes?.find(c=>c.at===response.at && c.kind==='ignored');
  const oldChange = change && {...change};
  if (change) Object.assign(change, {kind:'actioned',changedAt:now});
  state.events.push(ev);
  Object.assign(response,{kind:'actioned',eid:ev.eid,review:false,skippedAt:old.changedAt,changedAt:now});
  if (g.rotation) {
    g.rotation.usedCount = (g.rotation.usedCount || 0) + 1;
    if ((g.rotation.skipId || g.rotation.lastId) && g.rotation.order.includes(m.id) &&
        (!g.rotation.lastUsedAt || Date.parse(at)>Date.parse(g.rotation.lastUsedAt))) {
      // Keep the actual next turn pinned if correcting an older skip.
      g.rotation.skipId ||= g.rotation.lastId;
      g.rotation.lastId=m.id;
      g.rotation.lastUsedAt=at;
    }
  }
  if (!save({transactional:true})) {
    state.events.pop();
    delete response.skippedAt;
    Object.assign(response,old);
    if (change) Object.assign(change,oldChange);
    if (g.rotation) Object.assign(g.rotation,rotation);
    state.settings.changesSince=count;
    toast('Correction not saved. Your previous record is unchanged.');
    return false;
  }
  renderAll();
  window.refreshReminders?.();
  toastU('Recorded the skipped turn. The next site stays the same.');
  return true;
}

function pendingRecord(eid) {
  return state.events.find(v=>v.eid===eid && v.pendingLocation && v.mid===NO_MARKER_ID);
}

function placePendingRecord(eid) {
  const ev = pendingRecord(eid), g = ev && groupById(ev.gid);
  if (appLocked || !g || !['series','countdown'].includes(g.type)) {
    toast('This record no longer needs a marker.'); return false;
  }
  if (modalId && !dismissModal()) return false;
  if (replay.on) replayClose();
  if (measure.mode !== 'off') {
    measure.mode='off';
    $('vt-measure').textContent='Measure: off';
  }
  cancelMove(false);
  tallyPlacing = null;
  closeTallyValuePop(false);
  bodyHidden.delete(g.gid);
  setActiveGroup(g.gid);
  setDrawer(false);
  showView('body');
  pendingPlacement=eid;
  $('move-banner-text').textContent='Place '+g.name+' · '+fmtShort(ev.at)+
    (ev.quantity || g.quantity?' · '+quantityText(ev.quantity):'');
  $('move-banner').hidden=false;
  stage.classList.add('moving');
  renderClickIntent();
  return true;
}

function placePendingAt(eid,pt) {
  if (!pt) { toast('Tap the body map to place this record.'); return false; }
  const ev = pendingRecord(eid), g=ev && groupById(ev.gid);
  if (!g || !['series','countdown'].includes(g.type) || state.settings.activeGid !== ev.gid) {
    cancelMove(true); toast('Placement cancelled. Review the record again.'); return false;
  }
  if (!addEntry(pt.x,pt.y,{gid:ev.gid, noEvent:true, pendingEvent:ev, quiet:true})) return false;
  cancelMove(false);
  renderClickIntent();
  toastU('Added the location to the '+fmtShort(ev.at)+' record');
  return true;
}

function offerMapPlacement(g,pt) {
  if (!g || !['series','countdown'].includes(g.type)) return false;
  const records=state.events.filter(ev=>ev.gid===g.gid && ev.pendingLocation && ev.mid===NO_MARKER_ID)
    .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  if (!records.length) return false;
  const due = new Map(state.responses.filter(r=>r.eid && r.kind==='actioned').map(r=>[r.eid,r.at]));
  const choices=records.map(v=>({
    gid:v.eid,
    label:'Place '+fmtShort(v.at)+' record'+(v.courseStep?' · Step '+v.courseStep:'')+
      (v.quantity || g.quantity?' · '+quantityText(v.quantity):'')+
      (records.length>1 && due.has(v.eid)?' · Due '+fmtShort(due.get(v.eid)):'')
  }));
  if (g.trackSite!==false && !countdownDone(g)) choices.push({gid:null,label:'Record a new activity here'});
  const originalSide=side;
  openChooser('What belongs at this spot in '+g.name+'?',choices,eid=>{
    if (groupById(g.gid)!==g || state.settings.activeGid!==g.gid || side!==originalSide) return;
    if (eid) placePendingAt(eid,pt);
    else if (g.trackSite!==false && !countdownDone(g)) addEntry(pt.x,pt.y,{gid:g.gid,manualTap:true});
  });
  return true;
}
