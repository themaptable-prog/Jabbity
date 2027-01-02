/* Native phone alert content and addresses. An occurrence is the source and
   original slot, while its effective time can change without changing its ID. */
'use strict';
function phoneOccurrenceKey(g,row) {
  return JSON.stringify([g.gid,g.rid||null,g.schedule.sid||null,row.at]);
}
function phoneOccurrenceSource(key) {
  try {
    const [gid,rid,sid,at]=JSON.parse(key);
    if (typeof gid!=='string' || !at) return null;
    const g=reminderSources().find(s=>s.gid===gid && (s.rid||null)===rid && (s.schedule.sid||null)===sid);
    return g ? {g,at} : null;
  } catch (_) {return null;}
}
// Resolve by original time even if two exceptions land at the same instant.
// Test against today's rolling window too so past rolling projections cannot
// reappear as actions after a later time or completion has replaced them.
function phoneOccurrenceRow(g,at,when) {
  const iso=scheduleISO(when);
  if (!iso || scheduleStopped(g)) return null;
  const count=1+g.schedule.changes.filter(c=>scheduleISO(c.to)===iso).length;
  const row=collectReminderTimes(g,iso,0,count).due.find(r=>r.at===at && r.when===iso);
  if (!row) return null;
  const now=new Date().toISOString();
  if (g.schedule.anchor==='rolling' && Date.parse(iso)<=Date.parse(now) &&
      !collectReminderTimes(g,now,0,60).due.some(r=>r.at===at && r.when===iso)) return null;
  return row;
}
function phoneAlertDescription(g,row) {
  const owner=reminderOwner(g), activity=isActivityReminder(g), type=owner?.type;
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
  const record=g.eid && state.events.find(e=>e.eid===g.eid && e.gid===g.gid);
  const target=activity && !row.blocked ? activityTarget(g,row.at) : {};
  const mid=activity ? target.mid : g.mid || record?.mid;
  const marker=mid && byId(mid);
  const problem=reminderProblems(g);
  let action, label='', amount='Not applicable';
  if (!activity) {
    action=g.eid?'Review record':g.mid?'Review marker':'Review medication';
    if (record) {
      label=(marker && !marker.archived ? markerName(marker) : record.deadCopy?.name || 'Record')+' · '+fmtFull(record.at);
      const q=recordedQuantity(record,owner);
      amount=q ? quantityText(q) : 'Not recorded';
    } else if (marker) label=markerName(marker);
  } else {
    action=({series:'Record activity',circuit:'Record circuit site',countdown:'Record countdown step',tally:'Record tally amount'})[type] || 'Record activity';
    if (row.blocked) {
      label='Earlier turn pending';
      amount='Confirm after earlier turn';
    } else {
      if (marker) label=markerName(marker);
      if (type==='circuit' && target.pos) label=[label,'Site '+target.pos+' · Lap '+target.lap].filter(Boolean).join(' · ');
      if (type==='countdown') label='Step '+target.step+' of '+owner.start+' · Location to place';
      if (type==='series'&&owner.trackSite!==false) label='Location to place';
      if(owner.trackSite===false&&type==='countdown')label='Step '+target.step+' of '+owner.start;
      if(owner.use)action=({dose:'Take dose',apply:'Apply',observe:'Record observation',task:'Complete'})[owner.use];
      if (type==='tally') amount=g.schedule.amountMode==='ask' ? 'Enter amount in '+tallyUnit(owner) :
        target.amount==null ? 'Confirm amount in '+tallyUnit(owner) : String(target.amount)+' '+target.unit;
      else if (owner.quantity) {
        const q=quantityOf(owner,marker);
        amount=needsQuantityPrompt(owner,marker) ? (owner.quantity.unit?'Confirm in '+owner.quantity.unit:'Confirm amount')+(q?' · Suggested '+quantityText(q):'') : quantityText(q);
      } else amount='No amount configured';
    }
  }
  const linked=activity && (g.mid || record?.mid) && byId(g.mid || record.mid);
  const linkedLabel=linked && linked.id!==mid ? 'Linked to '+markerName(linked) : '';
  const labels=[g.rid && g.name,label,linkedLabel].filter(Boolean).map(clean);
  const title=clean(owner?.name || g.name || 'Jabbity');
  const delay=nextSnooze(g,row.at);
  const compact=amount==='Not applicable'||amount==='No amount configured'?'':' · '+amount;
  const lines=[action+compact+' · '+fmtTime(row.when),'Label · '+(labels.join(' · ') || 'Whole medication'),'Amount · '+amount,'Due · '+fmtFull(row.when)];
  if (row.at!==row.when) lines.push('Originally · '+fmtFull(row.at));
  if (owner?.use)lines[1]='Label · '+(labels.join(' · ')||title);
  if (problem) lines.push(problem);
  else if(!row.blocked)lines.push(delay?'Snooze · '+delay+' min':'Choose a snooze time');
  return {title,body:lines.join('\n'),kind:activity?(owner.use||type):'review'};
}
// Keep tap and action PendingIntent request codes distinct as well as the
// notification IDs. The plugin adds Java action-ID hashes to the ID. For
// complete/snooze/skip/open their residues mod 32 differ from each other and
// the tap (zero). Allocate within this namespace and resolve hash collisions.
function phoneNotificationId(key,used) {
  let hash=2166136261;
  for (let i=0;i<key.length;i++) hash=Math.imul(hash^key.charCodeAt(i),16777619)>>>0;
  let id=(1+(hash%60000000))*32;
  while (used.has(id) && used.get(id)!==key) id=id>=1920000000?32:id+32;
  used.set(id,key);
  return id;
}

// Opaque local addresses. A changed turn is never silently retargeted.
const sharedTurnToken=(item,t)=>'shared-'+Vault.fingerprint(item.from+item.grant+t.stamp);
const sharedViewToken=item=>'view-'+Vault.fingerprint(JSON.stringify([item.from,item.grant,item.rev]));
const sharedReportToken=r=>'report-'+Vault.fingerprint(JSON.stringify([r.from,r.key,r.sentTo,r.result]));
