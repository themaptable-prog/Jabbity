/* Independent reminders are manually completed. The group schedule, which
   can be answered by logging, has a separate editor in the group card. */
'use strict';
function reminderDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    day:'numeric', month:'short', year:'numeric', hour:'numeric', minute:'2-digit'
  });
}

function reminderRecordName(v) {
  const marker = byId(v.mid);
  return [reminderDate(v.at), marker ? markerName(marker) : v.deadCopy?.name,
    groupById(v.gid)?.type==='tally' && v.amount != null ? 'Amount '+v.amount : ''].filter(Boolean).join(' · ');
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
  const old = source?.schedule;
  const initial = source || filter;
  const form = document.createElement('form');
  form.className = 'agenda-editor';
  form.innerHTML = `
    <div class="agenda-head"><h3 tabindex="-1"></h3><button type="button" class="btn" id="reminder-cancel">Cancel</button></div>
    <p class="agenda-note">This is an independent reminder. Logging a record will leave it open until you mark it done or ignore it.</p>
    <label>Group<select id="reminder-group"></select></label>
    <label>Link to<select id="reminder-target">
      <option value="group">Whole group</option><option value="marker">Marker</option><option value="record">Record</option>
    </select></label>
    <label id="reminder-link-label"><span></span><select id="reminder-link"></select></label>
    <label>Reminder name<input id="reminder-title" type="text" placeholder="Follow up" autocomplete="off"></label>
    <label><span id="reminder-time-label">First reminder</span><input type="datetime-local" id="reminder-time" required></label>
    <label>Repeat<select id="reminder-unit"><option value="">Once</option></select></label>
    <div class="agenda-fields" id="reminder-repeat">
      <label><span id="reminder-every-label">Every</span><input id="reminder-every" type="number" inputmode="numeric" min="1" required></label>
      <label>Ends<select id="reminder-ends"><option value="">Never</option><option value="count">After a count</option><option value="date">On a date</option></select></label>
      <label>Total reminders<input id="reminder-count" type="number" inputmode="numeric" min="2" required></label>
      <label>Last day<input id="reminder-until" type="date" required></label>
    </div>
    <p class="agenda-note" id="reminder-impact"></p>
    <p role="alert" class="alert-error"></p>
    <button class="btn primary" id="reminder-save" type="submit"></button>`;
  const find = id=>form.querySelector('#reminder-'+id);
  const group=find('group'), target=find('target'), link=find('link'), title=find('title');
  const time=find('time'), unit=find('unit'), every=find('every'), ends=find('ends'),
    until=find('until'), count=find('count'), impact=find('impact');
  const isSingle=old && singleReminder(old);
  form.querySelector('h3').textContent=old ? isSingle ? 'Edit reminder' : 'Edit entire series' : 'New reminder';
  find('save').textContent=old ? 'Save changes' : 'Save reminder';
  find('cancel').onclick=close;
  for (const g of state.groups) group.add(new Option(g.name,g.gid));
  group.value = groupById(initial.gid)?.gid || groupById(state.settings.activeGid)?.gid || state.groups[0].gid;
  const records=()=>eventsOfGroup(group.value).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const markers=()=>state.entries.filter(m=>m.gid===group.value);
  function linkOptions() {
    const record=target.value==='record';
    link.replaceChildren();
    find('link-label').hidden=target.value==='group';
    if (find('link-label').hidden) return;
    find('link-label').querySelector('span').textContent=record?'Record':'Marker';
    for (const row of (record?records():markers())) {
      link.add(record ? new Option(reminderRecordName(row),row.eid) : new Option(markerName(row),row.id));
    }
  }
  function targetOptions(s={}) {
    target.options[1].disabled=!markers().length;
    target.options[2].disabled=!eventsOfGroup(group.value).length;
    const type=s.eid?'record':s.mid?'marker':'group';
    target.value=type;
    linkOptions();
    if (s.eid || s.mid) link.value=s.eid || s.mid;
    if (type!=='group' && !link.value) { target.value='group';linkOptions(); }
  }
  targetOptions(initial);
  group.onchange=()=>targetOptions();
  target.onchange=linkOptions;
  if (old) group.disabled=target.disabled=link.disabled=true;
  title.maxLength=Jab.limits.FOLLOW_UP_TITLE_MAX;
  title.value=source?.title || '';
  const proposed = new Date(Math.floor(Date.now()/60000)*60000+3600000).toISOString();
  time.value=toLocalInput(old?.startAt || proposed).slice(0,16);
  for (const u of Jab.vocab.UNITS) unit.add(new Option('Repeat by '+u.slice(0,-1),u));
  unit.value=!old || isSingle ? '' : old.repeats[0].unit;
  every.max=String(Jab.limits.REPEAT_MAX);
  every.value=old?.repeats[0]?.every || 1;
  ends.value=old?.endsOn?'date':old?.endsAfter && !isSingle?'count':'';
  count.max=String(Jab.limits.MAX_OCCURRENCES);
  count.value=isSingle?2:(old?.endsAfter || 5);
  until.value=old?.endsOn ? toLocalInput(old.endsOn).slice(0,10) : '';
  const rhythm=()=>JSON.stringify([time.value, unit.value, unit.value && every.value, unit.value && ends.value,
    unit.value && ends.value==='count' && count.value, unit.value && ends.value==='date' && until.value]);
  const original=rhythm();
  const changed=()=>rhythm()!==original;
  function update() {
    const once=!unit.value;
    find('time-label').textContent=once?'Reminder time':'First reminder';
    find('repeat').hidden=every.disabled=ends.disabled=once;
    find('every-label').textContent='Interval in '+unit.value;
    count.parentElement.hidden=count.disabled=once || ends.value!=='count';
    until.parentElement.hidden=until.disabled=once || ends.value!=='date';
    impact.textContent=old ? changed()
      ? 'Choose a future start. This replaces the remaining times, including moves and snoozes. Past answers stay in History.'
      : reminderInterval(old)+'. Changing the name keeps all times and answers.'
      : once ? 'This will ring once if phone alerts are enabled.' : 'Each time can be moved, snoozed or ignored separately.';
    if (old?.pausedAt) impact.textContent+=' This schedule stays paused.';
    if (old?.anchor==='rolling' || old?.repeats.length>1) impact.textContent+=' Changing the timing converts this imported schedule to one fixed interval.';
  }
  form.addEventListener('input',update);
  form.addEventListener('change',update);
  update();
  const invalid=(msg,field)=>{
    form.querySelector('[role=alert]').textContent=msg;
    (field || find('save')).focus();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const g=groupById(group.value);
    if (!g) return invalid('Group unavailable. Reopen this editor.');
    const replacing=old && changed();
    const start=reminderInputTime(time.value);
    const end=!until.disabled ? fromLocalInput(until.value+'T23:59:59.999') : null;
    if (!old || replacing) {
      if (!start || Date.parse(start)<=Date.now()) return invalid('Choose a valid future time in your local time zone.',time);
      if (!until.disabled && (!end || Date.parse(end)<Date.parse(start))) return invalid('Choose a last day on or after the first reminder.',until);
    }
    const event=target.value==='record' ? records().find(v=>v.eid===link.value) : null;
    const marker=target.value==='marker' ? markers().find(m=>m.id===link.value) : null;
    if (target.value==='record' && !event || target.value==='marker' && !marker) return invalid('Choose a current record or marker.',link);
    const mid=marker?.id || (event && event.mid!==NO_MARKER_ID ? event.mid : null);
    const schedule=old && !replacing ? old : Jab.clean('schedule',{
      sid:'s-'+mintId(), dayClock:'local', startAt:start, pausedAt:old?.pausedAt || null,
      repeats:[{every:unit.value ? Number(every.value) : 1,unit:unit.value || 'days'}],
      endsAfter:!unit.value ? 1 : count.disabled ? null : Number(count.value),
      endsOn:end, changes:(old?.changes||[]).filter(c=>!c.to && Date.parse(c.at)<Date.parse(start))
    });
    const name=title.value.trim() || 'Follow up';
    const item=Jab.clean('followUp',{rid:source?.rid || 'fu-'+mintId(),title:name,
      mid:source ? source.mid : mid,eid:source ? source.eid : event?.eid || null,schedule});
    if (!item) return invalid('Check this reminder and try again.');
    if (!source && g.followUps?.length>=Jab.limits.MAX_FOLLOW_UPS) return invalid('This group has reached the reminder limit.');
    if (replacing) {
      const next=unit.value ? reminderInterval(schedule).toLowerCase()+' from ' : 'once at ';
      const note='Replace '+(isSingle?'this reminder':'the remaining series')+'? The new reminder runs '+next+reminderDate(start)+'. This clears pending moves and snoozes. Records and other reminders stay unchanged.';
      if (!await confirmBox(note,'Replace times')) return;
      if (Date.parse(start)<=Date.now()) return invalid('That time has passed. Choose a new start.',time);
    }
    if (groupById(group.value)!==g || source && liveReminder(source)?.schedule!==old) return invalid('This schedule changed. Reopen it to edit.');
    const items=source ? g.followUps.map(f=>f.rid===source.rid ? item : f) : [...(g.followUps||[]),item];
    if (commitReminder(g,'followUps',items,old?'Reminder updated':'Reminder saved')) {
      close({gid:g.gid,mid:item.mid,eid:item.eid,mode:source?'schedules':'upcoming'});
    }
  };
  return form;
}
