/* This is a summary only. Scheduling on the device still queues the full
   alert horizon, including independent reminders at the same instant. */
'use strict';

// Return the actionable turn even if a snooze moved it beyond a projection.
// A blocked turn is never a promise that a particular marker is next.
function agendaSummary(source,now=new Date().toISOString(),turn=undefined) {
  if (scheduleStopped(source)) return null;
  if (orderedReminder(source)) {
    const active=turn===undefined?activeReminderStep(source,now):turn;
    if (!active || !sameReminderTurn(source,active.at,active)) return null;
    const {g,...slot}=active;
    return slot;
  }
  const times=collectReminderTimes(source,now,1,1);
  return times.due[0] || times.upcoming[0] || null;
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
  // A reminder due right now has priority. Old missed items stay in Due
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
  host.hidden=!selected;
  document.body.classList.toggle('sched-on',!!selected);
  if (!document.hidden && rows.length) schedRefreshTimer=setTimeout(refreshScheduleStrip,Math.max(50,delay));
  if (!selected) return;
  const {g,slot}=selected;
  const button=document.createElement('button');
  button.type='button';
  button.className='sched-next';
  button.dataset.scheduleKey=JSON.stringify([g.gid,g.rid,g.schedule.sid,slot.at]);
  const status=selected===current?'Due now':selected===missed?'Overdue':'Next in '+spanText(Date.parse(slot.when)-nowMs);
  const name=groupById(g.gid)?.name || g.name;
  const time=localDay(new Date(slot.when))===localDay(new Date(now))?fmtTime(slot.when):fmtShort(slot.when);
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
  host.append(button);
  if (button.dataset.scheduleKey===previous) button.focus({preventScroll:true});
}
