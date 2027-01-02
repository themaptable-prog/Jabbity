/* An exception changes an occurrence's alert time. Its original instant
   remains the identity used for responses, activity and phone alerts.
   Presets are only time instructions. No group or turn is saved in them. */
'use strict';
(() => {
  const pageSize=10;
  const localDay=iso=>toLocalInput(iso).slice(0,10);
  const localZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
  const format=iso=>new Date(iso).toLocaleString(undefined,{
    day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
  });
  const describe=rule=>rule.kind==='clock' ? 'At '+rule.value+' local time' :
    rule.kind==='restore' ? 'Restore original times' :
    reminderDuration(Math.abs(rule.value))+(rule.value>0?' later':' earlier');
  const same=(a,b)=>a.kind===b.kind && a.value===b.value;
  const sort=(a,b)=>Date.parse(a.when)-Date.parse(b.when) || Date.parse(a.at)-Date.parse(b.at);
  const count=n=>n+(n===1?' reminder':' reminders');
  const maxShift=Jab.limits.SNOOZE_MINUTES_MAX;

  function destination(row,rule) {
    if (rule.kind==='restore') return row.at;
    if (rule.kind==='shift') {
      const time=new Date(Date.parse(row.when)+rule.value*60000);
      return isNaN(time) ? null : time.toISOString();
    }
    if (toLocalInput(row.when).slice(11,16)===rule.value) return row.when;
    const wall=localDay(row.when)+'T'+rule.value;
    const iso=reminderInputTime(wall);
    if (!iso) return null;
    // Reject ambiguous local times at a daylight saving fold too. Use
    // elapsed minutes to choose a particular side of the clock change.
    const ms=Date.parse(iso);
    const shift=new Date(ms+86400000).getTimezoneOffset()-new Date(ms).getTimezoneOffset();
    if (shift>0 && toLocalInput(new Date(ms+shift*60000)).slice(0,16)===wall) return null;
    return iso;
  }

  // Build on a temporary schedule and save the batch as one undo step.
  // Re-read turn ownership only after the user confirms. A projected
  // activity belongs to a time, not to the marker currently next in line.
  function apply(g,edits,rule) {
    const live=liveReminder(g);
    const sc=g.schedule;
    const draft={...g,schedule:{...sc}};
    const active=activeReminderStep(g);
    const changes=new Map(sc.changes.map(c=>[scheduleISO(c.at),c]));
    const previous=[], replies=[];
    for (const {at,when,to} of edits) {
      if ((scheduleISO(changes.get(at)?.to) || at)!==when || !changeReminderInstance(draft,at,'moved',to)) return false;
      const target=!isActivityReminder(g) ? {mid:g.mid,eid:g.eid} :
        orderedReminder(g) && !sameReminderTurn(g,at,active) ? {} : activityTarget(g,at);
      const response=reminderResponse(g,at,when,'moved',to,target);
      if (!response) return false;
      replies.push(response);
      if (changes.has(at)) previous.push(changes.get(at));
    }
    // A move back to the original instant is a history entry only.
    const restore=new Set(edits.filter(e=>e.at===e.to).map(e=>e.at));
    if (restore.size) draft.schedule.changes=draft.schedule.changes.filter(c=>!restore.has(scheduleISO(c.at)));
    const before=state.responses.length;
    const {futurePresets,changesSince}=state.settings;
    preserveReminderChanges(g,previous);
    for (const r of replies) state.responses.push(r);
    if (rule.kind!=='restore') {
      state.settings.futurePresets=[rule,...(futurePresets || []).filter(item=>!same(item,rule))].slice(0,8);
    }
    live.schedule=draft.schedule;
    if (!save({transactional:true})) {
      live.schedule=sc;
      state.responses.length=before;
      if (futurePresets===undefined) delete state.settings.futurePresets;
      else state.settings.futurePresets=futurePresets;
      state.settings.changesSince=changesSince;
      return false;
    }
    renderAll();
    return true;
  }

  window.futureEditor=(g,done)=>{
    const form=reminderEl('form','agenda-editor future-editor');
    form.noValidate=true;
    form.innerHTML=`
      <div class="agenda-head"><h3 tabindex="-1">Future exceptions</h3><button type="button" class="btn" id="future-close">Cancel</button></div>
      <div class="future-source"><strong></strong><p class="agenda-note"></p></div>
      <section class="agenda-section" id="future-pick">
        <h4>Choose reminders</h4>
        <p class="agenda-note" id="future-hint"></p>
        <div id="future-filters" class="agenda-fields">
          <label>From date<input type="date" id="future-from"></label>
          <label>Show<select id="future-filter"><option value="all">All times</option><option value="changed">Changed only</option></select></label>
        </div>
        <div class="future-toolbar"><button type="button" class="btn" id="future-all"></button><button type="button" class="btn" id="future-clear">Clear selection</button></div>
        <div id="future-slots" role="group" aria-label="Future reminder times"></div>
        <div class="future-toolbar" id="future-pages">
          <button type="button" class="btn" id="future-prev">Previous</button>
          <span id="future-page"></span>
          <button type="button" class="btn" id="future-next">Next</button>
        </div>
      </section>
      <section class="agenda-section" id="future-review" hidden>
        <h4>Change selected times</h4>
        <button type="button" class="btn" id="future-back">Edit selection</button>
        <label>Time adjustment<select id="future-rule">
          <option value="later">Move later</option><option value="earlier">Move earlier</option>
          <option value="clock">Set local time</option><option value="restore">Restore original times</option>
        </select></label>
        <div class="agenda-fields" id="future-offset">
          <label>Amount<input id="future-amount" type="number" inputmode="numeric" min="1" step="1" value="1"></label>
          <label>Unit<select id="future-unit"><option value="1">Minutes</option><option value="60" selected>Hours</option></select></label>
        </div>
        <label id="future-clock-label">Local time<input id="future-clock" type="time" value="09:00"></label>
        <p class="agenda-note" id="future-effect"></p>
        <div id="future-preview"></div>
        <p class="agenda-note" id="future-overlap"></p>
      </section>
      <div class="agenda-footer">
        <p role="alert" class="alert-error"></p>
        <button type="submit" id="future-apply" class="btn primary"></button>
      </div>`;
    const field=id=>form.querySelector('#future-'+id);
    const error=form.querySelector('[role=alert]');
    const owner=reminderOwner(g), sc=g.schedule, original=JSON.stringify(sc);
    const zone=localZone(), rolling=sc.anchor==='rolling' && isActivityReminder(g);
    const selected=new Map(), start=new Date().toISOString();
    let page=0, rows=[], reviewing=false, busy=false;
    const submit=field('apply'), date=field('from'), filter=field('filter'), list=field('slots');
    const rule=field('rule'), amount=field('amount'), unit=field('unit'), clock=field('clock');
    const name=[owner.name,g.rid && g.name!==owner.name && g.name].filter(Boolean).join(' · ');
    form.querySelector('.future-source strong').textContent=name;
    const record=g.eid && state.events.find(v=>v.eid===g.eid);
    const marker=g.mid && byId(g.mid);
    const context=g.eid ? (record?'Record · '+reminderDate(record.at):'Removed record') :
      g.mid ? (marker?'Marker · '+markerName(marker):'Removed marker') : g.rid?'Medication reminder':'Medication schedule';
    form.querySelector('.future-source p').textContent=context+' · '+reminderInterval(sc)+' · '+zone;
    field('close').onclick=()=>done();
    field('hint').textContent=[
      rolling ? 'Only the next time is known. A completion or skip recalculates later reminders.' :
        'Select one or more times. Selections carry across dates and pages.',
      orderedReminder(g) ? 'Turns stay in their original order. Later turns wait for earlier replies.' : ''
    ].filter(Boolean).join(' ');
    field('filters').hidden=rolling;
    date.min=date.value=localDay(start);

    const presets={};
    function options(title,rules) {
      if (!rules.length) return;
      const group=reminderEl('optgroup');
      group.label=title;
      for (const item of rules) {
        const key='preset-'+Object.keys(presets).length;
        presets[key]={kind:item.kind,value:item.value};
        group.append(new Option(describe(item),key));
      }
      rule.append(group);
    }
    const recent=state.settings.futurePresets || [];
    options('Recently used',recent);
    options('Presets',[{kind:'shift',value:-30},{kind:'shift',value:30},{kind:'shift',value:60},{kind:'clock',value:'09:00'}]
      .filter(r=>!recent.some(p=>same(r,p))));

    function mark() {
      const total=selected.size;
      for (const b of list.querySelectorAll('button')) {
        b.checked=selected.has(b.dataset.at);
        // Selecting a date for editing never toggles the alert itself.
        b.querySelector('.status-state').textContent=b.checked?'Selected':'Select';
      }
      field('clear').disabled=!total;
      field('all').disabled=rows.every(r=>selected.has(r.at));
      submit.textContent=total?'Adjust '+count(total):'Select a time to continue';
      submit.disabled=!total;
      error.textContent='';
    }
    function pick() {
      const now=new Date().toISOString();
      for (const [at,row] of selected) if (Date.parse(row.when)<=Date.parse(now)) selected.delete(at);
      const day=fromLocalInput(date.value+'T00:00');
      const cutoff=day && Date.parse(day)>Date.parse(now)?new Date(Date.parse(day)-1).toISOString():now;
      const offset=page*pageSize;
      let slots=[], empty='No upcoming reminders from this date.';
      if (rolling) {
        const times=collectReminderTimes(g,now,1,1);
        if (times.due.length || times.upcoming[0]?.blocked) empty='Respond to the current reminder before changing the next time.';
        else slots=times.upcoming;
      } else if (filter.value==='changed') {
        const handled=scheduleHandled(g), calendar=reminderClock(g);
        for (const {at,to,kind} of scheduleChanges(sc).values()) {
          if (to && to!==at && !handled.has(at) && Date.parse(to)>Date.parse(cutoff) &&
              !scheduleBreak(calendar,to) && scheduleSlotDuration(calendar,at)!==null)
            slots.push({at,when:to,kind});
        }
        slots.sort(sort);
        empty='No changed times from this date.';
      } else {
        slots=collectReminderTimes(g,cutoff,offset+pageSize+1,0).upcoming;
      }
      rows=slots.slice(offset,offset+pageSize);
      list.replaceChildren();
      if (!rows.length) list.append(reminderEl('p','agenda-note',empty));
      for (const row of rows) {
        const b=statusButton(format(row.when),selected.has(row.at),{className:'future-slot'});
        b.dataset.at=row.at;
        if (row.at!==row.when) b.querySelector('.status-label').append(
          reminderEl('small','',(row.kind==='snoozed'?'Snoozed':'Moved')+' from '+format(row.at)));
        b.onchange=()=>{
          if (b.checked) selected.set(row.at,row);
          else selected.delete(row.at);
          mark();
        };
        list.append(b);
      }
      field('prev').disabled=!page;
      field('next').disabled=slots.length<=offset+pageSize;
      field('page').textContent=String(page+1);
      field('pages').hidden=!page && field('next').disabled;
      field('all').hidden=rows.length<2;
      field('all').textContent='Select these '+rows.length;
      mark();
    }
    date.onchange=filter.onchange=()=>{page=0;pick();};
    field('all').onclick=()=>{for (const row of rows) selected.set(row.at,row);mark();};
    field('clear').onclick=()=>{selected.clear();mark();};
    function step(by) {
      page+=by;pick();
      list.firstElementChild?.focus();
      list.scrollIntoView({block:'nearest'});
    }
    field('prev').onclick=()=>step(-1);
    field('next').onclick=()=>step(1);

    function adjustment() {
      const key=rule.value;
      if (key==='clock') return {kind:key,value:clock.value};
      if (key==='restore') return {kind:key};
      return presets[key] || {kind:'shift',value:amount.valueAsNumber*Number(unit.value)*(key==='earlier'?-1:1)};
    }
    function review() {
      const choice=adjustment(), preview=field('preview');
      const offset=rule.value==='earlier'||rule.value==='later';
      field('offset').hidden=!offset;
      field('clock-label').hidden=rule.value!=='clock';
      amount.max=String(Math.floor(maxShift/Number(unit.value)));
      field('effect').textContent=choice.kind==='restore'?'Return the selected reminders to their original schedule. History stays intact.' :
        (choice.kind==='clock'?'Use the displayed date in '+zone+'. ':'Shift each displayed time. ')+
        'Only the time adjustment is saved for reuse. Other reminders keep their times.';
      preview.replaceChildren();
      error.textContent=offset && (!amount.value || !amount.validity.valid) ? 'Enter a whole amount from 1 to '+amount.max+'.' :
        choice.kind==='clock' && !choice.value ? 'Choose a time.' : '';
      const edits=[];
      if (!error.textContent) for (const row of [...selected.values()].sort(sort)) {
        const to=destination(row,choice);
        if (!to || Date.parse(to)<=Date.now() || Date.parse(row.when)<=Date.now()) {
          error.textContent=!to?'This time is missing or ambiguous on '+localDay(row.when)+'. Use a shift in minutes.':
            'Both times must be in the future. Check '+format(row.when)+'.';
          break;
        }
        const line=reminderEl('div','future-change',format(row.when));
        if (to!==row.when) edits.push({...row,to});
        line.append(reminderEl('strong','',to===row.when?'Unchanged':'→ '+format(to)));
        preview.append(line);
      }
      if (!edits.length && !error.textContent) error.textContent='No times would change.';
      const targets=new Set(edits.map(e=>e.to));
      const changing=new Set(edits.map(e=>e.at));
      const calendar=reminderClock(g), shifted=scheduleChanges(sc), answered=scheduleHandled(g);
      const overlap=targets.size<edits.length ||
        [...shifted.values()].some(c=>!changing.has(c.at) && !answered.has(c.at) && targets.has(c.to)) ||
        edits.some(({to})=>!changing.has(to) && !shifted.has(to) && !answered.has(to) &&
          scheduleSlotDuration(calendar,to)!==null && !scheduleBreak(calendar,to));
      if (rolling && edits.length) {
        const later=collectReminderTimes(g,new Date().toISOString(),2,0).upcoming[1];
        if (later && Date.parse(edits[0].to)>=Date.parse(later.when))
          error.textContent='Choose a time before the next rolling interval on '+format(later.when)+'.';
      }
      field('overlap').textContent=overlap?'Some reminders will share one alert. Each still needs a separate reply.':'';
      submit.textContent=edits.length?'Apply to '+count(edits.length):'Apply changes';
      submit.disabled=!!error.textContent;
      return {edits,choice,overlap};
    }
    for (const control of [rule,clock,amount,unit]) control.oninput=()=>review();
    function stage(value) {
      reviewing=value;
      field('pick').hidden=reviewing;
      field('review').hidden=!reviewing;
      if (reviewing) review(); else pick();
      form.querySelector('h3').focus({preventScroll:true});
      $('app-main').scrollTop=0;
    }
    field('back').onclick=()=>stage(false);
    function stale() {
      if (appLocked || !form.isConnected || groupById(g.gid)!==owner || liveReminder(g)?.schedule!==sc ||
          JSON.stringify(sc)!==original || scheduleStopped(g) || localZone()!==zone) return true;
      if (!rolling) return false;
      const {upcoming,due}=collectReminderTimes(g,new Date().toISOString(),1,1);
      return due.length || upcoming[0]?.blocked || !selected.has(upcoming[0]?.at);
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if (busy || !selected.size || appLocked) return;
      if (!reviewing) return stage(true);
      const {edits,choice,overlap}=review();
      if (submit.disabled) return;
      const changed='The schedule or local time changed. Cancel and check the upcoming reminders again.';
      if (stale()) {error.textContent=changed;return;}
      busy=true;
      const summary=name+' · '+count(edits.length)+'\n'+describe(choice)+' · '+zone+'\n'+
        edits.slice(0,2).map(r=>format(r.when)+' → '+format(r.to)).join('\n')+
        (edits.length>2?'\nPlus '+count(edits.length-2)+'.':'')+
        (overlap?'\nSome times share an alert.':'')+'\n\nThe repeating schedule stays the same.';
      const confirmed=await confirmBox(summary,'Apply changes');
      busy=false;
      if (!confirmed || !form.isConnected || appLocked) return;
      if (stale() || edits.some(r=>Date.parse(r.to)<=Date.now() || Date.parse(r.when)<=Date.now())) {
        error.textContent=changed;return;
      }
      if (!apply(g,edits,choice)) {
        error.textContent='No changes saved. Check storage and the current schedule.';return;
      }
      done();
      toast(count(edits.length)+' updated');
    };
    pick();
    return form;
  };
})();
