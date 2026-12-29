/* This is a summary only. Scheduling on the device still queues the full
   alert horizon, including independent reminders at the same instant. */
'use strict';

// Return the actionable turn even if a snooze moved it beyond a projection.
// A blocked turn is never a promise that a particular marker is next.
// Shared timing projection. It does not create, answer or modify occurrences.
// An actionable due time outranks a future one; expired ordinary occurrences
// only appear when nothing upcoming remains. Ordered turns cannot be forecast
// past an unresolved turn, even if a later grid time exists.
function reminderTiming(source,now=new Date().toISOString(),turn=undefined) {
  const empty={actionable:null, upcoming:null, priority:Infinity};
  if (scheduleStopped(source)) return empty;
  if (orderedReminder(source)) {
    const active=turn===undefined?activeReminderStep(source,now):turn;
    if (!active || !sameReminderTurn(source,active.at,active)) return empty;
    const {g,...slot}=active;
    const future=Date.parse(slot.when)>Date.parse(now);
    return {actionable:slot,upcoming:future?slot:null,priority:future?1:0};
  }
  const times=mapScheduleTimes(source,now,undefined,true);
  const upcoming=times.nextInstance;
  return {actionable:times.dueInstance || upcoming || times.lastDueInstance || null,
    upcoming,priority:times.dueInstance?0:upcoming?1:times.lastDueInstance?2:Infinity};
}

function agendaSummary(source,now=new Date().toISOString(),turn=undefined) {
  return reminderTiming(source,now,turn).actionable;
}

// Exact elapsed time (not an assumed number of calendar days). Keep the
// days, hours and minutes rather than rounding multi-day countdowns.
function reminderElapsedText(ms) {
  if (ms>0 && ms<60000) return '<1m';
  const mins=Math.max(0,Math.round(ms/60000));
  const d=Math.floor(mins/1440),h=Math.floor(mins/60)%24,m=mins%60;
  return [d&&d+'d',h&&h+'h',m&&m+'m'].filter(Boolean).join(' ') || '0m';
}
function reminderRelative(when,now=new Date().toISOString()) {
  const delta=Date.parse(when)-Date.parse(now);
  if (!Number.isFinite(delta)) return 'No upcoming time';
  return delta>0?'Next in '+reminderElapsedText(delta):delta>=-60000?'Due now':'Overdue '+reminderElapsedText(-delta);
}
function reminderDisplayDate(when,now=new Date().toISOString()) {
  const date=new Date(when);
  if (!Number.isFinite(+date)) return '';
  return date.getFullYear()===new Date(now).getFullYear()?fmtDate(when):
    date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
}
function reminderDisplayTime(when,now=new Date().toISOString()) {
  return [reminderDisplayDate(when,now),fmtTime(when)].filter(Boolean).join(' ');
}

function manageAgendaSlot(source,slot) {
  if (!slot || liveReminder(source)?.schedule!==source.schedule) {
    renderSchedBanner();
    toast('This reminder changed. Check its current time.');
    return;
  }
  const when=Date.parse(slot.when);
  window.openReminders({gid:source.gid,sourceId:source.rid||'primary',
    mode:when<=Date.now()?'due':'upcoming',when,manageAt:slot.at});
}

let schedRefreshTimer;
function refreshScheduleStrip() {
  clearTimeout(schedRefreshTimer);
  if (!document.hidden) {
    renderSchedBanner();
    refreshGroupScheduleStatus();
  }
}
document.addEventListener('visibilitychange', refreshScheduleStrip);
window.addEventListener('pageshow', refreshScheduleStrip);
window.addEventListener('pagehide', () => clearTimeout(schedRefreshTimer));

function renderSchedBanner(nowIso) {
  const host=$('sched-banner');
  if (!host) return;
  const now=nowIso || new Date().toISOString();
  const nowMs=Date.parse(now);
  const rows=schedGroups(now,reminderSources());
  const previous=host.contains(document.activeElement) && document.activeElement.dataset.scheduleKey;
  clearTimeout(schedRefreshTimer);
  host.replaceChildren();
  // A reminder due right now has priority. Old missed items stay in Missed
  // and do not displace a future time. An ordered turn must be resolved
  // before the next one can have its own site.
  let current=null, future=null, missed=null;
  let delay=30000;
  for (const row of rows) {
    const {g,dueInstance,missedInstances,next}=row;
    if (dueInstance) {
      if (!current || dueInstance.when>current.slot.when) current={g,slot:dueInstance};
      delay=Math.min(delay,row.expiry-nowMs+1);
    }
    const late=missedInstances.at(-1);
    if (late && (!missed || late.when>missed.slot.when)) missed={g,slot:late};
    if (!next) continue;
    delay=Math.min(delay,Date.parse(next)-nowMs);
    if (future && next>=future.slot.when) continue;
    const slot=orderedReminder(g)?agendaSummary(g,now):collectReminderTimes(g,now,1,0).upcoming[0];
    if (slot && slot.when===next && !slot.blocked) future={g,slot};
  }
  const selected=current || future || missed;
  const pending=state.events.filter(e=>e.pendingLocation).length;
  host.hidden=!selected&&!pending;
  document.body.classList.toggle('sched-on',!host.hidden);
  if(pending){
    const place=document.createElement('button');
    place.type='button'; place.className='sched-place'; place.dataset.scheduleKey='placement';
    const label='Place markers · '+pending;
    place.setAttribute('aria-label',label);place.title=label;
    place.textContent=selected?String(pending):label;
    place.onclick=()=>openReminders({mode:'placement'});
    host.append(place);
    if(previous==='placement')place.focus({preventScroll:true});
  }
  if (!document.hidden && rows.length) schedRefreshTimer=setTimeout(refreshScheduleStrip,Math.max(50,delay));
  if (!selected) return;
  const {g,slot}=selected;
  const button=document.createElement('button');
  button.type='button';
  button.className='sched-next';
  button.dataset.scheduleKey=JSON.stringify([g.gid,g.rid,g.schedule.sid,slot.at]);
  const status=selected===current?'Due now':selected===missed?'Overdue':reminderRelative(slot.when,now);
  const name=groupById(g.gid)?.name || g.name;
  const time=localDay(new Date(slot.when))===localDay(new Date(now))?fmtTime(slot.when):reminderDisplayTime(slot.when,now);
  const part=(cls,text)=>{
    const node=document.createElement('span');
    node.className=cls;node.textContent=text;button.append(node);return node;
  };
  const label=part('sched-state',selected===future?'Next':status);
  if (selected===future) {
    const relative=document.createElement('span');
    relative.className='sched-relative';
    relative.textContent=status.slice(4);
    label.append(relative);
  }
  part('sched-owner',name);
  part('sched-clock',time);
  button.setAttribute('aria-label',[status,name,g.rid && g.name!==name && g.name,fmtFull(slot.when),'Review reminder'].filter(Boolean).join(' · '));
  button.onclick=()=>manageAgendaSlot(g,slot);
  host.prepend(button);
  if (button.dataset.scheduleKey===previous) button.focus({preventScroll:true});
}
