/* Shared schedule and one-off editor. Build a draft and save only on submission. */
'use strict';
function reminderDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    day:'numeric', month:'short', year:'numeric', hour:'numeric', minute:'2-digit'
  });
}

async function confirmOnTime(row,choice,quantity) {
  const g=row.g, sc=g.schedule, owner=reminderOwner(g);
  const shared=Vault.db?.grants.some(x=>!x.revoked&&x.respond&&x.person===Vault.who?.id);
  const what=[owner.name,g.rid&&g.name,quantity&&quantityText(quantity)].filter(Boolean).join(' · ');
  const person=Vault.who?.name;
  const text=what+(person?' ('+person+')':'')+' — '+choice.action.toLowerCase()+' at '+reminderDate(choice.at)+'? '+
    'Only this reminder will be completed. The schedule stays the same.'+
    (shared?' Check whether someone else has already recorded this dose.':'');
  if (await confirmBox(text,'Confirm '+choice.action.toLowerCase()+' on time')!=='yes' || appLocked) return false;
  if (liveReminder(g)?.schedule!==sc || !phoneOccurrenceRow(g,row.at,row.when) ||
      missedMedication(row)?.at!==choice.at) {
    toast('Reminder changed. Check again.');
    return false;
  }
  return true;
}

function reminderRecordName(v) {
  const marker = byId(v.mid);
  const group=groupById(v.gid);
  return [reminderDate(v.at), marker ? markerName(marker) : v.deadCopy?.name,
    group?.type==='tally' && v.amount != null ? 'Amount '+v.amount :
      (v.quantity || group?.quantity ? 'Amount · '+quantityText(v.quantity) : '')].filter(Boolean).join(' · ');
}

function reminderInterval(sc) {
  if (singleReminder(sc)) return 'Once';
  const reps = sc.repeats.map(r => r.every === 1 ? r.unit.slice(0,-1) : r.every+' '+r.unit);
  return ['Every '+reps.join(' and '), sc.endsAfter && sc.anchor === 'grid' ? sc.endsAfter+' times' : '',
    sc.endsOn ? 'until '+new Date(sc.endsOn).toLocaleDateString() : ''].filter(Boolean).join(' · ');
}

// Date inputs are local wall times. Reject daylight-saving gaps rather than
// silently scheduling an hour later. Keep unedited seconds on imported times.
function reminderInputTime(value) {
  const iso = fromLocalInput(value);
  return iso && toLocalInput(iso).slice(0,16) === value ? iso : null;
}

function reminderEditor(source, filter, close) {
  const primary=!!source && !source.rid;
  const old=source?.schedule;
  const initial=source || filter;
  const form=reminderEl('form','agenda-editor');
  form.innerHTML=`
    <div class="agenda-head"><h3 tabindex="-1"></h3><button type="button" class="btn" id="reminder-cancel">Cancel</button></div>
    <section class="agenda-section">
      <h4>Medication and action</h4>
      <label>Medication<select id="reminder-group"></select></label>
      <label>Link to<select id="reminder-target"><option value="group">Whole medication</option>
        <option value="marker">Marker</option><option value="record">Record</option></select></label>
      <label id="reminder-link-label"><span></span><select id="reminder-link"></select></label>
      <label>Reminder name<input id="reminder-title" type="text" placeholder="Follow up" autocomplete="off"></label>
      <label>On completion<select id="reminder-purpose">
        <option value="activity">Record the next activity</option><option value="review">Review only</option>
      </select></label>
      <p class="agenda-note" id="reminder-effect"></p>
      <div id="reminder-tally" class="agenda-fields">
        <label>Count at<select id="reminder-marker"></select></label>
        <label>Amount<select id="reminder-amount-mode"><option value="marker">Use marker amount</option><option value="fixed">Fixed amount</option><option value="ask">Ask each time</option></select></label>
        <label><span id="reminder-unit-name"></span><input id="reminder-amount" type="number" min="1" required inputmode="numeric"></label>
      </div>
      <button type="button" id="reminder-place" class="btn">Set up a tally marker</button>
    </section>
    <section class="agenda-section">
      <h4>Timing and end</h4>
      <label>Count from<select id="reminder-anchor" class="sch-anchor"><option value="grid">Fixed start</option><option value="rolling">Last completion</option></select></label>
      <label><span id="reminder-time-label">First reminder</span><input class="sch-start" type="datetime-local" id="reminder-time" required></label>
      <label>Repeat<select class="sch-unit" id="reminder-unit"><option value="">Once</option></select></label>
      <div class="agenda-fields" id="reminder-repeat">
        <label><span id="reminder-every-label">Every</span><input id="reminder-every" class="sch-every" type="number" inputmode="numeric" min="1" required></label>
        <label>Ends<select id="reminder-ends" class="sch-ends"><option value="">Never</option><option value="count">After a count</option><option value="date">On a date</option></select></label>
        <label>Total reminders<input id="reminder-count" class="sch-ends-after" type="number" inputmode="numeric" min="2" required></label>
        <label>Last day<input id="reminder-until" class="sch-ends-on" type="date" required></label>
      </div>
      <details id="reminder-advanced"><summary>Timing options</summary>
        <div id="reminder-intervals" class="agenda-fields">
          <p class="agenda-note">Extra intervals share the same start. A count applies to each interval. Times that coincide give one reminder.</p>
          <div id="reminder-extra" class="agenda-fields"></div>
          <button id="reminder-add-interval" class="btn" type="button">+ Add interval</button>
        </div>
        <label>When clocks change<select id="reminder-clock" class="sch-clock"><option value="local">Same local time</option><option value="elapsed">Every 24 hours per day</option></select></label>
        <label>Grace period (% of interval)<input id="reminder-grace" class="sch-allowance" type="number" min="0" max="100" required></label>
      </details>
    </section>
    <div id="reminder-snooze"></div>
    <section class="agenda-section">
      <h4>Next times</h4>
      <ol id="reminder-preview"></ol>
      <p class="agenda-note" id="reminder-impact"></p>
    </section>
    <p role="alert" class="alert-error"></p>
    <div class="agenda-footer"><button class="btn primary" id="reminder-save" type="submit"></button></div>`;
  const find=id=>form.querySelector('#reminder-'+id);
  const group=find('group'), target=find('target'), link=find('link'), title=find('title'), purpose=find('purpose');
  const time=find('time'), unit=find('unit'), every=find('every'), ends=find('ends'),
    until=find('until'), count=find('count'), impact=find('impact'), anchor=find('anchor'),
    grace=find('grace'), clock=find('clock'), marker=find('marker'), amount=find('amount'), amountMode=find('amount-mode');
  const single=old && singleReminder(old);
  const owner=()=>groupById(group.value);
  form.querySelector('h3').textContent=old ? single?'Edit reminder':'This and future reminders' : primary?'New medication schedule':'New reminder';
  find('save').textContent=old ? 'Save changes' : primary?'Save schedule':'Save reminder';
  find('cancel').onclick=()=>close();
  for (const g of state.groups) group.add(new Option(g.name,g.gid));
  group.value=groupById(initial.gid)?.gid || groupById(state.settings.activeGid)?.gid || state.groups[0].gid;
  const markers=()=>state.entries.filter(m=>m.gid===group.value);
  const records=()=>eventsOfGroup(group.value).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  function linkOptions() {
    const record=target.value==='record';
    link.replaceChildren();
    find('link-label').hidden=target.value==='group';
    if (!find('link-label').hidden) {
      find('link-label').querySelector('span').textContent=record?'Record':'Marker';
      for (const row of (record?records():markers())) {
        link.add(record ? new Option(reminderRecordName(row),row.eid) : new Option(markerName(row),row.id));
      }
    }
    purpose.value=primary?'activity':old?old.purpose:target.value==='group'?'activity':'review';
    purpose.options[1].textContent=record?'Review this record':'Review only';
  }
  let snooze;
  const hide=statusButton('Hide missed times on the map',old?.neverAsk,{className:'sch-never-ask'});
  const skip=reminderEl('p','agenda-note');
  function targetOptions(s={}) {
    target.options[1].disabled=!markers().length;
    target.options[2].disabled=!eventsOfGroup(group.value).length;
    target.value=s.eid?'record':s.mid?'marker':'group';
    linkOptions();
    if (s.eid || s.mid) link.value=s.eid || s.mid;
    if (target.value!=='group' && !link.value) { target.value='group';linkOptions(); }
    const g=owner();
    marker.replaceChildren();
    for (const m of markers().filter(m=>!m.archived)) marker.add(new Option(markerName(m)+' · '+tallyAmountOf(m)+' '+tallyUnit(g),m.id));
    if (old?.targetMid || s.mid) marker.value=old?.targetMid || s.mid;
    if (!marker.value || !old?.targetMid && !s.mid && marker.options.length>1) {
      marker.insertBefore(new Option('Choose a marker',''),marker.firstChild);marker.value='';
    }
    snooze=snoozeFields(old?.snooze,g.snooze || state.settings.snooze);
    find('snooze').replaceChildren(snooze.box);
    skip.textContent=(g.reviewSkips ?? state.settings.reviewSkips[g.type])?'Skips appear in For review and History.':'Skips stay in History only.';
    snooze.box.append(skip);
    find('unit-name').textContent='Amount in '+tallyUnit(g);
  }
  targetOptions(initial);
  group.onchange=()=>{targetOptions();update();};
  target.onchange=()=>{linkOptions();if (target.value==='marker') marker.value=link.value; update();};
  link.onchange=()=>{if (target.value==='marker') marker.value=link.value;};
  if (source) group.disabled=target.disabled=link.disabled=true;
  target.parentElement.hidden=title.parentElement.hidden=purpose.parentElement.hidden=primary;
  title.maxLength=Jab.limits.FOLLOW_UP_TITLE_MAX;
  title.value=source?.title || '';
  amount.max=String(Jab.limits.TALLY_MAX);
  amountMode.value=old?.amountMode || 'marker';
  amount.value=old?.amount || 1;
  find('place').onclick=async()=>{
    if (await confirmBox('Leave this draft and open the medication to place a tally marker?','Open medication')) window.visitReminderSource({gid:group.value});
  };
  const proposed=new Date(Math.floor(Date.now()/60000)*60000+3600000).toISOString();
  time.value=toLocalInput(old?.startAt || proposed).slice(0,16);
  const initialTime=time.value;
  for (const u of Jab.vocab.UNITS) unit.add(new Option('Repeat by '+u.slice(0,-1),u));
  unit.value=single?'':old?old.repeats[0].unit:primary?'days':'';
  every.max=String(Jab.limits.REPEAT_MAX);every.value=old?.repeats[0]?.every || 1;
  ends.value=old?.endsOn?'date':old?.endsAfter && !single?'count':'';
  count.max=String(Jab.limits.MAX_OCCURRENCES);count.value=single?2:(old?.endsAfter || 5);
  until.value=old?.endsOn ? toLocalInput(old.endsOn).slice(0,10) : '';
  anchor.value=old?.anchor || 'grid';
  anchor.parentElement.hidden=!primary;
  grace.value=old?.allowance ?? 25;
  clock.value=old?.dayClock || 'local';
  find('advanced').append(hide);
  const extra=find('extra');
  const more=find('add-interval');
  const extraRows=()=>[...extra.children].map(box=>({
    every:box.querySelector('input').valueAsNumber,unit:box.querySelector('select').value
  }));
  function addInterval(rep) {
    const box=reminderEl('div','extra-interval');
    const number=every.cloneNode();
    number.removeAttribute('id'); number.className='';
    number.value=rep.every;
    const units=reminderChoices('',Jab.vocab.UNITS.map(k=>[k,k]),rep.unit);
    units.removeAttribute('id');
    box.append(reminderField('Every',number),reminderField('Unit',units),reminderButton('Remove interval',()=>{
      box.remove();update();more.focus();
    }));
    extra.append(box);
    return number;
  }
  for (const rep of old?.repeats.slice(1)||[]) addInterval(rep);
  more.onclick=()=>{
    if (extra.childElementCount>=Jab.limits.MAX_REPEATS-1) return;
    const input=addInterval({every:2,unit:unit.value});
    update();input.focus();
  };
  const rhythm=()=>JSON.stringify([unit.value && extraRows(),time.value,anchor.value,clock.value,unit.value,unit.value && every.value,unit.value && ends.value,
    unit.value && ends.value==='count' && count.value,unit.value && ends.value==='date' && until.value]);
  const original=rhythm();
  const changed=()=>rhythm()!==original;
  function draft() {
    const start=time.value===initialTime && old ? old.startAt : reminderInputTime(time.value);
    const end=!until.disabled && until.value?fromLocalInput(until.value+'T23:59:59.999'):null;
    if (!start || !until.disabled && !end || !count.disabled && !count.validity.valid || !every.disabled && !every.validity.valid) return null;
    if (unit.value && extra.querySelector('input:invalid')) return null;
    const tally=!marker.disabled;
    const replacement=old && changed() && !primary;
    const sc={...old,purpose:purpose.value,snooze:snooze.value(),neverAsk:hide.checked,
      targetMid:tally?marker.value || null:null,amountMode:tally?amountMode.value:'marker',
      amount:tally && amountMode.value==='fixed'?amount.valueAsNumber:null,unit:tally?tallyUnit(owner()):null,allowance:grace.valueAsNumber};
    if (!old || changed()) Object.assign(sc,{
      dayClock:clock.value,anchor:primary?anchor.value:'grid',startAt:start,
      repeats:[{every:unit.value ? Number(every.value) : 1,unit:unit.value || 'days'},...(unit.value?extraRows():[])],
      endsAfter:!unit.value ? 1 : count.disabled ? null : Number(count.value),endsOn:end
    });
    if (changed()) delete sc.shifts;
    if (replacement) {sc.changes=[];sc.pauses=[];delete sc.timeZone;}
    delete sc.needsTypeReview;
    return Jab.clean('schedule',sc);
  }
  function update() {
    const g=owner(), activity=purpose.value==='activity', once=!unit.value;
    const tally=activity && g.type==='tally';
    find('tally').hidden=marker.disabled=amountMode.disabled=!tally;
    find('place').hidden=!tally || markers().some(m=>!m.archived);
    marker.required=tally;
    amount.parentElement.hidden=amount.disabled=!tally || amountMode.value!=='fixed';
    find('effect').textContent=!activity?'Complete closes this reminder without logging another activity.':({
      series:'Complete creates one record. Place its marker now or later in For review.',
      circuit:'Complete records the next site. Skip advances without recording a use.',
      countdown:'Complete uses one remaining step, even if you place its marker later. Skip keeps the count.',
      tally:'Completion logs one amount at the chosen marker. Skip leaves totals unchanged.'
    })[g.type];
    if (activity && !tally && g.quantity) {
      const rule=reminderQuantityLabel(g,g.type==='circuit'?nextInSet(g):null);
      find('effect').textContent+=' '+rule+'. You can change the amount for one reply.';
    }
    if (old?.needsTypeReview) find('effect').textContent+=' The medication type changed. Save this choice before resuming the reminder.';
    if (once) anchor.value='grid';
    anchor.disabled=once;
    const rolling=primary && anchor.value==='rolling';
    find('time-label').textContent=rolling?'Start counting from if no previous record':once?'Reminder time':'First reminder';
    find('repeat').hidden=every.disabled=ends.disabled=once;
    find('intervals').hidden=once;
    for (const el of extra.querySelectorAll('select,input')) el.disabled=once;
    more.disabled=extra.childElementCount>=Jab.limits.MAX_REPEATS-1;
    find('every-label').textContent='Interval in '+unit.value;
    ends.options[1].disabled=rolling;
    if (rolling && ends.value==='count') ends.value='';
    count.parentElement.hidden=count.disabled=once || ends.value!=='count';
    until.parentElement.hidden=until.disabled=once || ends.value!=='date';
    const sc=draft();
    const preview=find('preview');
    preview.replaceChildren();
    if (sc) {
      const view={...(primary?g:source || {type:'reminder',gid:g.gid,rid:'draft'}),schedule:{...sc,pausedAt:null}};
      for (const iso of upcomingSlots(view,new Date().toISOString(),3)) preview.append(reminderEl('li','',reminderDate(iso)));
    }
    impact.textContent=!preview.childElementCount?'No future times to show. Check the dates, interval and medication progress.':
      old && changed() ? primary?'Existing answers and snoozes match by original time. Other old times will drop off the schedule.':
      'A new start replaces outstanding times and snoozes. Earlier responses stay in History.':'Each reminder can be adjusted separately.';
    if(sc){
      const info=AwakeHours.preview(primary?g:source||{type:'reminder',gid:g.gid,rid:'draft'},sc);
      if(info)impact.textContent+=' '+info;
    }
    if (old?.shifts?.length) impact.textContent+=changed()?' Changing the rhythm clears previous timing adjustments.':' Includes adjustments from recorded activities.';
    if (old?.pausedAt) impact.textContent+=' Preview shown for resuming. This schedule stays paused.';
    if (sc && !once && sc.repeats.some(rep=>calendarRhythm(sc,rep))) {
      impact.textContent+=' Calendar follows '+(sc.timeZone||currentCalendarZone())+'. Times shown in your device zone.';
    }
    if (rolling) impact.textContent+=' Skip advances one interval. The next completion starts a new interval.';
    if (old && changed()) {
      const changes=old.changes.filter(c=>c.to);
      if (changes.length) {
        impact.textContent+=' Check '+changes.length+' moved or snoozed '+(changes.length===1?'time':'times')+' before saving.';
        for (const change of changes.slice(0,3)) impact.textContent+=' '+reminderDate(change.at)+' → '+reminderDate(change.to)+'.';
      }
      if (!primary && Date.parse(sc?.startAt)<=Date.now()) impact.textContent+=' Choose a future first reminder.';
    }
    if (old?.unit && tally && old.unit!==tallyUnit(g)) impact.textContent+=' Saving will change the unit from '+old.unit+' to '+tallyUnit(g)+'.';
  }
  form.addEventListener('input',update); form.addEventListener('change',update); update();
  const invalid=(msg,field)=>{
    form.querySelector('[role=alert]').textContent=msg;
    (field || find('save')).focus();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const g=owner();
    if (!g) return invalid('Medication unavailable. Reopen the editor.');
    const sc=draft();
    if (!sc || sc.endsOn && sc.anchor==='grid' && Date.parse(sc.endsOn)<Date.parse(sc.startAt)) return invalid('Check the start time and end date.',time);
    if ((!old || changed()) && !primary && Date.parse(sc.startAt)<=Date.now()) return invalid('Choose a future start for this reminder.',time);
    const event=target.value==='record' ? records().find(v=>v.eid===link.value) : null;
    const mark=target.value==='marker' ? markers().find(m=>m.id===link.value) : null;
    if (target.value==='record' && !event || target.value==='marker' && !mark) return invalid('Choose a current record or marker.',link);
    if (!marker.disabled && !markers().some(m=>m.id===sc.targetMid && !m.archived)) return invalid('Choose a current tally marker.',marker);
    if (!source && g.followUps?.length>=Jab.limits.MAX_FOLLOW_UPS) return invalid('This medication has reached its reminder limit.');
    if (!old || (!primary && changed())) sc.sid='s-'+mintId();
    if (old) {
      const times=[...find('preview').children].map(li=>li.textContent).join(' · ');
      const warning=changed() ? find('impact').textContent : 'Current times and earlier responses stay in place.';
      const targetChange=purpose.value==='activity' && g.type==='tally'?
        ' Count at '+marker.selectedOptions[0].textContent+'. '+(sc.amountMode==='fixed'?'Record '+sc.amount+' '+sc.unit+'.':sc.amountMode==='ask'?'Ask for the amount.':'Use the marker amount.') : '';
      const effect=purpose.value==='activity'?'Completing a reminder will log activity.':'Completions will only acknowledge reminders.';
      if (!await confirmBox('Save changes to '+(primary?g.name:source.name)+'? '+warning+' '+effect+targetChange+(times?' Next times include '+times+'.':''),'Save changes')) return;
    }
    if (owner()!==g || source && (primary?g:liveReminder(source))?.schedule!==old) return invalid('The schedule changed. Reopen it to edit.');
    if (primary) {
      if (commitReminder(g,'schedule',sc,'Medication schedule saved')) close({gid:g.gid,mode:'schedules'});
      return;
    }
    const mid=mark?.id || (event && event.mid!==NO_MARKER_ID ? event.mid : null);
    const item=Jab.clean('followUp',{rid:source?.rid || 'fu-'+mintId(),title:title.value.trim() || (purpose.value==='activity'?g.name:'Follow up'),
      mid:source ? source.mid : mid,eid:source ? source.eid : event?.eid || null,schedule:sc});
    if (!item) return invalid('Check this reminder and try again.');
    const items=source ? g.followUps.map(f=>f.rid===source.rid ? item : f) : [...(g.followUps||[]),item];
    if (commitReminder(g,'followUps',items,old?'Reminder updated':'Reminder saved')) {
      close({gid:g.gid,mid:item.mid,eid:item.eid,mode:source?'schedules':'upcoming'});
    }
  };
  return form;
}
