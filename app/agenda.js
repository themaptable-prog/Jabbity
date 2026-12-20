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
  const matches=g=>(!filter.gid || g.gid===filter.gid) && (!filter.mid || g.mid===filter.mid)
    && (!filter.eid || g.eid===filter.eid);
  const sourceLabel=g=>g.eid?'record':g.mid?'marker':'group';
  const asTitle=g=>g.name || groupById(g.gid)?.name || 'Reminder';
  const kindName={moved:'Moved',snoozed:'Snoozed',ignored:'Ignored',actioned:'Done',deleted:'Deleted'};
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
    if (!window.visitReminderSource({gid})) return;
    const anchor=$('grp-detail').querySelector('.sch-label');
    anchor?.scrollIntoView({block:'start'});
  }
  function reset() { limit=pageSize; from=''; delete filter.when; }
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
    clearTimeout(timer);
    if (source && !source.rid) { editGroup(source.gid);return; }
    add.hidden=alerts.hidden=true;
    editor=reminderEditor(source,initial,showList);
    root.replaceChildren(editor);
    $('app-main').scrollTop=0;
    root.querySelector('h3').focus({preventScroll:true});
  }
  function seriesButtons(g) {
    const box=el('div','agenda-actions');
    const single=singleReminder(g.schedule);
    box.append(button(!g.rid?'Edit group schedule':single?'Edit reminder':'Edit series',()=>edit(g),'edit-schedule'));
    if (g.rid && (!single || g.schedule.pausedAt)) {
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
    const box=el('div','agenda-controls');
    const scope=el('h4',null,single?'One-time reminder':'This reminder only');
    box.append(scope,note('Done and Ignore clear this time without adding a record.'+(single?'':' Other times stay unchanged.')));
    const direct=el('div','agenda-actions');
    const safe=()=>liveReminder(g)?.schedule===sc && (!g.rid || g.schedule===sc);
    const one=(kind,to=null)=>{
      if (!safe()) { toast('This schedule changed. Review it again.');refresh();return; }
      answerReminder(g,row.at,kind,to);
    };
    direct.append(button('Done',()=>one('actioned'),'primary mark-done'),button('Ignore',()=>one('ignored'),'mark-ignored'));
    box.append(direct);
    const choices=el('div','agenda-actions');
    const base=()=>Math.max(Date.now(),Date.parse(row.when));
    for (const [caption,n] of [['10 min',10],['1 hour',60],['1 day',1440]]) {
      choices.append(button('+'+caption,()=>{
        const when=new Date(base());
        if (n===1440) when.setDate(when.getDate()+1); else when.setTime(when.getTime()+n*60000);
        one('snoozed',when.toISOString());
      },'snooze'));
    }
    box.append(el('h4',null,'Snooze'),note(Date.parse(row.when)>Date.now()?'Adds time to this reminder.':'Starts from now.'),choices);
    const form=el('form','agenda-move');
    const input=el('input','move-time');
    input.type='datetime-local';
    input.required=true;
    input.value=toLocalInput(new Date(base()+3600000).toISOString()).slice(0,16);
    input.setAttribute('aria-label','New date and time');
    const submit=el('button','btn','Move time');
    submit.type='submit';
    form.append(input,submit);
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
    else {
      box.append(button('Delete this one',()=>removeOne(g,row),'remove-reminder'));
      const other=el('div','agenda-other');
      other.append(el('h4',null,g.rid?'Entire series':'Entire group schedule'),
        note(reminderInterval(sc)+'. Changes here affect all remaining times in this schedule.'),seriesButtons(g));
      box.append(other);
    }
    return box;
  }
  function seriesCard(g,now) {
    const card=el('article','agenda-item agenda-series');
    const next=nextDue(g,now), due=reminderInstances(g,now,1).due.length;
    const status=g.schedule.pausedAt?'Paused':scheduleStopped(g)?'Group complete':next?'Next · '+reminderDate(next):due?'Awaiting action':'Finished';
    card.append(el('h3',null,asTitle(g)),note(context(g)),el('p','agenda-rhythm',reminderInterval(g.schedule)),note(status),
      note(g.rid?'Independent · mark done or ignore each time.':g.schedule.anchor==='rolling'?'Restarts after the last group record.':'Logging a group record can complete the current time.'));
    const bar=seriesButtons(g);
    bar.prepend(sourceButton(g));
    if (next && !window.JabbityNative?.notifications) bar.append(button('Save calendar file',()=>window.jabbityCalendar(g)));
    card.append(bar);
    return card;
  }
  function cardFor(row) {
    const g=row.g;
    const card=el('article','agenda-item');
    const info=el('div','agenda-info');
    const timing=el('div','agenda-timing');
    const stamp=el('time','agenda-time',fmtTime(row.when));
    stamp.dateTime=row.when;
    timing.append(stamp);
    if (kindName[row.kind]) timing.append(el('span','agenda-tag',kindName[row.kind]));
    info.append(el('h3',null,asTitle(g)),note(context(g)));
    if (row.at!==row.when) info.append(note('Originally '+reminderDate(row.at)));
    const brief=el('div','agenda-brief');
    brief.append(timing,info);
    card.append(brief);
    const actions=el('div','agenda-actions');
    if (mode!=='history') {
      const manage=button('Manage',()=>{
        const active=card.querySelector('.agenda-controls');
        if (active) active.remove();
        else {
          root.querySelector('.manage-reminder[aria-expanded=true]')?.click();
          card.append(controls(g,row));
        }
        manage.textContent=active?'Manage':'Close';
        manage.setAttribute('aria-expanded',String(!active));
        if (!active) card.scrollIntoView({block:'start'});
      },'manage-reminder');
      manage.setAttribute('aria-expanded','false');
      actions.append(manage);
    }
    actions.append(sourceButton(g));
    if (mode==='history' && row.manual && !scheduleStopped(g) && !scheduleBreak(g.schedule,row.at) && scheduleSlotDuration(reminderClock(g),row.at)!==null) {
      const sc=g.schedule;
      actions.append(button('Reopen', async()=>{
        if (!await confirmBox('Reopen the original time, '+reminderDate(row.at)+'? Past times return to Due. Future times can alert again.','Reopen')) return;
        const live=liveReminder(g);
        if (live?.schedule===sc) commitReminder(live,'schedule',{...sc,changes:sc.changes.filter(c=>c.at!==row.at)},'Reminder reopened');
      }));
    }
    card.append(actions);
    return card;
  }
  function history(sources) {
    const rows=[];
    const groups=new Map(state.groups.map(g=>[g.gid,g]));
    const events=new Map(state.events.map(v=>[v.eid,v]));
    // Merging a group converts its main schedule to a follow-up but also
    // retains the original event link. Present each answer only once.
    const logged=new Set();
    for (const o of state.occurrences) {
      const owner=groups.get(o.gid);
      if (!owner) continue;
      const event=events.get(o.eid);
      const g={...owner,eid:event?.eid,mid:event?.mid};
      if (matches(g)) {
        rows.push({g,at:o.at,when:o.at,kind:o.handled});
        if (o.sid) logged.add(JSON.stringify([o.gid,o.sid,o.at,o.handled]));
      }
    }
    for (const g of sources) for (const c of g.schedule.changes || []) {
      if (c.to || c.kind==='deleted' || logged.has(JSON.stringify([g.gid,g.schedule.sid,c.at,c.kind]))) continue;
      rows.push({g,at:c.at,when:c.at,kind:c.kind,manual:true});
    }
    return rows.sort((a,b)=>Date.parse(b.when)-Date.parse(a.when));
  }
  function loadRows(now,sources) {
    const after=from ? fromLocalInput(from+'T00:00') : null;
    const start=after && Date.parse(after)>Date.parse(now) ? new Date(Date.parse(after)-1).toISOString() : now;
    const upcoming=[],due=[];
    let next=Infinity;
    for (const g of sources) {
      const times=collectReminderTimes(g,now,mode==='upcoming' && start===now ? limit+1 : 1,
        Math.max(Jab.limits.MAX_MISSED_SHOWN,limit+1));
      if (times.upcoming.length) next=Math.min(next,Date.parse(times.upcoming[0].when));
      const later=mode==='upcoming' && start!==now?collectReminderTimes(g,start,limit+1,0).upcoming:times.upcoming;
      for (const r of later) upcoming.push({...r,g});
      for (const r of times.due) due.push({...r,g});
    }
    upcoming.sort((a,b)=>Date.parse(a.when)-Date.parse(b.when));
    due.sort((a,b)=>Date.parse(b.when)-Date.parse(a.when));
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
    const {upcoming,due,next}=loadRows(now,sources);
    const tabs=el('div','agenda-tabs');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Reminder lists');
    const count=due.length>=Jab.limits.MAX_MISSED_SHOWN ? Jab.limits.MAX_MISSED_SHOWN+'+' : due.length;
    for (const [key,text] of [['upcoming','Upcoming'],['due','Due'+(count?' · '+count:'')],['schedules','Schedules'],['history','History']]) {
      const b=button(text,()=>changeMode(key));
      b.dataset.agenda=key;
      b.setAttribute('aria-pressed',String(mode===key));
      tabs.append(b);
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
    root.replaceChildren(tabs,filters,list);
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
        list.append(button('Show all '+mode,()=>changeMode(mode)));
      } else {
        list.append(note('That alert is no longer pending. Showing all '+mode+' reminders.'));
        delete filter.when;
      }
    }
    if (mode==='schedules') {
      const gid=filter.gid || state.settings.activeGid || state.groups[0].gid;
      if (!filter.eid && !filter.mid) {
        const entry=el('div','agenda-scope');
        entry.append(note('Use a group schedule to link reminders to logging. Use + Reminder for an independent follow-up.'),
          button('Group schedules',()=>filter.gid?editGroup(gid):openGroups()));
        list.append(entry);
      }
    }
    if (!rows.length) {
      const empty=el('div','agenda-empty');
      empty.append(el('h3',null,({upcoming:'No upcoming reminders',due:'Nothing due',schedules:'No schedules yet',history:'No answers yet'})[mode]));
      empty.append(note(({upcoming:due.length?'Check Due for unanswered times.':'Use + Reminder to set a date and time.',
        due:'Upcoming shows the next times.',schedules:'Add a reminder for a group, marker or record.',history:'Done and ignored reminders appear here by original date.'})[mode]));
      list.append(empty);
    }
    let day='';
    for (const row of rows.slice(0,limit)) {
      if (mode==='schedules') { list.append(seriesCard(row,now)); continue; }
      const key=dateKey(row.when);
      if (day!==key) {
        day=key;
        const caption=new Date(row.when).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
        list.append(el('h3','agenda-date',day===dateKey(now)?'Today · '+caption:caption));
      }
      list.append(cardFor(row));
    }
    if (rows.length>limit) list.append(button('Show more',()=>{limit+=pageSize;refresh();},'agenda-more'));
    // Refresh at the next boundary without resetting an open time picker.
    const delay=Math.min(60000,Math.max(100,next-Date.now()+50));
    function tick() {
      if (document.hidden || views.reminders.hidden || editor) return;
      if (root.querySelector('.agenda-controls') || root.querySelector('input:focus,select:focus') || !$('confirm-overlay').hidden)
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
  }
  window.openReminders=openReminders;
  window.newReminder=(options={})=>{
    if (appLocked) return;
    openReminders(options);
    edit(null,options);
  };
  window.reminderEditing=()=>!!editor;
  window.refreshReminders=(keepInput=false)=>{
    if (keepInput && root.querySelector('.agenda-controls')) return;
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
