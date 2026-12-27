/* The agenda shares the scheduler with the map and the native queue.
   Actions address the original slot, even when two items now ring together. */
'use strict';
(() => {
  const root=$('agenda'), alerts=$('alert-options'), add=$('reminder-add');
  const pageSize=20;
  let filter={}, mode='upcoming', limit=pageSize, from='', editor=null, timer;
  const el=(tag,cls,text)=>{
    const e=document.createElement(tag);
    if (cls) e.className=cls;
    if (text) e.textContent=text;
    return e;
  };
  function button(label,fn,cls='') {
    const b=el('button','btn '+cls,label);
    b.type='button';
    b.addEventListener('click',fn);
    return b;
  }
  const note=text=>el('p','agenda-note',text);
  const dateKey=iso=>toLocalInput(iso).slice(0,10);
  const nowISO=()=>new Date().toISOString();
  const recordOf=g=>g.eid && state.events.find(v=>v.eid===g.eid);
  const matches=g=>(!filter.sourceId || (g.rid||'primary')===filter.sourceId) && (!filter.gid || g.gid===filter.gid) && (!filter.mid || g.mid===filter.mid || g.schedule?.targetMid===filter.mid)
    && (!filter.eid || g.eid===filter.eid);
  const sourceLabel=g=>g.eid?'record':g.mid?'marker':'group';
  const asTitle=g=>g.name || groupById(g.gid)?.name || 'Reminder';
  const kindName={moved:'Moved',snoozed:'Snoozed',ignored:'Skipped',actioned:'Completed',deleted:'Deleted'};
  function context(g) {
    const group=groupById(g.gid);
    if (!group) return '';
    const record=recordOf(g);
    const marker=g.mid && byId(g.mid);
    return [g.rid || g.mid || g.eid ? group.name : 'Group schedule',
      g.eid ? record ? 'Record · '+reminderRecordName(record) : 'Removed record'
        : g.mid ? marker ? 'Marker · '+markerName(marker) : 'Removed marker' : '',
      window.reminderMuted?.(g.gid)?'Phone muted':''].filter(Boolean).join(' · ');
  }
  function visit(g) {
    if (!window.visitReminderSource(g)) toast('This item is no longer available.');
  }
  function sourceButton(g) {
    return button('Open '+sourceLabel(g),()=>visit(g),'visit-source');
  }
  function editGroup(gid) {
    const g=groupById(gid);
    if (g) edit(g);
  }
  function mountEditor(form) {
    clearTimeout(timer);
    add.hidden=alerts.hidden=true;
    editor=form;
    root.replaceChildren(editor);
    $('app-main').scrollTop=0;
    root.querySelector('h3').focus({preventScroll:true});
  }
  function reset() { limit=pageSize; from=''; delete filter.manageAt;delete filter.when;delete filter.responseId;delete filter.sourceId; }
  function showList(next) {
    editor=null;
    queueMicrotask(()=>window.dispatchEvent(new Event('jabbity:editor-closed')));
    add.hidden=alerts.hidden=false;
    if (next?.mode) { openReminders(next); return; }
    refresh();
    $('app-main').scrollTop=0;
    add.focus({preventScroll:true});
  }
  function edit(source,initial=filter) {
    mountEditor(reminderEditor(source,initial,showList));
  }
  function exceptionButton(g,host) {
    if (singleReminder(g.schedule) || scheduleStopped(g) || !nextDue(g,nowISO())) return;
    host.append(button('Future exceptions',()=>{
      if (liveReminder(g)?.schedule!==g.schedule) { refresh();return; }
      mountEditor(window.futureEditor(g,showList));
    },'future-exceptions'));
  }
  function seriesButtons(g) {
    const box=el('div','agenda-actions');
    const single=singleReminder(g.schedule);
    box.append(button(!g.rid?'Edit group schedule':single?'Edit reminder':'Edit series',()=>edit(g),'edit-schedule'));
    if (g.schedule.needsTypeReview) box.append(note(reminderProblems(g)));
    else if (!single || g.schedule.pausedAt) {
      const sc=g.schedule;
      const paused=sc.pausedAt;
      box.append(button(paused?'Resume series':'Pause series',async()=>{
        if (!paused && sc.pauses.length>=Jab.limits.MAX_OCCURRENCES) {toast('Pause history full.');return;}
        const msg=paused ? 'Resume this series? Times during the pause stay skipped. Earlier unanswered reminders will reappear.' :
          'Pause all reminders in this series? Times during the pause will be skipped. Other reminders continue.';
        if (!await confirmBox(msg,paused?'Resume series':'Pause series')) return;
        const live=liveReminder(g);
        if (live?.schedule!==sc) {toast('This series changed. Review it again.');return;}
        const now=nowISO(), pauses=[...sc.pauses];
        if (paused && Date.parse(now)>Date.parse(paused)) pauses.push({from:paused,to:now});
        commitReminder(live,'schedule',{...sc,pauses,pausedAt:paused?null:now},paused?'Series resumed':'Series paused');
      }));
    }
    box.append(button(single?'Delete reminder':'Delete series',()=>deleteReminderSeries(g),'remove-reminder'));
    return box;
  }
  async function removeOne(g,row) {
    const sc=g.schedule;
    if (!await confirmBox('Delete only “'+asTitle(g)+'” at '+reminderDate(row.when)+'? Other times and records stay unchanged.', 'Continue')) return;
    if (!await confirmBox('Confirm deletion of this one reminder on '+reminderDate(row.when)+'?', 'Delete this one')) return;
    if (liveReminder(g)?.schedule===sc) answerReminder(g,row.at,'deleted');
    else toast('This schedule changed. Review it again.');
  }
  function controls(g,row) {
    const sc=g.schedule;
    const single=singleReminder(sc);
    const activity=isActivityReminder(g), owner=reminderOwner(g);
    const replacement=changedReminderTarget(g,row.at);
    const target=replacement || activityTarget(g,row.at);
    const box=el('div','agenda-controls');
    const direct=el('div','agenda-actions');
    box.append(el('h4',null,single?'One-time reminder':'This reminder only'));
    if (g.rid) box.append(el('strong','agenda-title',asTitle(g)));
    if (g.mid || g.eid) box.append(sourceButton(g));
    if (row.at!==row.when) box.append(note((kindName[row.kind] || 'Changed')+' · Originally '+reminderDate(row.at)));
    if (window.reminderMuted?.(g.gid)) box.append(note('Phone alerts muted for this group.'));
    if (window.resendReminder && Date.parse(row.when)<=Date.now()) {
      const resend=button('Resend notification',async()=>{
        resend.disabled=true;
        try {await window.resendReminder(g,row);}
        finally {resend.disabled=false;}
      },'resend-notification');
      box.append(resend,note('Send this due notification again without changing its time.'));
    }
    if (!row.blocked && activity) {
      const detail=responseDetail({...target,gid:g.gid});
      if (detail) box.append(note(detail));
      if (owner.quantity) box.append(note(reminderQuantityLabel(owner,target.mid && byId(target.mid))));
    }
    const one=(kind,to=null,options={},place=false)=>{
      if (liveReminder(g)?.schedule!==sc) { toast('This schedule changed. Review it again.');refresh();return false; }
      const ok=answerReminder(g,row.at,kind,to,{when:row.when,...(replacement?{}:{mid:target.mid,step:target.step,lap:target.lap,pos:target.pos}),...options});
      if (ok) {
        refresh();
        if (activity && kind==='actioned') {
          const r=latestReminderResponse(g,row.at);
          const ev=r?.eid && pendingRecord(r.eid);
          if (ev) {
            if (!place || !placePendingRecord(ev.eid)) {
              openReminders({gid:g.gid,mode:'review',responseId:r.id});
              toast('Recorded · Place now or return later');
            }
          }
        }
      }
      return ok;
    };
    if (row.blocked) {
      box.append(note('An earlier turn is unresolved. Respond to it before completing or skipping this time.'),
        button('Review current turn',()=>openReminders({gid:g.gid,mode:Date.parse(row.blockedWhen)>Date.now()?'upcoming':'due',when:Date.parse(row.blockedWhen),sourceId:row.blockedRid||'primary',manageAt:row.blockedBy})));
    } else {
      let label='Complete review';
      let effect='This closes the reminder without adding a record.';
      const logged=activity && owner.type==='tally';
      if (activity) {
        label=({series:'Complete',countdown:'Complete step '+target.step,circuit:'Complete site '+(target.pos||''),tally:'Log amount'})[owner.type];
        effect=({series:'Complete logs the time now. Place the marker now or later in For review.',
          circuit:'Complete records this site. Skip advances to the next site without logging a use.',
          countdown:'Complete uses one step. Skip keeps the remaining count.',
          tally:'Log one amount. Skip adds nothing to the total.'})[owner.type];
      }
      box.append(note(effect));
      let amount;
      const problem=reminderProblems(g);
      if (problem) box.append(button(problem,()=>edit(g),'review-problem'));
      const currentName=[responseDetail({...target,gid:g.gid}),target.unit].filter(Boolean).join(' · ');
      if (replacement && !problem) box.append(note('The original target changed. Current target · '+currentName));
      const respond=async(kind,options={},place=false)=>{
        if (replacement && !problem) {
          const action=kind==='ignored'?'Skip':'Complete';
          if (!await confirmBox(action+' this reminder for '+currentName+' instead of its original target?',action+' for current target')) return;
          Object.assign(options,{retarget:true,mid:target.mid,step:target.step,lap:target.lap,pos:target.pos,unit:target.unit});
        }
        return one(kind,null,options,place);
      };
      if (logged) {
        amount=el('input','reply-amount');
        amount.type='number'; amount.inputMode='numeric';amount.min='1';amount.max=String(Jab.limits.TALLY_MAX);
        amount.value=replacement?'':target.amount || '';
        if (amount.value) label='Log '+target.amount+' '+target.unit;
        box.append(reminderField('Amount in '+target.unit+' for this time',amount));
      }
      const readQuantity=activity && !logged && reminderQuantityInput(box,owner,target.mid && byId(target.mid));
      const complete=async(place=false)=>{
        if (amount && (!amount.value || !amount.validity.valid)) {amount.focus();toast('Enter an amount from 1 to '+amount.max);return;}
        const options=amount?{amount:amount.valueAsNumber,unit:target.unit}:readQuantity?readQuantity():{};
        if (!options) return;
        if (place && Date.parse(row.when)>Date.now() &&
            !await confirmBox('This reminder is scheduled for '+reminderDate(row.when)+'. Record the activity now and place the marker?', 'Record now')) return;
        return respond('actioned',options,place);
      };
      const done=button(label,()=>complete(),'primary mark-done');
      done.disabled=!!problem;
      if (amount) amount.oninput=()=>{amount.dataset.editing='true';done.textContent=amount.value?'Log '+amount.value+' '+target.unit:'Log amount';};
      const skip=button(activity && owner.type==='circuit'?'Skip site '+(target.pos||''):'Skip',()=>respond('ignored'),'mark-ignored');
      skip.disabled=!!problem && owner.type==='circuit';
      direct.append(done,skip);
      if (activity && ['series','countdown'].includes(owner.type)) {
        const place=button('Complete & place marker',()=>complete(true),'complete-place');
        place.disabled=!!problem;
        direct.append(place);
      }
      if (activity && !problem && !replacement) {
        direct.append(button('Record with timing options',()=>{
          if (amount && (!amount.value || !amount.validity.valid)) {amount.focus();toast('Check the amount.');return;}
          const options=amount?{amount:amount.valueAsNumber,unit:target.unit}:readQuantity?readQuantity():{};
          if (options && liveReminder(g)?.schedule===sc) recordTiming.agenda(g,row,options,refresh);
        },'record-timing'));
      }
      box.append(direct);
      const delay=nextSnooze(g,row.at);
      const base=()=>Math.max(Date.now(),Date.parse(row.when));
      const snooze=async n=>{
        if (!Number.isInteger(n) || n<1 || n>525600) return toast('Choose a whole number of minutes.');
        const to=new Date(base()+n*60000).toISOString();
        const other=reminderInstances(g,nowISO(),2).upcoming.find(r=>r.at!==row.at && Date.parse(r.when)<=Date.parse(to));
        if (other && !await confirmBox('Another time is scheduled for '+reminderDate(other.when)+'. Snooze this one until '+reminderDate(to)+'? Both times will remain scheduled.','Snooze this one')) return;
        one('snoozed',to);
      };
      if (delay) {
        const until=new Date(base()+delay*60000).toISOString();
        const caption=dateKey(until)===dateKey(nowISO())?fmtTime(until):reminderDate(until);
        box.append(button('Snooze '+reminderDuration(delay)+' · '+caption,()=>snooze(delay),'snooze'));
      }
      const custom=el('details','agenda-custom');
      custom.open=!delay;
      const minutes=el('input','custom-minutes');
      minutes.type='number';minutes.min='1';minutes.max='525600';minutes.inputMode='numeric';minutes.value=delay||10;
      custom.append(el('summary','','Custom snooze'),reminderField('Minutes for this time',minutes),
        button('Apply delay',()=>snooze(minutes.valueAsNumber)));
      box.append(custom);
    }
    const form=el('form','agenda-move');
    const input=el('input','move-time');
    input.type='datetime-local';input.required=true;
    input.value=toLocalInput(new Date(Math.max(Date.now(),Date.parse(row.when))+3600000).toISOString()).slice(0,16);
    input.setAttribute('aria-label','New date and time');
    const submit=el('button','btn','Move time');submit.type='submit';form.append(input,submit);
    form.onsubmit=async e=>{
      e.preventDefault();
      const to=reminderInputTime(input.value);
      if (!to || Date.parse(to)<=Date.now()) {toast('Choose a valid future time.');input.focus();return;}
      if (!await confirmBox('Move only this reminder from '+reminderDate(row.when)+' to '+reminderDate(to)+'?'+
          (single?'':' The series keeps its usual times.'),'Move reminder')) return;
      one('moved',to);
    };
    box.append(el('h4',null,'Choose a different time'),form);
    if (single) box.append(button('Delete reminder',()=>deleteReminderSeries(g),'remove-reminder'));
    else box.append(button('Delete this one',()=>removeOne(g,row),'remove-reminder'));
    const other=el('div','agenda-other');
    other.append(el('h4',null,'Schedule'),note(reminderInterval(sc)+' · '+describeSnooze(snoozeRuleFor(g))),
      button('View schedule',()=>openReminders({gid:g.gid,mode:'schedules',sourceId:g.rid || 'primary'}),'view-schedule'));
    exceptionButton(g,other);
    box.append(other);
    return box;
  }
  function seriesCard(g,now) {
    const card=el('article','agenda-item agenda-series');
    const next=nextDue(g,now), due=reminderInstances(g,now,1).due.length;
    const status=g.schedule.pausedAt?'Paused':scheduleStopped(g)?'Group complete':next?'Next · '+reminderDate(next):due?'Awaiting action':'Finished';
    card.append(el('h3',null,asTitle(g)),note(context(g)),el('p','agenda-rhythm',reminderInterval(g.schedule)),note(status),
      note(isActivityReminder(g)?'Logs activity · '+reminderOwner(g).type:'Review only · no new activity'),
      note('Snooze · '+describeSnooze(snoozeRuleFor(g))));
    const owner=reminderOwner(g);
    if (isActivityReminder(g) && owner.quantity) card.append(note(reminderQuantityLabel(owner,owner.type==='circuit'?nextInSet(owner):null)));
    card.append(note((owner.reviewSkips ?? state.settings.reviewSkips[owner.type])?'Skips go to For review and History.':'Skips stay in History only.'));
    if (g.schedule.timeZone) card.append(note('Calendar · '+g.schedule.timeZone+' · Times shown on this device'));
    if (reminderProblems(g)) card.append(note(reminderProblems(g)));
    const preview=el('details','agenda-custom');
    preview.append(el('summary','','Next times and history'));
    for (const r of reminderInstances(g,now,3).upcoming)
      preview.append(button(reminderDate(r.when),()=>manageAgendaSlot(g,r)));
    preview.append(button('Schedule history',()=>openReminders({gid:g.gid,mode:'history',sourceId:g.rid||'primary'})));
    card.append(preview);
    const bar=seriesButtons(g);
    bar.prepend(sourceButton(g));
    exceptionButton(g,bar);
    if (next && !window.JabbityNative?.notifications) bar.append(button('Save calendar file',()=>window.jabbityCalendar(g)));
    card.append(bar);
    return card;
  }
  // The collapsed agenda has only two primary destinations. Any extra
  // context, including amounts and changes, appears with this time's actions.
  function slotCard(row,now) {
    const g=row.g, owner=groupById(g.gid);
    const card=el('article','agenda-item agenda-slot');
    card.dataset.at=row.at;
    const linkedRecord=g.eid && recordOf(g);
    const marker=markerReminderTarget(g,row);
    const label=marker && markerName(marker);
    const couldPlace=!row.blocked && !reminderProblems(g) && isActivityReminder(g) && ['series','countdown'].includes(owner.type);
    const head=el('div','slot-head');
    const manage=button('',()=>{
      const active=card.querySelector('.agenda-controls');
      if (active) active.remove();
      else {
        root.querySelector('.manage-reminder[aria-expanded=true]')?.click();
        card.append(controls(g,row));
        card.scrollIntoView({block:'start'});
      }
      manage.setAttribute('aria-expanded',String(!active));
    },'manage-reminder');
    manage.setAttribute('aria-label',['Manage',fmtFull(row.when),owner.name,
      g.rid && g.name!==owner.name && g.name,label,kindName[row.kind]].filter(Boolean).join(' · '));
    manage.setAttribute('aria-expanded','false');
    const stamp=el('time','agenda-time',fmtTime(row.when));
    stamp.dateTime=row.when;
    manage.append(stamp);
    if (mode==='upcoming' && !singleReminder(g.schedule)) {
      manage.append(el('span','slot-relative','in '+spanText(Date.parse(row.when)-Date.parse(now))));
    }
    const names=el('div','slot-names');
    const group=button(owner.name,()=>visit({gid:g.gid}),'slot-group');
    group.setAttribute('aria-label','Open group · '+owner.name);
    names.append(group);
    if (label) {
      const markerLink=button(label,()=>visit({gid:g.gid,mid:marker.id,eid:linkedRecord?.mid===marker.id?linkedRecord.eid:null}),'slot-marker visit-source');
      markerLink.setAttribute('aria-label',(linkedRecord?.mid===marker.id?'Open record · ':'Open marker · ')+label);
      names.append(markerLink);
    } else if (linkedRecord?.pendingLocation) {
      names.append(button('Place marker',()=>placePendingRecord(linkedRecord.eid),'slot-marker place-pending'));
    } else if (couldPlace) {
      names.append(button('Place marker now',()=>{
        if (manage.getAttribute('aria-expanded')!=='true') manage.click();
        card.querySelector('.complete-place')?.focus({preventScroll:true});
      },'slot-marker place-shortcut'));
    }
    head.append(manage,names);card.append(head);
    return card;
  }
  function historyCard(row) {
    const g=row.g;
    const card=el('article','agenda-item');
    card.dataset.at=row.at;
    const info=el('div','agenda-info');
    const timing=el('div','agenda-timing');
    const stamp=el('time','agenda-time',fmtTime(row.when));
    stamp.dateTime=row.when;
    timing.append(stamp);
    if (kindName[row.kind]) timing.append(el('span','agenda-tag',kindName[row.kind]));
    info.append(el('h3',null,asTitle(g)),note(context(g)));
    const brief=el('div','agenda-brief');
    brief.append(timing,info);
    card.append(brief);
    const actions=el('div','agenda-actions');
    const r=row.response;
    if (r) {
      card.dataset.response=r.id;
      info.append(note('Originally due '+reminderDate(r.at)));
      if (responseDetail(r)) info.append(note(responseDetail(r)));
      if (r.skippedAt) info.append(note('Corrected from skip · '+reminderDate(r.skippedAt)));
      if (r.to) info.append(note('Changed to '+reminderDate(r.to)));
      if (r.kind==='actioned' && r.eid) {
        const ev=state.events.find(e=>e.eid===r.eid);
        if (ev) {
          info.append(note('Record · '+reminderDate(ev.at)));
          if (ev.timing) info.append(note(recordTiming.label(ev)));
          if (ev.placedAt) info.append(note('Placed · '+reminderDate(ev.placedAt)));
          if (ev.pendingLocation) actions.append(button('Place marker',()=>placePendingRecord(ev.eid),'place-pending'));
          else actions.append(sourceButton({gid:ev.gid,mid:ev.mid,eid:ev.eid}));
          showReminderQuantity(info,actions,ev);
          addCompletionUndo(actions,r);
        }
      }
      if (r.kind==='ignored') actions.append(reviewSkipButtons(r,r.review));
    }
    if (row.manual && g.schedule && !scheduleStopped(g) && !scheduleBreak(g.schedule,row.at) && scheduleSlotDuration(reminderClock(g),row.at)!==null) {
      actions.append(button('Reopen',async()=>{
        if (await confirmBox('Restore the original time on '+reminderDate(row.at)+'? Past times return to Due. Future times can alert again.','Reopen')) {
          reopenReminder(g,row.at); refresh();
        }
      }));
    }
    if (!actions.childElementCount && groupById(g.gid)) actions.append(sourceButton(g));
    card.append(actions);
    return card;
  }
  function history(sources) {
    const rows=[];
    const events=new Map(state.events.map(v=>[v.eid,v]));
    const key=(g,at)=>JSON.stringify([g.gid,g.rid||null,g.sid||g.schedule?.sid||null,at]);
    const logged=new Set();
    for (const r of state.responses) {
      const source=sources.find(g=>sameReminderSource(g,r));
      if (!source && !matches(r) || filter.responseId && filter.responseId!==r.id) continue;
      const g=source || {gid:r.gid,name:r.title,rid:r.rid};
      logged.add(key(r,r.at));
      rows.push({g,at:r.at,when:r.changedAt,kind:r.kind,response:r,
        manual:!!source && !isActivityReminder(source) && ['actioned','ignored'].includes(r.kind)});
    }
    if (!filter.responseId) {
      for (const o of state.occurrences) {
        const owner=groupById(o.gid);
        if (!owner || logged.has(key(o,o.at))) continue;
        const event=events.get(o.eid);
        const g={...owner,eid:event?.eid,mid:event?.mid};
        if (!matches(g)) continue;
        rows.push({g,at:o.at,when:o.at,kind:o.handled});
        logged.add(key(o,o.at));
      }
      for (const g of sources) for (const c of g.schedule.changes || []) {
        if (logged.has(key(g,c.at)) || c.kind==='deleted') continue;
        rows.push({g,at:c.at,when:c.changedAt||c.at,kind:c.kind,manual:!c.to});
      }
    }
    return rows.sort((a,b)=>Date.parse(b.when)-Date.parse(a.when));
  }
  function loadRows(now,sources) {
    const after=filter.when && mode==='upcoming' ? new Date(filter.when).toISOString() : from ? fromLocalInput(from+'T00:00') : null;
    const start=after && Date.parse(after)>Date.parse(now) ? new Date(Date.parse(after)-1).toISOString() : now;
    const upcoming=[],due=[];
    let next=Infinity;
    for (const g of sources) {
      // Show one upcoming time for each schedule. A direct alert or
      // calendar jump can still address later, overlapping times.
      const exact=mode==='upcoming' && filter.when;
      const count=exact?1+g.schedule.changes.filter(c=>c.to && Date.parse(c.to)===filter.when).length:1;
      const times=collectReminderTimes(g,now,1,Math.max(Jab.limits.MAX_MISSED_SHOWN,limit+1));
      if (times.upcoming.length) next=Math.min(next,Date.parse(times.upcoming[0].when));
      const later=mode==='upcoming' && start!==now?collectReminderTimes(g,start,count,0).upcoming:times.upcoming;
      if (!from && !filter.when && orderedReminder(g)) {
        const turn=agendaSummary(g,now);
        if (turn && Date.parse(turn.when)>Date.parse(now)) upcoming.push({...turn,g});
      } else for (const r of later) {
        if (!exact || Date.parse(r.when)===filter.when) upcoming.push({...r,g});
      }
      for (const r of times.due) if (!r.blocked || filter.when) due.push({...r,g});
      if (mode==='due' && filter.when && filter.when<=Date.parse(now) && !times.due.some(r=>Date.parse(r.when)===filter.when && (!filter.manageAt || r.at===filter.manageAt))) {
        // A delivered alert can be older than the first page of a busy
        // fixed schedule. Locate its still-open slot by the alert time.
        if (filter.manageAt) {
          const r=phoneOccurrenceRow(g,filter.manageAt,new Date(filter.when).toISOString());
          if (r) due.push({...r,g});
        } else if (g.schedule.anchor==='grid') {
          for (const r of collectReminderTimes(g,new Date(filter.when).toISOString(),0,Jab.limits.MAX_MISSED_SHOWN).due)
            if (Date.parse(r.when)===filter.when) due.push({...r,g});
        }
      }
    }
    upcoming.sort((a,b)=>Date.parse(a.when)-Date.parse(b.when));
    due.sort((a,b)=>Number(!!a.blocked)-Number(!!b.blocked)||Date.parse(b.when)-Date.parse(a.when));
    return {upcoming,due,next};
  }
  function changeMode(to) {
    mode=to;reset();refresh();$('app-main').scrollTop=0;
    root.querySelector('[data-agenda="'+mode+'"]')?.focus({preventScroll:true});
  }
  function refresh() {
    clearTimeout(timer);
    if (views.reminders.hidden || editor) return;
    if (filter.gid && !groupById(filter.gid)) filter={};
    const now=nowISO();
    const sources=reminderSources().filter(matches);
    if (mode==='schedules') {
      const order=new Map(state.groups.map((g,i)=>[g.gid,i]));
      sources.sort((a,b)=>order.get(a.gid)-order.get(b.gid));
    }
    const {upcoming,due,next}=loadRows(now,sources);
    const tabs=el('div','agenda-tabs');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Reminder lists');
    const count=due.length>=Jab.limits.MAX_MISSED_SHOWN ? Jab.limits.MAX_MISSED_SHOWN+'+' : due.length;
    const review=reviewItems(filter,due);
    const agenda=mode==='upcoming'||mode==='due';
    for (const [key,text] of [['agenda','Agenda'],['review','For review'+(review.count?' · '+review.count:'')],['schedules','Schedules'],['history','History']]) {
      const b=button(text,()=>changeMode(key==='agenda'?'upcoming':key));
      b.dataset.agenda=key;
      b.setAttribute('aria-pressed',String(key==='agenda'?agenda:mode===key));
      tabs.append(b);
    }
    const sub=el('div','agenda-sub');
    if (agenda) for (const [k,text] of [['upcoming','Upcoming'],['due','Due'+(count?' · '+count:'')]]) {
      const b=button(text,()=>changeMode(k));
      b.setAttribute('aria-pressed',String(k===mode));
      b.dataset.agenda=k;sub.append(b);
    }
    const filters=el('div','agenda-filters');
    const group=el('select');
    group.setAttribute('aria-label','Filter reminders by group');
    group.add(new Option('All groups',''));
    for (const g of state.groups) group.add(new Option(g.name,g.gid));
    group.value=filter.gid || '';
    group.onchange=()=>{filter={gid:group.value};reset();refresh();};
    filters.append(group);
    if (mode==='upcoming') {
      const date=el('input');
      date.type='date';date.value=from || dateKey(now);date.min=dateKey(now);
      date.setAttribute('aria-label','Show reminders from this date');
      date.onchange=()=>{reset();from=date.value;refresh();};
      filters.append(date);
      if (from) filters.append(button('Today',()=>{from='';refresh();}));
    }
    const list=el('div','agenda-list');
    root.replaceChildren(tabs,...(agenda?[sub]:[]),filters,list);
    if (filter.sourceId || filter.responseId) filters.append(button('Clear selection',()=>changeMode(mode)));
    if (mode==='review') {
      renderReviewItems(list,review,filter,edit);
      if (Number.isFinite(next)) {
        const tick=()=>{
          if (document.hidden || views.reminders.hidden || editor) return;
          if (next>Date.now() || root.querySelector('.agenda-correct[open]') || !$('confirm-overlay').hidden)
            timer=setTimeout(tick,Math.min(60000,Math.max(1000,next-Date.now()+50)));
          else refresh();
        };
        timer=setTimeout(tick,Math.min(60000,Math.max(100,next-Date.now()+50)));
      }
      if (filter.responseId) requestAnimationFrame(()=>{
        const item=[...list.children].find(c=>c.dataset.response===filter.responseId);
        if (item) {item.classList.add('review-highlight'); item.scrollIntoView({block:'center'});}
      });
      return;
    }
    if (filter.mid || filter.eid) {
      const scope=el('div','agenda-scope');
      scope.append(note('Filtered to this '+sourceLabel(filter)),button('Show whole group',()=>{filter={gid:filter.gid};reset();refresh();}));
      filters.after(scope);
    }
    let rows=mode==='upcoming'?upcoming:mode==='due'?due:mode==='schedules'?sources:history(sources);
    if (filter.when && ['due','upcoming'].includes(mode)) {
      const matches=rows.filter(r=>Date.parse(r.when)===filter.when);
      if (matches.length) {
        rows=matches;
        // Distinct moved times can coincide. Keep the addressed occurrence
        // on the visible page and never open its neighbour by accident.
        if (filter.manageAt) rows.sort((a,b)=>Number(b.at===filter.manageAt)-Number(a.at===filter.manageAt));
        list.append(button('Show all '+mode,()=>changeMode(mode)));
      } else {
        list.append(note('That alert is no longer pending. Showing all '+mode+' reminders.'));
        delete filter.manageAt;delete filter.when;
        rows=loadRows(now,sources)[mode];
      }
    }
    if (mode==='schedules') {
      const gid=filter.gid || state.settings.activeGid || state.groups[0].gid;
      if (!filter.eid && !filter.mid) {
        const entry=el('div','agenda-scope');
        entry.append(button(filter.gid?(groupById(gid).schedule?'Edit group schedule':'Add group schedule'):'Choose a group',()=>filter.gid?editGroup(gid):openGroups()),
          button('App defaults',()=>window.reminderPreferences()),button('Group defaults',()=>window.reminderPreferences(gid)));
        if (!filter.gid) entry.lastChild.hidden=true;
        list.append(entry);
      }
    }
    if (!rows.length) {
      const empty=el('div','agenda-empty');
      empty.append(el('h3',null,({upcoming:'No upcoming reminders',due:'Nothing due',schedules:'No schedules yet',history:'No answers yet'})[mode]));
      empty.append(note(({upcoming:due.length?'Check Due for unanswered times.':'Use + Reminder to set a date and time.',
        due:'Upcoming shows the next times.',schedules:'Add a reminder for a group, marker or record.',history:'Your responses appear here by time of action.'})[mode]));
      list.append(empty);
    }
    let day='';
    for (const row of rows.slice(0,limit)) {
      if (mode==='schedules') {
        if (day!==row.gid) { day=row.gid;list.append(el('h3','agenda-date',groupById(day).name)); }
        list.append(seriesCard(row,now)); continue;
      }
      const key=dateKey(row.when);
      if (day!==key) {
        day=key;
        const caption=new Date(row.when).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
        list.append(el('h3','agenda-date',day===dateKey(now)?'Today · '+caption:caption));
      }
      list.append(mode==='history'?historyCard(row):slotCard(row,now));
    }
    if (filter.manageAt) {
      const card=[...list.children].find(c=>c.dataset.at===filter.manageAt);
      delete filter.manageAt;
      if (card) requestAnimationFrame(()=>{
        if (!card.isConnected) return;
        card.querySelector('.manage-reminder')?.click();
        card.querySelector('.reply-amount,.reply-quantity')?.focus({preventScroll:true});
      });
    }
    if (rows.length>limit) list.append(button('Show more',()=>{limit+=pageSize;refresh();},'agenda-more'));
    // Refresh at the next boundary without resetting an open time picker.
    const delay=Math.min(60000,Math.max(100,next-Date.now()+50));
    function tick() {
      if (document.hidden || views.reminders.hidden || editor) return;
      if (root.querySelector('.agenda-controls,.agenda-correct[open]') || root.querySelector('input:focus,select:focus') || !$('confirm-overlay').hidden)
        timer=setTimeout(tick,5000);
      else refresh();
    }
    timer=setTimeout(tick,delay);
  }
  function openGroups() {
    closeGroupDetail();showView('settings');showSetPage('Groups');
  }
  function openReminders(options={}) {
    if (appLocked) return;
    const {gid,mid,eid,when}=options;
    filter={gid,mid,eid};
    reset();
    if (when) filter.when=when;
    if (options.manageAt) filter.manageAt=options.manageAt;
    filter.responseId=options.responseId;filter.sourceId=options.sourceId;
    mode=options.mode || 'upcoming';
    if (!options.mode && gid) {
      const now=nowISO(), sources=reminderSources().filter(matches);
      const rows=loadRows(now,sources);
      if (rows.due.length) mode='due';
      else if (!rows.upcoming.length && sources.length) mode='schedules';
    }
    editor=null;
    add.hidden=alerts.hidden=false;
    alerts.open=!!options.alerts;
    if (views.reminders.hidden) showView('reminders'); else refresh();
    $('app-main').scrollTop=0;
    if (options.edit && gid && options.sourceId) {
      const source=reminderSources([groupById(gid)].filter(Boolean)).find(matches);
      if (source) edit(source);
      else toast('That schedule is no longer available.');
    }
  }
  window.openReminders=openReminders;
  window.editGroupSchedule=gid=>{
    if (appLocked || !groupById(gid)) return;
    openReminders({gid,mode:'schedules'});editGroup(gid);
  };
  window.reminderPreferences=(gid=null)=>{
    if (appLocked) return;
    if (views.reminders.hidden) openReminders({gid,mode:'schedules'});
    mountEditor(preferenceEditor(gid,showList));
  };
  $('reminder-defaults-link').onclick=()=>window.reminderPreferences();
  window.newReminder=(options={})=>{
    if (appLocked) return;
    openReminders(options);
    edit(null,options);
  };
  window.reminderEditing=()=>!!editor;
  window.refreshReminders=(keepInput=false)=>{
    if (keepInput && root.querySelector('.agenda-controls,.agenda-correct[open]')) return;
    refresh();
  };
  window.reminderBack=()=>{
    if (editor) {showList();return true;}
    const expanded=root.querySelector('.manage-reminder[aria-expanded=true]');
    if (expanded) {expanded.click();expanded.focus();return true;}
    return false;
  };
  add.onclick=()=>edit(null);
  $('reminder-settings-link').onclick=()=>openReminders({alerts:true});
  window.addEventListener('jabbity:view',e=>{
    if (e.detail.from==='reminders') {
      clearTimeout(timer);
      if (editor) queueMicrotask(()=>window.dispatchEvent(new Event('jabbity:editor-closed')));
      editor=null;add.hidden=alerts.hidden=false;alerts.open=false;
      filter={};mode='upcoming';reset();
    }
  });
  window.addEventListener('jabbity:cleared',()=>{editor=null;filter={};mode='upcoming';reset();root.replaceChildren();});
  root.addEventListener('keydown',e=>{
    if (e.key==='Escape' && $('confirm-overlay').hidden && window.reminderBack()) e.stopPropagation();
  });
})();
