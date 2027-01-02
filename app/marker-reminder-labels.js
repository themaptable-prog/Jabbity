/* Calculated marker timing is a read-only projection of the existing
   occurrence engine, independent of recorded timestamps and their visibility. */
'use strict';
function markerReminderTarget(source,row) {
  if (!source || !row || row.blocked || reminderProblems(source)) return null;
  const record=source.eid && state.events.find(e=>e.eid===source.eid);
  const activity=isActivityReminder(source);
  if (activity && changedReminderTarget(source,row.at)) return null;
  const mid=activity? activityTarget(source,row.at).mid : record?.mid || source.mid;
  const marker=mid && byId(mid);
  return marker && marker.gid===source.gid && !marker.archived ? marker : null;
}
const markerReminderIndexes=new WeakMap();
function markerReminderIndex(now=new Date().toISOString(),groups=state.groups) {
  const buckets=()=>({byMarker:new Map(),byGroup:new Map(),byGroupAny:new Map()});
  const actionable=buckets(),future=buckets(),turns=new Map();
  // Compare priority before date: an ancient missed reminder must not
  // displace a valid future time from another source in the same group.
  const put=(map,key,candidate)=>{
    if (!key) return;
    const old=map.get(key);
    if (!old || candidate.priority<old.priority || (candidate.priority===old.priority &&
        (candidate.priority===1?candidate.slot.when<old.slot.when:candidate.slot.when>old.slot.when))) map.set(key,candidate);
  };
  for (const source of reminderSources(groups)) {
    if (reminderProblems(source) || scheduleStopped(source)) continue;
    if (orderedReminder(source) && !turns.has(source.gid)) turns.set(source.gid,activeReminderStep(source,now));
    const timing=reminderTiming(source,now,turns.get(source.gid));
    for (const [bucket,slot,priority] of [[actionable,timing.actionable,timing.priority],[future,timing.upcoming,1]]) {
      if (!slot || slot.blocked) continue;
      const candidate={source,slot,priority};
      if (isActivityReminder(source)) put(bucket.byGroup,source.gid,candidate);
      put(bucket.byGroupAny,source.gid,candidate);
      put(bucket.byMarker,markerReminderTarget(source,slot)?.id,candidate);
    }
  }
  return {actionable,future,now};
}
function markerReminderCandidates(e,ix,now=new Date().toISOString()) {
  let cache=ix && markerReminderIndexes.get(ix);
  // One clock and one lazy index per visible group, per paint. A large
  // hidden group must not slow down gestures on a different group.
  if (!cache || cache.now!==now) {
    cache={now,groups:new Map()};
    if (ix) markerReminderIndexes.set(ix,cache);
  }
  if (!cache.groups.has(e.gid)) {
    const group=groupOf(e);
    cache.groups.set(e.gid,markerReminderIndex(now,group?[group]:[]));
  }
  return cache.groups.get(e.gid);
}
function markerReminderChoice(e,anno,index) {
  if (e.archived) return null;
  const bucket=anno.nextBasis==='future'?index.future:index.actionable;
  const scope=anno.nextScope || 'auto';
  const specific=bucket.byMarker.get(e.id);
  const group=bucket.byGroup.get(e.gid);
  if (scope==='group') return group && {...group,scope:'group'};
  if (scope==='groupAny') {
    const any=bucket.byGroupAny.get(e.gid);
    return any && {...any,scope:'group'};
  }
  if (specific) return {...specific,scope:'marker'};
  // A Series/Countdown creates the next record at a new site. Label this
  // explicitly as group activity; never pretend it has an existing site.
  if (scope==='auto' && ['series','countdown'].includes(groupOf(e)?.type))
    return group && {...group,scope:'group'};
  return null;
}
function markerReminderLines(e,anno,ix,now=new Date().toISOString()) {
  let choice;
  if (e[sampleContext]) {
    const context=e[sampleContext],scope=anno.nextScope||'auto';
    if (scope==='group'||scope==='groupAny'||(scope==='auto'&&['series','countdown'].includes(context.group.type)))
      choice={scope:'group',slot:{when:new Date(Date.parse(now)+95*60000).toISOString()}};
    else if(context.group.type!=='circuit'||context.next)
      choice={scope:'marker',slot:{when:new Date(Date.parse(now)+95*60000).toISOString()}};
  } else choice=markerReminderChoice(e,anno,markerReminderCandidates(e,ix,now));
  const prefix=choice?.scope==='group'||(!choice&&['group','groupAny'].includes(anno.nextScope))?'Medication · ':'';
  if (!choice) return [prefix+'Next —'];
  const when=choice.slot.when;
  const relative=reminderRelative(when,now);
  const absolute='Due '+reminderDisplayTime(when,now);
  const val=anno.next==='date'?'Due '+reminderDisplayDate(when,now):anno.next==='time'?'Due '+fmtTime(when):anno.next==='dateTime'?absolute:relative;
  return anno.next==='both'?[prefix+relative,absolute]:[prefix+val];
}

// The marker details page always shows the computed answer, including when
// the current style chooses not to print it on the body. Group activity is
// explicitly distinguished from a reminder tied to this marker/record.
function renderMarkerTiming(id,now=new Date().toISOString()) {
  const host=$('f-marker-timing'), marker=byId(id);
  if (!host) return;
  if (!marker || marker.archived) {host.hidden=true;return;}
  host.hidden=false;
  const owner=groupOf(marker),index=markerReminderIndex(now,owner?[owner]:[]),rows=[];
  const own=markerReminderChoice(marker,{nextScope:'marker'},index);
  const group=markerReminderChoice(marker,{nextScope:'group'},index);
  rows.push(['This marker',own]);
  if (group && (!own || group.source.schedule!==own.source.schedule || group.slot.at!==own.slot.at)) rows.push(['Medication activity',group]);
  else if (!group && ['series','countdown'].includes(groupOf(marker)?.type)) rows.push(['Medication activity',null]);
  // Refresh labels without replacing focused buttons or other modal fields.
  const key=JSON.stringify([marker.id,rows.map(([label,r])=>[label,r?.source.rid||null,r?.source.schedule.sid,r?.slot.at,r?.slot.when])]);
  if (host.dataset.key!==key) {
    host.dataset.key=key;host.replaceChildren();
    const title=document.createElement('h4');title.textContent='Calculated reminder times';host.append(title);
    for(const [label,r] of rows) {
      const line=document.createElement(r?'button':'div');line.className='marker-timing-row'+(r?' btn':'');
      const name=document.createElement('strong');name.textContent=label;
      const time=document.createElement('span');time.className='marker-timing-value';
      line.append(name,time);
      if (r) line.type='button';
      host.append(line);
    }
  }
  rows.forEach(([label,r],i)=>{
    const node=host.querySelectorAll('.marker-timing-value')[i];
    if (r && node) node.parentElement.onclick=()=>{
      if (dismissModal()) manageAgendaSlot(r.source,r.slot);
    };
    if (node) node.textContent=r?reminderRelative(r.slot.when,now)+'\n'+reminderDisplayTime(r.slot.when,now):'No known next reminder';
  });
}
// Update the visible live views; historical exports/replay remain records.
let markerReminderRefresh;
function refreshMarkerReminderLabels() {
  clearTimeout(markerReminderRefresh);
  if (!document.hidden && !appLocked) {
    if (!views.body.hidden && state.rules.some(r=>r.anno?.next && r.anno.next!=='none') &&
        !replay.on && !movingId && !pendingPlacement && !sizing) renderStage();
    if (modalId && !$('modal-overlay').hidden) renderMarkerTiming(modalId);
  }
  if (!document.hidden) markerReminderRefresh=setTimeout(refreshMarkerReminderLabels,15000);
}
window.addEventListener('jabbity:ready',()=>{markerReminderRefresh=setTimeout(refreshMarkerReminderLabels,15000);});
document.addEventListener('visibilitychange',refreshMarkerReminderLabels);
