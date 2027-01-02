// A plan is a draft. No record, answered occurrence or cursor changes until
// the same user action can commit the whole edit through beginMapActivity.
'use strict';
const recordTiming=(()=>{
  let active;
  const el=reminderEl, button=reminderButton;
  const title=s=>s.rid?s.name+' · '+reminderOwner(s).name:s.name;
  const rolling=s=>s.schedule.anchor==='rolling';
  const rule=(g,row,now)=>Date.parse(row.when)>Date.parse(now)?g.earlyRule:g.lateRule;
  function candidates(g,marker,now) {
    const rows=[];
    for (const source of reminderSources([g])) {
      if (!isActivityReminder(source) || scheduleStopped(source) || reminderProblems(source)) continue;
      const target=activityTarget(source);
      if (target.mid && target.mid!==marker?.id) continue;
      const {due,upcoming}=reminderInstances(source,now,2);
      for (const row of [due.at(-1),upcoming[0]]) {
        if (!row || row.blocked || changedReminderTarget(source,row.at)) continue;
        if (g.earlyMinutes!=null && Date.parse(row.when)-Date.parse(now)>g.earlyMinutes*60000) continue;
        rows.push({source,row});
      }
    }
    return rows.sort((a,b)=>Math.abs(Date.parse(a.row.when)-Date.parse(now))-Math.abs(Date.parse(b.row.when)-Date.parse(now)));
  }

  function shiftIssue(source,row,now,complete) {
    const sc=source.schedule;
    if (singleReminder(sc)) return 'One-time reminder. There is no following interval.';
    if (sc.repeats.length!==1) return 'Multiple intervals share this schedule. Edit their timing separately.';
    if (sc.changes.some(c=>c.at!==row.at && (Date.parse(c.at)>Date.parse(row.at) ||
        (c.to && Date.parse(c.to)>Date.parse(now))))) return 'A later exception or answer is already saved. Keep these times or review the schedule first.';
    if (rolling(source)) {
      if (!complete) return 'A rolling interval restarts only when this reminder is completed.';
      const first=slotAt({...sc,startAt:now},sc.repeats[0],1);
      if (!first || Date.parse(first)<=Date.parse(row.at) || sc.endsOn && Date.parse(first)>Date.parse(sc.endsOn))
        return 'Restarting would overlap this reminder or exceed the end date.';
      if (Date.parse(lastActionAt(source))>Date.parse(now)) return 'A later activity is already recorded.';
      return '';
    }
    const rep=sc.repeats[0], index=slotsBy(sc,rep,row.at)-1;
    if (index+1>=slotLimit(sc) || sc.endsOn && Date.parse(slotAt(sc,rep,index+1))>Date.parse(sc.endsOn))
      return 'This is the last scheduled time.';
    if (Date.parse(slotAt(sc,rep,index+1))<=Date.parse(now))
      return 'Another interval is already due. Review the outstanding times before restarting.';
    if (index<=(sc.shifts?.at(-1)?.after??-1) || sc.shifts?.length>=Jab.limits.MAX_OCCURRENCES ||
        [...scheduleHandled(source)].some(at=>Date.parse(at)>Date.parse(row.at)))
      return 'A later adjustment or completion is already recorded.';
    const first=slotAt({...sc,shifts:null,startAt:now},rep,1);
    if (!first || Date.parse(first)<=Date.parse(row.at) || (!complete && Date.parse(first)<=Date.parse(row.when)))
      return 'The new interval would overlap this reminder. Keep the current times.';
    if (sc.endsOn && Date.parse(first)>Date.parse(sc.endsOn)) return 'The new time would fall beyond the schedule end.';
    return '';
  }

  function draft(source,row,now,complete,shift) {
    const g=reminderOwner(source), sc=source.schedule;
    if (liveReminder(source)?.schedule!==sc || scheduleStopped(source) || reminderProblems(source) ||
        changedReminderTarget(source,row.at) || orderedReminder(source) && !sameReminderTurn(source,row.at,activeReminderStep(source,now)))
      return null;
    if (shift && shiftIssue(source,row,now,complete)) return null;
    const changed={...source,schedule:{...sc}};
    if ((scheduleChanges(sc).get(row.at)?.to||row.at)!==row.when ||
        !changeReminderInstance(changed,row.at,'actioned')) return null;
    const next=complete?changed.schedule:{...sc};
    if (shift && !rolling(source)) {
      rememberCalendarZone(next);
      next.shifts=[...(sc.shifts||[]),{after:slotsBy(sc,sc.repeats[0],row.at)-1,origin:now}];
    }
    const clock=rolling(source)?{...next,startAt:shift?now:reminderClock(source).startAt}:next;
    const end=complete && ((g.type==='countdown' && g.start && courseProgress(g)+1>=g.start) ||
      (isCircuit(g) && g.loop==='counting' && g.loopLeft===1 && nextInSet(g)?.id===setMembers(g).at(-1)?.id));
    const preview=end?[]:collectReminderTimes(source,now,3,0,null,false,clock).upcoming;
    return {source,row,now,complete,shift,next,preview,end,sc,target:activityTarget(source,row.at)};
  }

  function apply(plan,ev) {
    const {source,row,complete,shift,next,target,sc}=plan;
    ev.timing=complete?(shift?'both':'complete'):(shift?'shift':'extra');
    ev.timingFor=row.when;
    if (!shift && rolling(source)) ev.holdClock=true;
    // An extra activity against another source must not reset the main clock.
    if (source.rid && reminderOwner(source).schedule?.anchor==='rolling') ev.holdClock=true;
    if (complete) {
      const previous=sc.changes.find(c=>c.at===row.at);
      if (previous?.to) preserveReminderChanges(source,[previous]);
      const r=reminderResponse(source,row.at,row.when,'actioned',null,{...target,eid:ev.eid,mid:ev.pendingLocation?null:ev.mid,
        amount:reminderOwner(source).type==='tally'?ev.amount:target.amount});
      if (!r) throw Error('Invalid response');
      state.responses.push(r);
    }
    liveReminder(source).schedule=next;
  }

  function show(items,now,done,manual) {
    if (active || appLocked || !items.length) return false;
    const {source,row}=items[0], owner=reminderOwner(source);
    const snap=histSnap, originalSide=side, gid=state.settings.activeGid;
    const schedules=items.map(x=>x.source.schedule);
    const pref=rule(owner,row,now);
    const tally=manual && owner.type==='tally' && activityTarget(source,row.at);
    const amountMismatch=tally && tally.amount!==tallyAmountOf(byId(tally.mid));
    if (manual && !amountMismatch && items.length===1 && pref && pref!=='ask') {
      const plan=draft(source,row,now,pref!=='extra',pref==='both');
      if (plan) return done(plan);
    }
    const dlg=el('dialog','timing-dialog');
    active=dlg;
    dlg.id='timing-dialog';
    dlg.setAttribute('aria-labelledby','timing-title');
    const heading=el('h2','', 'Record activity');
    heading.id='timing-title';
    const main=el('div','timing-main'), footer=el('div','timing-footer');
    const select=reminderChoices('timing-source',items.map(({source,row},i)=>[String(i),title(source)+' · '+reminderDisplayTime(row.when,now)]),'0');
    const summary=el('div','timing-stamp'), detail=el('div','timing-description');
    const result=el('div','timing-preview');
    result.setAttribute('aria-live','polite');
    const error=el('p','timing-error');
    error.setAttribute('role','alert');
    let complete=!amountMismatch, shift=false, confirm=false;
    function pair(name,values,choose) {
      const section=el('section','timing-choice');
      section.append(el('strong','',name));
      const buttons=values.map((label,i)=>button(label,()=>{choose(i===0);update();},'timing-option'));
      section.append(...buttons);
      main.append(section);
      return buttons;
    }
    main.append(heading,items.length>1?reminderField('Which reminder?',select):el('strong','timing-group',title(source)),summary);
    const answer=pair('Complete this reminder?',['Complete now','Leave open'],yes=>complete=yes);
    const adjust=pair('Following reminders',['From this record','Keep times'],yes=>shift=yes);
    const reason=el('span','timing-muted');
    main.append(reason,detail,result,error);
    function close() {
      if (active!==dlg) return;
      active=null;dlg.close();dlg.remove();
      queueMicrotask(()=>window.dispatchEvent(new Event('jabbity:editor-closed')));
    }
    const saveButton=button('Save record',()=>{
      const i=Number(select.value), item=items[i];
      const plan=draft(item.source,item.row,now,complete,shift);
      if (!plan || histSnap!==snap || appLocked || side!==originalSide || gid!==state.settings.activeGid ||
          item.source.schedule!==schedules[i] || groupById(owner.gid)!==owner) {
        error.textContent='The data changed. Cancel and review the latest reminder.';
        saveButton.disabled=true;return;
      }
      if (shift && !confirm) {
        confirm=true;
        saveButton.textContent='Confirm timing';
        error.textContent=complete?'Future reminders will follow the new time.':'This reminder stays open and following times will change.';
        main.scrollTop=main.scrollHeight;return;
      }
      close();done(plan);
    },'primary timing-save');
    function update() {
      const {source,row}=items[Number(select.value)];
      const issue=shiftIssue(source,row,now,complete);
      confirm=false;error.textContent='';saveButton.textContent='Save record';
      if (issue) shift=false;
      adjust[0].disabled=!!issue;
      reason.textContent=issue;
      for (const [buttons,yes] of [[answer,complete],[adjust,shift]]) buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!i===yes)));
      const delta=Date.parse(row.when)-Date.parse(now);
      heading.textContent=delta>0?'Record early':delta<0?'Record late':'Record now';
      summary.replaceChildren(el('span','','Record · '+reminderDisplayTime(now,now)),
        el('strong','','Due · '+reminderDisplayTime(row.when,now)),
        el('span','',reminderRelative(row.when,now)));
      const plan=draft(source,row,now,complete,shift);
      saveButton.disabled=!plan;
      if (!plan) error.textContent='This reminder is unavailable. Check the schedule before recording.';
      const kind=owner.type;
      detail.textContent=complete?'One record will complete this reminder.':'One extra record. The reminder stays '+(delta>0?'scheduled.':'due.');
      if (kind==='tally' && manual && plan?.target.mid) {
        const marker=byId(plan.target.mid);
        if (marker) detail.textContent+=' Logs '+tallyAmountOf(marker)+' '+tallyUnit(owner)+'.';
      }
      if (kind==='circuit') detail.textContent+=complete?' The circuit advances once.':' The next site stays the same.';
      if (kind==='countdown') detail.textContent+=complete?' Uses one step.':' No step is used.';
      if (!manual && ['series','countdown'].includes(kind)) detail.textContent+=' Place the marker later in For review.';
      result.replaceChildren(el('strong','','Upcoming times'));
      if (!plan?.preview.length) result.append(el('span','',plan?.end?'Medication complete':'No future times'));
      for (const p of plan?.preview||[]) {
        const line=el('div','timing-row');
        line.append(el('span','',reminderDisplayTime(p.when,now)),el('span','','in '+reminderElapsedText(Date.parse(p.when)-Date.parse(now))));
        result.append(line);
      }
    }
    select.onchange=()=>{
      const item=items[Number(select.value)], target=activityTarget(item.source,item.row.at);
      complete=!manual || owner.type!=='tally' || target.amount===tallyAmountOf(byId(target.mid));
      shift=false;update();
    };
    footer.append(button('Cancel',close,'timing-cancel'),saveButton);
    dlg.append(main,footer);dlg.oncancel=e=>{e.preventDefault();close();};
    dlg.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};
    dlg.cancelTiming=close;
    document.body.append(dlg);update();dlg.showModal();
    return false;
  }

  function map(g,marker,done) {
    const now=new Date().toISOString();
    if (!g) return done({});
    const items=candidates(g,marker,now);
    if (!items.length) {
      // An explicit window must never silently consume a future snoozed
      // turn, advance a course, or restart a rolling period outside it.
      if (g.earlyMinutes!=null && candidates({...g,earlyMinutes:undefined},marker,now).length)
        return done({noMatch:true,extraRecord:true,holdClock:true});
      return done({});
    }
    return show(items,now,plan=>done({timingPlan:plan,at:plan.now,noMatch:true}),true);
  }
  function agenda(source,row,options,refresh) {
    const g=reminderOwner(source);
    return show([{source,row}],new Date().toISOString(),plan=>{
      const commit=beginMapActivity(g);
      const target=applyActivity(source,'actioned',{...options,activityAt:plan.now,at:row.at,extraRecord:!plan.complete});
      if (!target) return;
      const ev=state.events.find(v=>v.eid===target.eid);
      apply(plan,ev);
      if (!commit()) return;
      renderAll();refresh();
      toastU(ev.pendingLocation?'Recorded · Place marker in For review':'Record saved');
    },false);
  }
  function settings(g) {
    const wrap=el('details','timing-settings');
    wrap.append(el('summary','','Early and late records'));
    const choices=[['ask','Ask each time'],['complete','Complete · keep times'],['both','Complete · restart interval'],['extra','Extra record · leave open']];
    for (const [k,label] of [['earlyRule','Early body tap'],['lateRule','Late body tap']]) {
      const select=reminderChoices('timing-'+k,choices,g[k]||'ask');
      select.onchange=()=>{if(!commitReminder(g,k,select.value,'Timing preference saved')) select.value=g[k]||'ask';};
      wrap.append(reminderField(label,select));
    }
    const n=el('input');n.type='number';n.inputMode='numeric';n.min='0';n.max='525600';n.step='1';
    n.value=g.earlyMinutes??'';n.placeholder='Any time';
    const saveWindow=button('Save window',()=>{
      if (!n.reportValidity()) return;
      commitReminder(g,'earlyMinutes',n.value===''?undefined:Number(n.value),'Early window saved');
    },'small');
    wrap.append(reminderField('Early window in minutes',n),el('span','timing-muted','Blank allows any time. Zero turns off early matching. Multiple matches always ask.'),saveWindow);
    return wrap;
  }
  function cancel() {if (!active) return false;active.cancelTiming();return true;}
  window.addEventListener('jabbity:cleared',cancel);
  function label(v) {
    if (!v?.timingFor || !v.timing) return '';
    const choice={extra:'Extra record',complete:'Completed · times kept',shift:'Extra record · interval restarted',both:'Completed · interval restarted'};
    return choice[v.timing]+' · Due '+reminderDisplayTime(v.timingFor);
  }
  return {draft,shiftIssue,map,agenda,settings,apply,cancel,label,open:()=>!!active};
})();
