/* Follow-through work can outlive both the notification and its schedule. */
'use strict';
function reminderProblems(g) {
  const owner=reminderOwner(g);
  if (!owner || !isActivityReminder(g)) return '';
  const sc=g.schedule;
  if (sc.needsTypeReview) return 'Paused after moving medications. Check the new action before resuming.';
  if (owner.type==='tally') {
    const target=sc.targetMid && byId(sc.targetMid);
    if (!target || target.archived || target.gid!==g.gid) return 'Choose a current tally marker';
    if (sc.unit && sc.unit!==tallyUnit(owner)) return 'Check the changed tally unit';
  }
  if (owner.type==='circuit' && circuitPlacing(owner)) return 'Finish laying out this circuit';
  return '';
}
function changedReminderTarget(g,at) {
  const target=activityTarget(g,at), current=activityTarget(g,null);
  return ['mid','lap','pos','step','unit'].some(k=>target[k]!==current[k]) ? current : null;
}
function reviewItems(filter={},dueRows=[]) {
  const events=state.events.filter(e=>e.pendingLocation && (!filter.gid || e.gid===filter.gid) &&
    (!filter.eid || e.eid===filter.eid) && !filter.mid);
  const skips=state.responses.filter(r=>r.review && r.kind==='ignored' && (!filter.gid || r.gid===filter.gid)
    && (!filter.eid || r.eid===filter.eid) && (!filter.mid || r.mid===filter.mid));
  const problems=reminderSources().filter(g=>(!filter.gid || filter.gid===g.gid) &&
    (!filter.eid || filter.eid===g.eid) && (!filter.mid || filter.mid===g.mid || filter.mid===g.schedule.targetMid) && reminderProblems(g));
  const decisions=dueRows.filter(({g,at,blocked})=>{
    if (blocked || !isActivityReminder(g) || problems.includes(g)) return false;
    const owner=reminderOwner(g), target=activityTarget(g,at);
    return changedReminderTarget(g,at) || (owner.type==='tally' ? !target.amount :
      needsQuantityPrompt(owner,target.mid && byId(target.mid)));
  });
  return {events,skips,problems,decisions,count:events.length+skips.length+problems.length+decisions.length};
}

function reminderQuantityLabel(group,marker) {
  if (!group?.quantity || group.type==='tally') return '';
  return needsQuantityPrompt(group,marker) ? 'Enter amount'+(group.quantity.unit?' in '+group.quantity.unit:'') :
    'Default · '+quantityText(quantityOf(group,marker));
}

// The quantity is editable for a single reply. A blank field never implies
// zero or the usual amount, even on sites with their own default.
function reminderQuantityInput(box,group,marker) {
  const quantityRule=reminderQuantityRule(group,marker);
  if (!quantityRule) return ()=>({quantityRule});
  const unit=group.quantity.unit, preset=quantityOf(group,marker);
  const ask=needsQuantityPrompt(group,marker);
  const input=reminderEl('input','reply-quantity');
  input.type='text';
  input.inputMode='decimal';
  input.maxLength=20;
  input.autocomplete='off';
  input.placeholder='Enter amount';
  if (!ask) input.value=String(preset.value);
  const markEditing=()=>{input.dataset.editing='true';};
  input.addEventListener('input',markEditing);
  box.append(reminderField('Amount'+(unit?' in '+unit:'')+' for this record',input));
  const omit=statusButton('Record without amount',false,{className:'reply-omit'});
  const use=preset && ask && reminderButton('Use '+quantityText(preset),()=>{
    input.value=String(preset.value);
    markEditing();
    input.focus();
  },'reply-use-default');
  if (use) box.append(use);
  omit.onchange=()=>{
    markEditing();
    input.disabled=omit.checked;
    if (use) use.disabled=omit.checked;
  };
  box.append(omit);
  return ()=>{
    if (omit.checked) return {quantityRule,quantity:null};
    const value=quantityValue(input.value);
    if (value===null) {
      input.focus();
      toast('Enter 0 to 1,000,000 with up to 4 decimal places, or choose Record without amount.');
      return null;
    }
    return {quantityRule,quantity:{value,unit}};
  };
}

function showReminderQuantity(info,actions,event) {
  const group=groupById(event.gid);
  if (group?.type==='tally' || (!group?.quantity && !event.quantity)) return;
  info.append(reminderEl('p','agenda-note','Amount · '+quantityText(event.quantity)));
  if (group) actions.append(reminderButton(event.quantity?'Edit amount':'Add amount',
    ()=>window.editRecordQuantity(event),'edit-reply-quantity'));
}

function addCompletionUndo(container,r) {
  if (!canUndoCompletion(r)) return;
  const group=groupById(r.gid);
  const effect={
    countdown:'Step '+r.step+' will be outstanding again. Any pending placement for this step will close.',
    series:'The pending marker request will close.',
    tally:'The total will decrease by '+r.amount+' '+r.unit+'.',
    circuit:'Site '+r.pos+' on lap '+r.lap+' will be next again. This use will be removed.'
  }[group.type];
  container.append(reminderButton('Undo completion',async()=>{
    const message='Undo the last completion for '+group.name+'? This removes its record. '+effect+
      ' The reminder returns at '+reminderDate(r.when)+'. Future alerts will be recalculated.';
    if (!await confirmBox(message,'Undo completion')) return;
    if (!canUndoCompletion(r) || histSnap!==snapNow()) return toast('This record changed. Check History first.');
    if (applyHistory(histPast,histFuture)) {
      latestCompletionUndo=null;
      openReminders({gid:r.gid,sourceId:r.rid||'primary',mode:Date.parse(r.when)>Date.now()?'upcoming':'due',when:Date.parse(r.when)});
      toast('Completion undone');
    }
  },'undo-completion'));
}
function reviewSkipButtons(r,showDismiss) {
  const bar=reminderEl('div','agenda-actions');
  const owner=groupById(r.gid), m=r.mid && byId(r.mid);
  if (m && m.gid===r.gid) {
    bar.append(reminderButton('Open marker',()=>{
      if (window.visitReminderSource({gid:r.gid,mid:r.mid})) window.revealModalSkip?.(r.id);
    },'visit-source'));
  }
  if (r.kind==='ignored' && owner?.type==='circuit' && r.lap && r.pos && m && m.gid===r.gid) {
    const details=reminderEl('details','agenda-correct');
    const time=document.createElement('input');
    time.type='datetime-local';time.required=true;time.value=toLocalInput(r.changedAt).slice(0,16);
    details.append(reminderEl('summary','','Correct to completed'),reminderField('Actual time',time));
    const readQuantity=reminderQuantityInput(details,owner,m);
    details.append(reminderButton('Record completion',async()=>{
      const iso=reminderInputTime(time.value);
      if (!iso || Date.parse(iso)>Date.now()) {toast('Choose a valid time up to now.');return;}
      const options=readQuantity();
      if (!options) return;
      const amount=options.quantityRule?' · Amount · '+quantityText(options.quantity):'';
      if (await confirmBox('Record site '+r.pos+' on lap '+r.lap+' at '+reminderDate(iso)+amount+'? The live turn will stay in place.','Record completion'))
        window.correctSkippedTurn(r,iso,options);
    }));
    bar.append(details);
  }
  if (showDismiss) bar.append(reminderButton('Dismiss from review',()=>{
    if (!state.responses.includes(r) || !r.review) return;
    if (commitReminder(r,'review',false,'Dismissed · Skip kept in History')) window.refreshReminders();
  },'review-dismiss'));
  return bar;
}
function renderReviewItems(list,data,filter,edit) {
  const section=(text,total)=>{
    if (!total) return;
    list.append(reminderEl('h3','agenda-date',text+' · '+total));
  };
  if (!data.count) {
    const empty=reminderEl('div','agenda-empty');
    empty.append(reminderEl('h3','','Nothing waiting for review'),
      reminderEl('p','agenda-note','Locations, skipped reminders and settings that need attention appear here.'));
    list.append(empty);
    return;
  }
  if(!list.classList.contains('placement-queue'))section('Location needed',data.events.length);
  for (const e of data.events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))) {
    const g=groupById(e.gid), card=reminderEl('article','agenda-item review-item');
    const at=state.responses.find(r=>r.eid===e.eid && r.kind==='actioned');
    if (at) card.dataset.response=at.id;
    card.append(reminderEl('h3','',(g?.name || 'Record')+(e.courseStep?' · Step '+e.courseStep:'')),
      reminderEl('p','agenda-rhythm','Completed '+reminderDate(e.at)));
    if (at) card.append(reminderEl('p','agenda-note','Originally due '+reminderDate(at.at)));
    showReminderQuantity(card,card,e);
    card.append(reminderButton('Place marker',()=>window.placePendingRecord(e.eid),'primary place-pending'));
    addCompletionUndo(card,at);
    list.append(card);
  }
  section('Skipped',data.skips.length);
  if (data.skips.length>1) list.append(reminderButton('Dismiss listed skips',async()=>{
    if (!await confirmBox('Dismiss '+data.skips.length+' skipped items from For review? Their history stays in place.','Dismiss skips')) return;
    const ids=new Set(data.skips.map(r=>r.id));
    if (commitReminder(state,'responses',state.responses.map(r=>ids.has(r.id)?{...r,review:false}:r),'Skipped items kept in History')) window.refreshReminders();
  }));
  for (const r of data.skips.sort((a,b)=>Date.parse(b.changedAt)-Date.parse(a.changedAt))) {
    const card=reminderEl('article','agenda-item review-item');
    card.dataset.response=r.id;
    card.append(reminderEl('h3','',r.title || groupById(r.gid)?.name || 'Reminder'),
      reminderEl('p','agenda-rhythm',responseDetail(r) || 'Skipped'),
      reminderEl('p','agenda-note','Due '+reminderDate(r.at)+' · Skipped '+reminderDate(r.changedAt)),
      reviewSkipButtons(r,true));
    list.append(card);
  }
  section('Needs a decision',data.problems.length+data.decisions.length);
  for (const {g,when,at} of data.decisions) {
    const card=reminderEl('article','agenda-item review-item');
    const action=changedReminderTarget(g,at)?'Review changed target':'Enter amount';
    card.append(reminderEl('h3','',g.name),reminderEl('p','agenda-note',responseDetail({...activityTarget(g,at),gid:g.gid})),
      reminderEl('p','agenda-note','Due '+reminderDate(when)),
      reminderButton(action,()=>openReminders({mode:'due',gid:g.gid,sourceId:g.rid||'primary',when:Date.parse(when),manageAt:at}),'primary review-decision'));
    list.append(card);
  }
  for (const g of data.problems) {
    const card=reminderEl('article','agenda-item review-item');
    card.append(reminderEl('h3','',g.name),reminderEl('p','agenda-note',reminderProblems(g)),
      reminderButton('Check schedule',()=>edit(g)),reminderButton('Open medication',()=>window.visitReminderSource({gid:g.gid})));
    list.append(card);
  }
}
function responseDetail(r) {
  const m=r.mid && byId(r.mid);
  return [r.step?'Step '+r.step:'',r.lap?'Lap '+r.lap:'',r.pos?'Site '+r.pos:'',
    m && m.gid===r.gid?markerName(m):'',r.amount && r.unit && r.kind==='actioned'?r.amount+' '+r.unit:''].filter(Boolean).join(' · ');
}
