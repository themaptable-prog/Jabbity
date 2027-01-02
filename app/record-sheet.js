// One draft per saved record or scheduled occurrence. No model changes before Save.
'use strict';
const RecordSheet=(()=>{
 const e=reminderEl,b=reminderButton,field=reminderField;
 const parse=v=>{const iso=fromLocalInput(v);return iso&&toLocalInput(iso).slice(0,v.length)===v?iso:null;};
 const now=()=>new Date().toISOString();
 const label=g=>({apply:'Record application',observe:'Record observation',task:'Record completion',dose:'Record dose'})[g.use]||(g.type==='tally'?'Record amount':'Record dose');
 const person=()=>Vault.who?.name||Vault.storage.getItem('care.name')||'Me';
 let active;
 function close(){if(active){active.close();active.remove();active=null;window.dispatchEvent(new Event('jabbity:editor-closed'));}}
 function panel(title,g){
   close();
   const d=active=e('dialog','record-sheet'),scroll=e('div','record-body'),msg=e('div','record-feedback'),foot=e('footer');
   d.id='record-sheet';d.setAttribute('aria-label',title);msg.setAttribute('role','alert');
   const head=e('header');head.append(e('span','',person()+'  /  '+g.name),e('h2','',title));
   d.append(head,scroll,msg,foot);document.body.append(d);d.showModal();
   const snap=histSnap;
   function warn(text,...actions){msg.replaceChildren(e('p','',text),...actions);}
   function live(){
     if(active!==d||appLocked||groupById(g.gid)!==g||snap!==histSnap||!storeCurrent()){
       warn('Records changed. Close this form and reopen the item.');return false;
     }
     return true;
   }
   const section=name=>{const s=e('section');if(name)s.append(e('h3','',name));scroll.append(s);return s;};
   foot.append(b('Cancel',close));
   scroll.addEventListener('input',()=>msg.replaceChildren());
   scroll.addEventListener('click',()=>msg.replaceChildren(),true);
   d.oncancel=ev=>{ev.preventDefault();close();};
   return {d,scroll,foot,warn,live,section};
 }
 function choices(parent,title,list,pick,fn){
   const box=e('div','record-choice');box.setAttribute('role','group');box.setAttribute('aria-label',title);
   for(const [id,text] of list){
     const item=b(text,()=>{for(const n of box.children)n.setAttribute('aria-pressed',String(item===n));fn(id);});
     item.dataset.value=id;item.setAttribute('aria-pressed',String(id===pick));box.append(item);
   }
   parent.append(box);return box;
 }
 function dateInput(value){const n=e('input');n.type='datetime-local';n.step=1;n.value=toLocalInput(value);return n;}
 function noteInput(s,value=''){const n=e('textarea');n.rows=2;n.maxLength=1500;n.value=value;s.append(field('Notes (optional)',n));return n;}
 const format=t=>t?reminderDate(t):'No following reminder';
 function finish(v,place=false,refresh){
   close();renderAll();refresh?.();window.refreshCare?.();
   if(place&&v?.pendingLocation)placePendingRecord(v.eid);
   else {
     toastU(v?.pendingLocation?'Saved · Site still needed':'Saved');
     if(v){
       const t=$('toast'),view=b('View record',()=>{t.hidden=true;edit(v.eid);});
       view.className='toast-btn';t.append(view);
     }
   }
 }
 function create(r,g,initial='now',refresh,placeNow=false){
   const src=r?.g,sc=src?.schedule,slot=src?activityTarget(src,r.at):{},marker=slot.mid&&byId(slot.mid);
   if(src&&(!isActivityReminder(src)||r.blocked||reminderProblems(src)||changedReminderTarget(src,r.at)))return toast('Review this reminder before recording.');
   const {section,foot,warn,live}=panel(label(g),g);
   const scheduled=src&&(missedMedication(r,true)?.at||r.when);
   let mode=initial,shift=false,place=placeNow;
   const time=section('When did this happen?'),stamp=e('p','record-stamp'),input=dateInput(now());
   if(src)time.append(e('p','', 'Reminder · '+format(r.when)));
   const times=[['now','Now'],['custom','Another time']];
   if(scheduled&&Date.parse(scheduled)<=Date.now())times.unshift(['scheduled','On time']);
   choices(time,'Record time',times,mode,x=>{mode=x;update();});
   const custom=field('Actual date and time',input);time.append(custom,stamp);input.oninput=update;
   const amount=section('Details');let read;
   if(g.quantity){const usual=quantityOf(g,marker);if(usual)amount.append(e('small','','Usual amount · '+quantityText(usual)));}
   if(g.type==='tally'){
     const n=e('input','reply-amount');n.type='number';n.min=1;n.max=Jab.limits.TALLY_MAX;n.value=slot.amount||'';
     amount.append(field('Amount in '+slot.unit,n));read=()=>n.value&&n.validity.valid?{amount:n.valueAsNumber,unit:slot.unit}:null;
   }else read=reminderQuantityInput(amount,g,marker);
   if(marker)amount.append(e('p','',markerName(marker)));
   if(g.trackSite!==false&&['series','countdown'].includes(g.type))choices(amount,'Site',[[false,'Site later'],[true,'Place after saving']],place,x=>place=x);
   const notes=noteInput(amount);
   const future=section(src?'Following reminders':'Separate record'),preview=e('p'),reason=e('small');
   const control=src&&choices(future,'Timing',[[false,'Keep times'],[true,'Restart interval']],false,x=>{shift=x;update();});
   future.append(preview,reason);
   if(Vault.db?.grants.some(x=>x.respond&&!x.revoked&&x.person===Vault.who.id&&x.gid===g.gid))
     future.append(e('p','record-caution','Shared medication. Confirm who took or gave it before saving. Another device may have a pending reply.'));
   function actual(){return mode==='scheduled'?scheduled:mode==='now'?now():parse(input.value);}
   function update(){
     custom.hidden=mode!=='custom';const at=actual();
     stamp.textContent=at?'Record at '+format(at):'Choose a valid time';
     if(!src){preview.textContent='This will leave scheduled reminders unchanged.';return;}
     if(!at||Date.parse(at)>Date.now()){preview.textContent='Use a time up to now.';return;}
     const issue=recordTiming.shiftIssue(src,r,at,true);
     if(issue&&shift){shift=false;control.children[0].setAttribute('aria-pressed','true');control.children[1].setAttribute('aria-pressed','false');}
     control.children[1].disabled=!!issue;reason.textContent=issue||'Only the selected reminder will be completed.';
     const plan=recordTiming.draft(src,r,at,true,shift);
     const clock=plan&&sc.anchor==='rolling'?{...plan.next,startAt:shift?at:reminderClock(src).startAt}:plan?.next;
     const next=plan&&!plan.end&&collectReminderTimes(src,now(),1,0,null,false,clock).upcoming[0];
     preview.textContent=plan?'Next · '+format(next?.when):'This occurrence has changed. Review it again.';
   }
   function saveRecord(confirmed=false,use=null){
     if(!live())return;
     const at=actual(),opts=read();
     if(!at||Date.parse(at)>Date.now())return warn('Choose a valid time up to now.');
     if(!opts)return warn('Check the amount before saving.');
     if(src&&(sc!==liveReminder(src)?.schedule||!phoneOccurrenceRow(src,r.at,r.when)))return warn('This reminder has changed.');
     const candidates=state.events.filter(v=>v.gid===g.gid&&Math.abs(Date.parse(v.at)-Date.parse(at))<=15*60000);
     if(!confirmed&&candidates.length){
       const actions=[];
       if(src&&g.type==='series'&&!shift)for(const v of candidates.slice(-3)){
         if(!v.holdClock||state.responses.some(x=>x.eid===v.eid)||state.occurrences.some(x=>x.eid===v.eid))continue;
         const q=recordedQuantity(v,g);
         actions.push(b('Use existing · '+format(v.at)+(q?' · '+quantityText(q):''),()=>saveRecord(true,v)));
       }
       const last=candidates.at(-1);
       return warn('Possible duplicate · '+format(last.at)+'. '+(actions.length?'Use an existing entry unchanged or cancel to review. ':'')+'Save another only for a separate event.'+(shift?' This will also restart the interval.':''),...actions,b('Save another record',()=>saveRecord(true),'danger'));
     }
     if(!confirmed&&shift)return warn('Future reminders will restart from this record. Continue?',b('Confirm restart',()=>saveRecord(true)));
     const plan=src&&recordTiming.draft(src,r,use?.at||at,true,shift);
     if(src&&!plan)return warn('This turn or schedule changed. Reopen the reminder.');
     const commit=beginMapActivity(g);
     let v=use;
     const old=use&&{...use};
     if(!use){
       const extra=!src&&reminderSources([g]).some(isActivityReminder);
       const t=applyActivity(src||{...g,schedule:g.schedule||{}},'actioned',{...opts,activityAt:at,at:r?.at,extraRecord:extra,holdClock:extra,note:notes.value.trim(),recordedBy:person()});
       if(!t)return warn('Check the site, quantity and current turn.');
       v=state.events.find(x=>x.eid===t.eid);
     }
     if(plan)recordTiming.apply(plan,v);
     if(!commit(()=>{if(use){for(const k of Object.keys(use))delete use[k];Object.assign(use,old);}}))return warn('Storage error. Nothing saved.');
     finish(v,place,refresh);
   }
   foot.append(b('Save record',()=>saveRecord(),'primary record-save'));update();
 }
 // Delayed undo may only reopen the selected fixed occurrence. It never
 // replays an old app snapshot or removes an unrelated record.
 function canReopenReply(r){
   if(!r?.eid||r.kind!=='actioned'||!state.responses.includes(r)||appLocked||
      !RecentReplies.read().some(x=>x.r===r&&x.activity))return false;
   const v=state.events.find(x=>x.eid===r.eid),g=groupById(r.gid);
   if(!v||v.gid!==r.gid||g?.type!=='series'||v.mid!==NO_MARKER_ID||v.corrections||v.note||
      ['both','shift'].includes(v.timing)||state.responses.some(x=>x!==r&&x.eid===v.eid)||
      state.groups.some(m=>m.followUps.some(f=>f.eid===v.eid))||
      Vault.db?.grants.some(x=>x.person===Vault.who.id&&x.gid===r.gid)||
      Vault.db?.reports.some(x=>x.applied===r.id))return false;
   const src=reminderSources([g]).find(s=>sameReminderSource(s,r));
   return !!(src&&isActivityReminder(src)&&src.schedule.anchor!=='rolling'&&!scheduleStopped(src)&&
     src.schedule.changes.some(x=>x.at===r.at&&x.kind==='actioned'));
 }
 function edit(id,undoReply=null){
   const v=state.events.find(x=>x.eid===id),g=v&&groupById(v.gid);
   if(!g)return toast('Record unavailable.');
   const {section,foot,warn,live}=panel('Edit record',g);
   const r=state.responses.find(x=>x.eid===id&&x.kind==='actioned');
   const src=r&&reminderSources([g]).find(s=>sameReminderSource(s,r));
   const s=section('Record details'),when=dateInput(v.at),old=when.value;
   if(r)s.append(e('p','','Scheduled · '+format(r.at)+(r.when!==r.at?' · Alert '+format(r.when):'')));
   s.append(field('Actual date and time',when),e('small','','Saved '+format(v.created)+(v.recordedBy?' · '+v.recordedBy:'')));
   const q=recordedQuantity(v,g),unit=q?q.unit:(g.quantity?.unit??null);
   const amount=e('input');amount.inputMode='decimal';amount.value=q?.value??'';
   s.append(field('Amount'+(unit?' in '+unit:'')+(g.type==='tally'?'':' · blank if unknown'),amount));
   const note=noteInput(s,v.note);
   function follow(run){
     const open=()=>{close();run();};
     if(old!==when.value||note.value!==(v.note||'')||amount.value!==String(q?.value??''))
       return warn('You have unsaved changes. Save first or discard them to continue.',b('Discard changes',open,'danger'));
     open();
   }
   const history=section('Linked details');
   if(v.pendingLocation)history.append(b('Record site',()=>follow(()=>placePendingRecord(id))));
   else if(v.mid&&v.mid!==NO_MARKER_ID&&byId(v.mid))history.append(b('View site · '+markerName(byId(v.mid)),()=>follow(()=>openModal(v.mid))));
   if(r)history.append(b('View reminder',()=>follow(()=>openReminders({mode:'history',responseId:r.id}))));
   history.append(b('Medication details',()=>follow(()=>showGroupDetails(g.gid))));
   if(v.corrections)history.append(e('p','corrections',v.corrections));
   function valid(){return live()&&state.events.includes(v);}
   function write(confirmed=false){
     if(!valid())return;
     const at=old===when.value?v.at:parse(when.value);
     if(!at||Date.parse(at)>Date.now())return warn('Choose an actual time up to now.');
     const value=quantityValue(amount.value);
     if(((amount.value.trim()&&value===null)||(g.type==='tally'&&(!Number.isInteger(value)||value<1||value>Jab.limits.TALLY_MAX))))return warn('Check the amount.');
     const nextNote=note.value.trim();
     if(at===v.at&&value===(q?.value??null)&&nextNote===(v.note||''))return close();
     const conflict=at!==v.at&&state.events.some(x=>x!==v&&x.gid===g.gid&&Math.abs(Date.parse(x.at)-Date.parse(at))<900000);
     const rolling=at!==v.at&&reminderSources([g]).some(x=>x.schedule.anchor==='rolling')&&!v.holdClock;
     if(!confirmed&&(conflict||rolling))return warn((conflict?'Another record is near that time. ':'')+(rolling?'Changing the latest time can move the next rolling reminder. ':''),b('Confirm correction',()=>write(true)));
     const after=value===null?'unknown':quantityText({value,unit});
     const audit=[v.corrections,format(now())+' · '+person()+'\n'+format(v.at)+' ('+v.at+') → '+format(at)+' ('+at+')'+((q||value!==null)?' · '+(q?quantityText(q):'unknown')+' → '+after:'')+(nextNote!==(v.note||'')?'\nNotes · '+(v.note||'—')+' → '+(nextNote||'—'):'')].filter(Boolean).join('\n\n');
     if(audit.length>64000)return warn('Correction history is full. Export your records before continuing.');
     const previous=JSON.parse(JSON.stringify(state));
     if(!setEventTime(v,at))return warn('Time could not be updated.');
     if(g.type==='tally')v.amount=value;else if(value===null)delete v.quantity;else v.quantity={value,unit};
     if(nextNote)v.note=nextNote;else delete v.note;
     v.corrections=audit;
     if(!save({transactional:true})){state=previous;invalidateSlots();return warn('Storage error. Close and retry.');}
     finish(v);
   }
   function erase(reopen){
     if(!valid())return;
     const before=JSON.parse(JSON.stringify(state));
     if(reopen){
       const prior=state.responses.filter(x=>x!==r&&x.at===r.at&&sameReminderSource(src,x)&&x.to).sort((x,y)=>y.changedAt.localeCompare(x.changedAt))[0];
       src.schedule.changes=src.schedule.changes.filter(x=>x.at!==r.at);
       if(prior)src.schedule.changes.push({at:r.at,kind:prior.kind,to:prior.to,changedAt:prior.changedAt});
       state.responses=state.responses.filter(x=>x!==r);
       state.occurrences=state.occurrences.filter(x=>x.eid!==id);
       invalidateSlots();
       if(!phoneOccurrenceRow(src,r.at,prior?.to||r.at)){state=before;invalidateSlots();return warn('Cannot reopen this schedule. No changes were saved.');}
     }
     removeEvents(x=>x.eid===id);
     if(!save({transactional:true})){state=before;invalidateSlots();return warn('Storage error. Nothing deleted.');}
     finish();
   }
   history.append(b('Delete record',()=>{
     const again=reopen=>warn('Delete '+g.name+' at '+format(v.at)+'? '+(reopen?'The reminder will reopen.':'Existing schedule decisions are retained.'),b('Confirm delete',()=>erase(reopen),'danger'));
     const reopen=src&&g.type==='series'&&src.schedule.anchor!=='rolling'&&!['both','shift'].includes(v.timing)&&src.schedule.changes.some(x=>x.at===r.at&&x.kind==='actioned')&&!Vault.db?.reports.some(x=>x.applied===r.id);
     warn('Delete just this record? Linked follow-ups will lose their record link. Course and rotation progress are retained.',b(r?'Keep answered':'Continue',()=>again(false)),...(reopen?[b('Reopen reminder',()=>again(true))]:[]));
   },'danger'));
   if(undoReply&&undoReply===r&&canReopenReply(r)){
     warn('Remove the record for '+g.name+' at '+format(v.at)+' and reopen its reminder for '+format(r.when)+'? This only changes the record in Jabbity.',
       b('Undo and reopen reminder',()=>{
         if(!canReopenReply(r)||!valid())return warn('The record changed. Check History first.');
         if(old!==when.value||note.value!==(v.note||'')||amount.value!==String(q?.value??''))return warn('Close your edits before undoing a reply.');
         erase(true);
       },'danger'));
   }
   foot.append(b('Save changes',()=>write(),'primary'));
 }
 window.closeRecordSheet=close;
 return {create,edit,canReopenReply,close,label,open:()=>!!active};
})();
