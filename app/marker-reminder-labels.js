/* Next-time annotations use the same actionable occurrence as the agenda.
   Never predict a specific Circuit site after an unresolved turn. */
'use strict';
function markerReminderTarget(source,row) {
  if (!source || !row || row.blocked || reminderProblems(source)) return null;
  const record=source.eid && state.events.find(e=>e.eid===source.eid);
  const activity=isActivityReminder(source);
  if (activity && changedReminderTarget(source,row.at)) return null;
  const mid=activity? activityTarget(source,row.at).mid : source.mid || record?.mid;
  const marker=mid && byId(mid);
  return marker && marker.gid===source.gid && !marker.archived ? marker : null;
}
const markerReminderIndexes=new WeakMap();
function markerReminderIndex(now) {
  const byMarker=new Map(), byGroup=new Map();
  const put=(map,key,row)=>{if (key && (!map.has(key) || row.when<map.get(key).when)) map.set(key,row);};
  const sources=reminderSources();
  for (const source of sources) {
    const row=agendaSummary(source,now);
    if (!row || row.blocked || reminderProblems(source)) continue;
    if (isActivityReminder(source)) put(byGroup,source.gid,row);
    put(byMarker,markerReminderTarget(source,row)?.id,row);
  }
  return {byMarker,byGroup,now};
}
function markerReminderLines(e,anno,ix,now=new Date().toISOString()) {
  let row;
  if (e[sampleContext]) row={when:new Date(Date.parse(now)+95*60000).toISOString()};
  else {
    // Index lasts only for this paint; use a new index when time has moved.
    let index=ix && markerReminderIndexes.get(ix);
    if (!index || index.now.slice(0,16)!==now.slice(0,16)) {
      index=markerReminderIndex(now);
      if (ix) markerReminderIndexes.set(ix,index);
    }
    row=anno.nextScope==='group'?index.byGroup.get(e.gid):index.byMarker.get(e.id);
  }
  const prefix=anno.nextScope==='group'?'Group · ':'';
  if (!row) return [prefix+'Next —'];
  const delta=Date.parse(row.when)-Date.parse(now);
  const relative=delta>0?'Next in '+spanText(delta):delta>=-60000?'Due now':'Overdue '+spanText(-delta);
  const absolute='Due '+fmtShort(row.when);
  return anno.next==='both'?[prefix+relative,absolute]:[prefix+(anno.next==='dateTime'?absolute:relative)];
}
// Update the body while it is visible without redrawing on every second.
let markerReminderRefresh;
function refreshMarkerReminderLabels() {
  clearTimeout(markerReminderRefresh);
  if (!document.hidden && !views.body.hidden && !appLocked &&
      state.rules.some(r=>r.anno?.next && r.anno.next!=='none')) {
    if (!replay.on && !movingId && !pendingPlacement && !sizing) renderStage();
  }
  if (!document.hidden) markerReminderRefresh=setTimeout(refreshMarkerReminderLabels,15000);
}
window.addEventListener('jabbity:ready',()=>{markerReminderRefresh=setTimeout(refreshMarkerReminderLabels,15000);});
document.addEventListener('visibilitychange',refreshMarkerReminderLabels);
