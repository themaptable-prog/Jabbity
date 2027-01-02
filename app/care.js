'use strict';
(()=>{
 const nowISO=()=>new Date().toISOString();
 const V=Vault,db=V.db,who=V.who,root=views.care,main=$('app-main');
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(label,run,cls='')=>{const b=el('button',label,'btn '+cls);b.type='button';b.onclick=run;return b;};
 function layout(on){V.storage.setItem('layout',on?'classic':'today');location.reload();}
 if(classicLayout){
   $('people-data').after(btn('Use Today layout',()=>layout(false)));return;
 }
 const pendingEdits=()=>root.querySelector('form[data-dirty="1"]');
 const positions=new Map();
 let returnScroll=0;
 function protectEdits(run){
   if(!pendingEdits())return run();
   confirmBox('Discard unsaved medication edits?','Discard changes').then(v=>{if(v==='yes'&&!appLocked){const form=pendingEdits();if(form)delete form.dataset.dirty;run();}});
 }
 window.careDirty=()=>!!pendingEdits()&&!root.hidden;
 const rows=(...nodes)=>{const n=el('div',null,'care-row');n.append(...nodes);return n;};
 const detail=t=>el('span',t,'care-note');
 const section=(name,parent=root)=>{const s=el('section',null,'care-section');if(name)s.append(el('h3',name));parent.append(s);return s;};
 function tile(host,label,sub,run,style=''){
   const n=el('article',null,'care-card '+style),b=btn('',run,'care-link');
   const t=el('span');t.append(el('strong',label));if(sub)t.append(detail(sub));b.append(t,el('span','›','care-chevron'));n.append(b);host.append(n);return n;
 }
 const day=t=>toLocalInput(t).slice(0,10);
 const recent=()=>[...state.events].sort((a,b)=>b.at.localeCompare(a.at));
 const at=t=>day(t)===day(nowISO())?fmtTime(t):reminderDisplayTime(t);
 const titleOf=g=>({dose:'Take dose',apply:'Applied',observe:'Record',task:'Complete'})[g.use]||'Complete';
 const preference=key=>{try{return V.storage.getItem(key);}catch{return null;}};
 const person=()=>who?.name||preference('care.name')||'Me';
 const familyList=()=>who?.child?[]:db?.families.filter(f=>f.roles[who.id])||[];
 const isPlaceholder=g=>g.name==='Site'&&!g.use&&!g.schedule&&!g.notes&&!g.quantity&&!g.followUps.length&&!state.events.some(v=>v.gid===g.gid)&&!state.entries.some(v=>v.gid===g.gid);
 const meds=()=>state.groups.filter(g=>!isPlaceholder(g));
 const destinations=['Today','Schedule','Medications','History','More'];
 const icons=['M3 10 12 3l9 7v11h-6v-7H9v7H3Z','M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 5h3','M4 12l8-8a5.65 5.65 0 0 1 8 8l-8 8a5.65 5.65 0 0 1-8-8Zm4-4 8 8','M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v6l4 2','M4 6h16M4 12h16M4 18h16'];
 let repliesExpanded=false;
 let page='Today',family='',limit=6,selectedDay=day(nowISO()),editing=false,query='',managed=null;
 const header=el('header',null,'care-head'),nav=el('nav',null,'care-nav');
 nav.setAttribute('aria-label','Main navigation');
 const icon=d=>{const s=svgEl('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});s.append(svgEl('path',{d}));return s;};
 const personBtn=btn('',()=>protectEdits(()=>window.carePeople('switch')),'care-person');
 const map=btn('Body',()=>protectEdits(()=>showView('body')),'care-body');map.prepend(icon('M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M4 10l8 2 8-2m-8 2v4m-4 6 4-6 4 6'));
 const brand=btn('',()=>go('Today'),'care-logo');brand.append(document.querySelector('.app-logo').cloneNode(true));brand.setAttribute('aria-label','Jabbity Today');
 header.append(brand,personBtn,map);
 for(const [i,name] of destinations.entries()){const b=btn('',()=>go(name));b.append(icon(icons[i]),el('span',name));nav.append(b);}
 document.body.classList.add('care-mode');$('app-header').after(header);main.after(nav);
 new ResizeObserver(()=>document.body.style.setProperty('--care-nav-h',nav.offsetHeight+'px')).observe(nav);
 function highlight(name){
   [...nav.children].forEach((b,i)=>b.setAttribute('aria-current',destinations[i]===name?'page':'false'));
   const status=Profiles.status();
   personBtn.textContent=(family&&name==='Today'?familyList().find(x=>x.id===family)?.name||person():person())+(status?' · '+status:'')+' ▾';
   personBtn.title=status?('Online · '+status):'Choose a person';
 }
 function go(name,keep=false){
   if(appLocked)return;
   if(pendingEdits())return protectEdits(()=>go(name,keep));
   if(!editing&&!root.hidden)positions.set(page,{limit,y:main.scrollTop,query,selectedDay});
   const old=positions.get(name);
   returnScroll=old?.y||0;
   if(!keep){limit=old?.limit||6;query=old?.query||'';managed=null;selectedDay=old?.selectedDay||day(nowISO());}
   editing=false;page=name;showView('care');paint();main.scrollTop=returnScroll;
 }
 function paint(){
   if(appLocked||root.hidden||editing)return;
   highlight(page);root.replaceChildren();
   const heading=rows(el('h2',page));heading.classList.add('care-heading');root.append(heading);
   if(page==='Today')today(heading);
   if(page==='Schedule')schedule(heading);
   if(page==='Medications')medications(heading);
   if(page==='History')history(heading);
   if(page==='More')more();
 }
 function queue(now=nowISO(),depth=limit+1){
   const due=[],missed=[],next=[];let more=false;
   for(const g of reminderSources()){
     const times=collectReminderTimes(g,now,1,depth);
     if(times.due.length>=depth&&times.due.some(r=>!r.blocked)&&!orderedReminder(g))more=true;
     for(const r of times.due)if(!r.blocked)(r.expiry<Date.parse(now)&&g.schedule.anchor!=='rolling'?missed:due).push({...r,g});
     for(const r of times.upcoming)if(!r.blocked)next.push({...r,g});
   }
   const sort=(a,b)=>a.when.localeCompare(b.when);
   return {more,due:due.sort(sort),missed:missed.sort((a,b)=>sort(b,a)),next:next.sort(sort),review:reviewItems()};
 }
 function openSlot(r){
   const early=Date.parse(r.when)>Date.now();
   openReminders({gid:r.g.gid,sourceId:r.g.rid||'primary',mode:early?'upcoming':r.expiry<Date.now()&&r.g.schedule.anchor!=='rolling'?'missed':'due',when:Date.parse(r.when),manageAt:r.at});
 }
 function slot(host,r,type){
   const {g}=r,m=reminderOwner(g),activity=isActivityReminder(g),target=activity?activityTarget(g,r.at):{},marker=target.mid&&byId(target.mid);
   const q=quantityOf(m,marker);
   const text=[at(r.when),r.kind==='snoozed'?'Snoozed':null,type==='missed'?'No response recorded':type==='due'?'Due now':reminderRelative(r.when),g.rid?g.name:null,
     marker?markerName(marker):null,activity&&q?quantityText(q):null].filter(Boolean).join(' · ');
   const sc=g.schedule,card=tile(host,m.name,text,()=>openSlot(r),type);
   if(type==='future')return;
   const delay=nextSnooze(g,r.at),options={when:r.when,mid:target.mid,step:target.step,pos:target.pos,lap:target.lap,quantityRule:reminderQuantityRule(m,marker)};
   async function reply(kind){
     if(kind==='actioned'&&activity){
       if(reminderProblems(g)||changedReminderTarget(g,r.at))return openSlot(r);
       return RecordSheet.create(r,m);
     }
     if(kind==='actioned'&&type==='missed')return openSlot(r);
     if(kind==='actioned'&&db?.grants.some(x=>!x.revoked&&x.respond&&x.person===who.id)&&!await confirmBox('Check whether someone else has already recorded this event. Record it for '+person()+' now?',titleOf(m)))return;
     if(kind==='ignored'&&!await confirmBox('Skip '+m.name+' for '+reminderDate(r.when)+' only?','Skip this time'))return;
     const to=kind==='snoozed'?new Date(Date.now()+delay*60000).toISOString():null;
     if(to&&collectReminderTimes(g,nowISO(),1,0).upcoming.some(v=>v.when<=to)&&!await confirmBox('Another reminder comes first. Both will stay scheduled.','Snooze this one'))return;
     if(liveReminder(g)?.schedule!==sc||!phoneOccurrenceRow(g,r.at,r.when)){paint();return toast('Reminder changed. Check again.');}
     if(answerReminder(g,r.at,kind,to,options))paint();
   }
   const choice=type==='missed'&&missedMedication(r);
   const actions=rows(),quick=type==='due'&&quickReminderAction(r,card,paint);
   if(quick){
     actions.append(quick,btn('Time or amount',()=>reply('actioned')));
   }else actions.append(btn(activity?RecordSheet.label(m):'Reviewed',()=>reply('actioned'),'primary'));
   if(choice&&!reminderProblems(g)&&!changedReminderTarget(g,r.at))actions.append(btn(choice.label,()=>RecordSheet.create(r,m,'scheduled'),'taken-on-time'));
   if(type==='missed')actions.append(btn('Review',()=>openSlot(r)));
   if(delay)actions.append(btn('Snooze '+reminderDuration(delay),()=>reply('snoozed')));
   actions.append(btn('Skip',()=>reply('ignored')));card.append(actions);
 }
 function familyPage(f){
   const list=section(f.name);
   for(const p of db.people.filter(p=>f.roles[p.id])){
     try{
       const summary=Profiles.read(p,()=>{
         if(state.settings.lock&&p.id!==who.id)return 'Open this person to view protected records';
         const {missed,due,next,review}=queue(nowISO(),101);
         return [missed.length?Math.min(missed.length,100)+(missed.length>100?'+':'')+' missed':'',due.length?due.length+' due':'',review.count?review.count+' for review':'',next[0]?'Next '+at(next[0].when):''].filter(Boolean).join(' · ')||'No open reminders';
       });
       tile(list,p.name,summary+(Profiles.alerts(p)?' · Alerts on':''),()=>{if(p.id===who.id){family='';paint();}else V.switchTo(p.id).catch(e=>toast(e.message));});
     }catch{tile(list,p.name,'Unable to read this profile · Open to review',()=>V.switchTo(p.id));}
   }
   if(f.organiser){
     const link=Exchange.peer(f.organiser);
     const shared=db.inbox.filter(x=>x.from===f.organiser&&!x.view.closed);
     if(!shared.length)tile(list,link?.label||'Organiser','No shared records yet · Check connected devices',()=>window.carePeople());
     for(const {view,at:received} of shared)tile(list,view.name,[link?.label,view.turns?.length?view.turns.length+' shared reminders':'View records','Received '+at(received)].filter(Boolean).join(' · '),()=>window.carePeople('shared',f.organiser));
   }
   tile(list,'Manage family','Members and roles',()=>window.carePeople('family',f.id));
 }
 function stock(g){
   if(g.stock==null||!g.quantity)return;
   const entries=state.events.filter(v=>v.gid===g.gid&&v.at>=g.countedFrom);
   const unknown=entries.some(v=>v.quantity?.unit!==g.quantity.unit);
   const left=g.stock-entries.reduce((n,v)=>n+(v.quantity?.unit===g.quantity.unit?v.quantity.value:0),0);
   return {text:unknown?'Check stock · missing or changed units':Number(left.toFixed(5))+(g.quantity.unit?' '+g.quantity.unit:'')+' remaining',low:unknown||left<=g.refillAt};
 }
 function today(h){
   const families=familyList(),f=families.find(x=>x.id===family);
   if(families.length){
     const switcher=rows(btn('Individual',()=>{family='';paint();},!f?'primary':''));
     for(const x of families)switcher.append(btn(families.length===1?'Family':x.name,()=>{family=x.id;paint();},x===f?'primary':''));
     root.append(switcher);if(f)return familyPage(f);
   }
   h.append(btn('+ Add',addMenu,'primary'));
   root.append(detail(new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'})));
   const {due,missed,next,review,more}=queue();
   if(!who?.child&&db?.inbox.some(v=>!v.view.closed))tile(section('Shared with me'),'View shared reminders','Review updates and respond',showSharing);
   if(!db&&localStorage.getItem('jabbity.has-protected')==='yes')
     tile(section('Original device records'),'Open protected records','This copy is separate. Check the active person before recording.',()=>window.carePeople('unlock'));
   if(db?.recovered&&!who.child)tile(section('Restored copy'),'Review connections','Confirm profiles, family links, device access and phone alerts.',()=>window.carePeople('recovery'));
   if(db&&!who.child)for(const other of db.people.filter(x=>x.id!==who.id&&db.reports.some(y=>y.person===x.id&&y.from!==Exchange.me&&!y.processed))){
      tile(section('Awaiting review'),other.name,'Open to apply pending replies',()=>V.switchTo(other.id).catch(e=>toast(e.message)));
   }
   if(!meds().length&&!state.events.length){
     const welcome=section('Get started');
     tile(welcome,'Add a medication','Set a schedule or record it as needed.',()=>editMedication(),'welcome');
     shortcuts(root);
     tile(welcome,'Mark a site','Track an injection, ointment or skin change.',()=>showView('body'));
     if(!who?.child)tile(welcome,'Join a family or restore a copy','Open an invitation or existing records.',()=>window.carePeople());
     return;
   }
   const urgent=section('Priorities');
   const replies=RecentReplies.read();
   if(replies.length){
     const bar=section('Recent replies · 24 hours');
     if(replies.some(x=>x.via==='Phone')){
       const jump=btn('Recent phone replies',()=>{
         bar.scrollIntoView({block:'start'});
         bar.querySelector('.care-link')?.focus({preventScroll:true});
       },'jump-replies');
       root.insertBefore(jump,urgent);
     }
     for(const {r,via,activity} of replies.slice(0,repliesExpanded?replies.length:3)){
       const event=activity&&r.eid&&state.events.find(v=>v.eid===r.eid);
       const title=groupById(r.gid)?.name||r.title;
       const action=r.kind==='snoozed'?'Snoozed until '+at(r.to):r.kind==='ignored'?'Skipped':event?'Recorded '+at(event.at):'Reviewed';
       const item=tile(bar,title,via+' · '+action+' · Reminder '+at(r.when),()=>RecentReplies.review(r),'quick-recent');
       const controls=rows(btn(event&&r.kind==='actioned'?'Edit record':'Review',()=>RecentReplies.review(r)));
       if(canUndoCompletion(r))controls.append(btn('Undo',()=>RecentReplies.directUndo(r)));
       else if(RecordSheet.canReopenReply(r))controls.append(btn('Undo…',()=>RecordSheet.edit(r.eid,r)));
       if(event?.pendingLocation&&r.kind==='actioned')controls.append(btn('Place site',()=>placePendingRecord(event.eid)));
       item.append(controls);
     }
     if(replies.length>3){
       const toggle=btn(repliesExpanded?'Show latest three':'Show all '+replies.length+' replies',()=>{
         repliesExpanded=!repliesExpanded;paint();
         root.querySelector('.reply-list-toggle')?.focus({preventScroll:true});
         if(!repliesExpanded)root.querySelector('.quick-recent')?.scrollIntoView({block:'center'});
       },'reply-list-toggle');
       toggle.setAttribute('aria-expanded',String(repliesExpanded));bar.append(toggle);
     }
   }
   if(!due.length&&!missed.length&&!review.count)urgent.append(detail('No outstanding reminders.'));
   if(due.length)urgent.append(el('h4','Due now'));
   for(const r of due.slice(0,limit))slot(urgent,r,'due');
   if(review.events.length){
     urgent.append(el('h4','Sites to record · '+review.events.length));
     for(const v of review.events.slice().reverse().slice(0,limit))tile(urgent,groupById(v.gid)?.name||'Recorded',at(v.at)+' · Place site',()=>placePendingRecord(v.eid),'place');
   }
   if(missed.length)urgent.append(el('h4','Missed · Needs a response'));
   for(const r of missed.slice(0,limit))slot(urgent,r,'missed');
   if(review.skips.length+review.problems.length)tile(urgent,'Needs review','Skipped sites and schedule issues',()=>openReminders({mode:'review'}));
   if(more||[missed,due,review.events].some(x=>x.length>limit))urgent.append(btn('Show more priorities',()=>{limit+=20;paint();}));
   for(const g of meds())if(stock(g)?.low)tile(urgent,g.name,stock(g).text+' · Review stock',()=>editMedication(g));
   const up=section('Up next');
   if(!next.length)up.append(detail('Nothing scheduled.'));
   for(const r of next.slice(0,3))slot(up,r,'future');
   if(next.length>3)up.append(btn('See all upcoming',()=>openReminders({mode:'upcoming'})));
   const past=section('Recently recorded');
   const log=timeline().filter(v=>Date.now()-Date.parse(v.entered||v.time)<86400000)
     .sort((a,b)=>(b.entered||b.time).localeCompare(a.entered||a.time));
   for(const v of log.slice(0,3))tile(past,v.name,v.text,v.run);
   if(!log.length)past.append(detail('No records in the past 24 hours.'));
   past.append(btn('View history',()=>go('History')));
 }
 function timeline(){
   const list=recent().map(v=>{
     const g=groupById(v.gid),q=recordedQuantity(v,g);
     return {name:g?.name||'Record',time:v.at,entered:v.created,text:[at(v.at),v.pendingLocation?'Recorded · Place site':v.mid&&v.mid!==NO_MARKER_ID&&byId(v.mid)?markerName(byId(v.mid)):'Recorded',q&&quantityText(q),Date.parse(v.created)-Date.parse(v.at)>=60000?'Saved '+at(v.created):null,v.note].filter(Boolean).join(' · '),
      run:()=>RecordSheet.edit(v.eid)};
   });
   for(const r of state.responses)if(!r.eid||r.kind!=='actioned')list.push({name:r.title,time:r.changedAt,text:at(r.changedAt)+' · '+({actioned:'Completed',ignored:'Skipped',snoozed:'Snoozed',moved:'Moved',deleted:'Removed'})[r.kind],run:()=>openReminders({mode:'history',responseId:r.id})});
   return list.sort((a,b)=>b.time.localeCompare(a.time));
 }
 function history(h){
   h.append(btn('Reports',()=>showView('reports')));
   root.append(rows(btn('Site history',()=>showView('history')),btn('Reminder history',()=>openReminders({mode:'history'}))));
   const input=el('input');input.type='search';input.placeholder='Search records';input.setAttribute('aria-label','Search records');input.value=query;root.append(input);
   const host=section('');const log=timeline();
   function fill(){host.replaceChildren();const matches=log.filter(v=>(v.name+' '+v.text).toLowerCase().includes(query.toLowerCase()));
     for(const v of matches.slice(0,limit))tile(host,v.name,v.text,v.run);
     if(!matches.length)host.append(detail('No matching records.'));
     if(matches.length>limit)host.append(btn('Show more',()=>{limit+=20;fill();}));
   }
   input.oninput=()=>{query=input.value;fill();};fill();
 }
 function schedule(h){
   h.append(btn('+ Reminder',()=>newReminder(),'primary'));
   const date=el('input');date.type='date';date.value=selectedDay;date.setAttribute('aria-label','Schedule date');
   date.onchange=()=>{if(date.value){selectedDay=date.value;paint();}};
   const step=n=>{const d=new Date(selectedDay+'T12:00');d.setDate(d.getDate()+n);selectedDay=day(d.toISOString());paint();};
   const picker=rows(btn('‹',()=>step(-1)),date,btn('›',()=>step(1)));picker.classList.add('care-date');root.append(picker);
   root.append(rows(btn('Today',()=>{selectedDay=day(nowISO());paint();}),btn('All reminders',()=>openReminders()),btn('Edit schedules',()=>openReminders({mode:'schedules'}))));
   const list=section('Scheduled · '+fmtDate(new Date(selectedDay+'T12:00').toISOString()));
   const midnight=new Date(selectedDay+'T00:00'),before=new Date(+midnight-1).toISOString(),slots=[];
   let more=false;
   for(const g of reminderSources()){
     const times=collectReminderTimes(g,before,limit+1,0).upcoming;
     for(const r of times)if(day(r.when)===selectedDay)slots.push({...r,g});
   }
   slots.sort((a,b)=>a.when.localeCompare(b.when));
   let time;
   for(const r of slots.slice(0,limit)){
     if(time!==r.when){time=r.when;list.append(el('h4',fmtTime(time)));}
     if(r.blocked)tile(list,r.g.name,'Waiting for the previous turn',()=>openReminders({gid:r.g.gid}));
     else {
       const live=Date.parse(r.when)<=Date.now() && phoneOccurrenceRow(r.g,r.at,r.when);
       const current=live && collectReminderTimes(r.g,nowISO(),0,Jab.limits.MAX_OCCURRENCES).due.find(x=>x.at===r.at);
       slot(list,current?{...current,g:r.g}:r,current?(current.expiry<Date.now()&&r.g.schedule.anchor!=='rolling'?'missed':'due'):'future');
     }
   }
   if(slots.length>limit)list.append(btn('Show more',()=>{limit+=20;paint();}));
   if(!slots.length)list.append(detail('No open reminders for this day.'));
   const past=timeline().filter(x=>day(x.time)===selectedDay);
   if(past.length){const hist=section('Recorded');for(const v of past.slice(0,limit))tile(hist,v.name,v.text,v.run);if(past.length>limit)hist.append(btn('Show more',()=>{limit+=20;paint();}));}
 }
 function medications(h){
   h.append(btn('+ Add',addMenu,'primary'));
   if(managed){
     const g=groupById(managed);
     if(g){
       const s=section(g.name);s.append(btn('‹ All medications',()=>go('Medications')));
       if(g.notes)s.append(detail(g.notes));
       tile(s,'Record now','Scheduled or additional record',()=>record(g));
       tile(s,'Medication details','Body sites '+(g.trackSite===false?'off':'on')+' · Name, amount and notes',()=>editMedication(g));
       tile(s,'Schedules and reminders',g.schedule?'Review times and future changes':'Add a schedule',()=>g.schedule?openReminders({gid:g.gid,mode:'schedules'}):editGroupSchedule(g.gid));
       if(g.trackSite!==false)tile(s,'Body map','View sites or place a marker',()=>{setActiveGroup(g.gid);showView('body');});
       tile(s,'Records and advanced settings','Sites, rotation, style and reminder rules',()=>showGroupDetails(g.gid));
       return;
     }
   }
   const list=section('');const logs=recent();
   shortcuts(root);
   for(const g of meds()){
     const last=logs.find(v=>v.gid===g.gid),schedule=reminderSources([g]).map(s=>agendaSummary(s)).filter(Boolean).sort((a,b)=>a.when.localeCompare(b.when))[0];
     const desc=[g.strength,g.quantity?quantityText(g.quantity):'',last?'Last recorded '+at(last.at):'',schedule?at(schedule.when)+' · '+reminderRelative(schedule.when):g.schedule?'Check schedule':'As needed',stock(g)?.text].filter(Boolean);
     const c=tile(list,g.name,desc.join(' · '),()=>{managed=g.gid;paint();});
     c.append(rows(btn('Record',()=>record(g),'primary'),btn('Details',()=>{managed=g.gid;paint();}),...(g.trackSite!==false?[btn('Sites',()=>{setActiveGroup(g.gid);showView('body');})]:[])));
   }
   if(!meds().length)list.append(detail('Add a medication, skin observation or other activity.'));
 }
 function awakeSettings(){
   editing=true;main.scrollTop=0;root.replaceChildren();
   const form=el('form',null,'care-form'),times=AwakeHours.read();
   root.append(form);
   const box=section('Awake hours · '+person(),form);
   const start=field(box,'Wake up',times.start,'time'),end=field(box,'Bedtime',times.end,'time');
   start.required=end.required=true;
   box.append(detail('Applies to new awake-hours reminders for this profile on this device. The first reminder is at wake-up. Bedtime is excluded. Overnight windows are supported. Existing reminders stay unchanged.'));
   const msg=detail('');msg.setAttribute('role','alert');
   const saveButton=btn('Save hours',null,'primary');saveButton.type='submit';
   form.append(msg,rows(saveButton,btn('Cancel',()=>go('More'))));
   form.oninput=()=>form.dataset.dirty='1';
   form.onsubmit=e=>{
     e.preventDefault();
     if(start.value===end.value){msg.textContent='Choose different wake-up and bedtime hours.';return;}
     if(!AwakeHours.set({start:start.value,end:end.value})){msg.textContent='Could not save these hours. Check storage.';return;}
     delete form.dataset.dirty;go('More');toast('Awake hours saved');
   };
 }
 function makeSimple(label,kind,times){
   label=label.trim();
   if(!label||groupNameTaken(label,null))return 'Choose a unique name.';
   const now=new Date();
   const starts=times.map(t=>AwakeHours.next(t,now));
   if(!starts.length||starts.includes(null)||new Set(starts).size!==starts.length)return 'Choose distinct, valid local times.';
   if(!storeCurrent()||appLocked||storeRefused()||storageWarned)return 'Check storage before saving.';
   const schedules=starts.map(startAt=>{
     const sc=Jab.clean('schedule',{sid:'s-'+mintId(),startAt,dayClock:'local',purpose:'activity',
       allowance:5,repeats:[{unit:'days',every:1}]});
     if(sc)rememberCalendarZone(sc);
     return sc;
   });
   if(schedules.some(s=>!s))return 'Check these times.';
   const others=schedules.slice(1).map((schedule,i)=>Jab.clean('followUp',{rid:'fu-'+mintId(),title:'Daily reminder '+(i+2),schedule}));
   if(others.some(x=>!x))return 'Unable to save all times.';
   const m=newGroup('series',label,schedules[0]);
   if(!m)return 'Could not create this medication. Check the name and available space.';
   Object.assign(m,{use:kind,trackSite:false,followUps:others});
   if(!save({transactional:true})){state.groups.pop();invalidateSlots();return 'Could not save. Check available storage.';}
   const form=pendingEdits();if(form)delete form.dataset.dirty;
   renderAll();go('Today');
   toast(label+' · '+times.length+' reminder '+(times.length===1?'time':'times')+' saved',{label:'Review',fn:()=>openReminders({gid:m.gid,mode:'schedules'})});
   return '';
 }
 function shortcuts(parent){
   const list=section('Quick setup',parent);
   tile(list,'Daily medication','Name and time',()=>guide('daily'));
   tile(list,'Twice a day','Two daily reminder times',()=>guide('twice'));
   tile(list,'During awake hours','Choose an interval from wake-up to bedtime',()=>guide('awake'));
   const water=AwakeHours.list(2),hours=AwakeHours.read();
   const existing=meds().find(m=>m.name.toLowerCase()==='water');
   if(existing)tile(list,'Water reminders','Review existing reminders',()=>openReminders({gid:existing.gid,mode:'schedules'}));
   else tile(list,'+ Add water reminders','Every 2 hours · '+hours.start+'–'+hours.end+' · '+water.length+' times daily',()=>{
     const issue=makeSimple('Water','task',AwakeHours.list(2));
     if(issue)toast(issue);
   });
   list.append(detail('Each time is a separate daily schedule. Change individual times under Medications → Schedules and reminders.'));
 }
 function guide(mode){
   editing=true;root.replaceChildren();main.scrollTop=0;
   const form=el('form',null,'care-form');root.append(form);
   form.append(btn('‹ Medications',()=>go('Medications')));
   const timed=mode==='awake',hours=AwakeHours.read();
   const s=section(({daily:'Daily medication',twice:'Twice a day',awake:'During awake hours'})[mode],form);
   const name=field(s,'Medication name');name.required=true;name.maxLength=Jab.limits.NAME_MAX;
   const first=timed?null:field(s,'First time',hours.start,'time');
   const second=mode==='twice'?field(s,'Second time','','time'):null;
   const interval=timed?field(s,'Hours between reminders','','number'):null;
   if(interval){interval.min=1;interval.max=23;interval.required=true;s.append(detail('From '+hours.start+' until before '+hours.end+'. Change the defaults in More → Awake hours. The interval starts again at wake-up.'));}
   for(const c of [first,second])if(c)c.required=true;
   const preview=section('Daily times',form),sample=detail(''),warn=el('p','','awake-warning');
   preview.append(sample,warn,detail('Starts at each time’s next occurrence. No marker or amount required. You can add those in Medication details.'));
   const times=()=>timed?AwakeHours.list(interval.valueAsNumber,hours):[first.value,...(second?[second.value]:[])];
   const saveButton=btn('Add medication',null,'primary');saveButton.type='submit';
   const error=detail('');error.setAttribute('role','alert');form.append(error,saveButton);
   function render(){
     const slots=times();sample.textContent=slots.filter(Boolean).join(' · ')||'Enter an interval to preview times.';
     warn.textContent=AwakeHours.warning(slots);
     error.textContent='';
   }
   form.oninput=()=>{form.dataset.dirty='1';render();};render();
   form.onsubmit=e=>{e.preventDefault();error.textContent=makeSimple(name.value,'dose',times());};
 }
 function addMenu(){
   editing=true;root.replaceChildren();main.scrollTop=0;
   root.append(btn('‹ '+page,()=>go(page)));
   const list=section('Add');
   tile(list,'Medication','With or without a schedule',()=>editMedication());
   tile(list,'Reminder','One time or recurring',()=>newReminder());
   tile(list,'Skin observation or application','Track a rash, treatment or site',()=>editMedication(null,'observe'));
   shortcuts(root);
   const choose=section('Record now');
   for(const m of meds())tile(choose,m.name,'Record for '+person(),()=>record(m));
 }
 function field(s,label,value='',type='text',choices=[]){
   const l=el('label',label),n=el(type==='select'||type==='textarea'?type:'input');
   if(n.tagName==='INPUT')n.type=type;
   for(const [key,text] of choices)n.add(new Option(text,key));
   n.value=value??'';l.append(n);s.append(l);return n;
 }
 function record(g){
   editing=true;root.replaceChildren();main.scrollTop=0;
   root.append(btn('‹ Medications',()=>go('Medications')));
   const s=section('Record · '+g.name);
   const existing=state.events.filter(v=>v.gid===g.gid).sort((a,b)=>b.at.localeCompare(a.at))[0];
   if(existing)s.append(detail('Last recorded '+reminderDate(existing.at)));
   const sources=reminderSources([g]).filter(isActivityReminder);
   for(const source of sources){
     const t=collectReminderTimes(source,nowISO(),1,10);
     const r=t.due.filter(x=>!x.blocked).at(-1)||agendaSummary(source);if(!r)continue;
     tile(s,'Scheduled · '+at(r.when),'Review this occurrence or adjust timing',()=>openSlot({...r,g:source}));
   }
   if(['circuit','tally'].includes(g.type)){tile(s,'Record at a site','Open the body map',()=>{setActiveGroup(g.gid);showView('body');});return;}
   const a=section(sources.length?'Record separately':'New record');
   if(sources.length)a.append(detail('This leaves the scheduled reminder open. Use the scheduled time above to complete it.'));
   a.append(btn(sources.length?'Record separately':'Choose time and amount',()=>RecordSheet.create(null,g,'now',()=>go('Today')),'primary'));
 }
 window.addBeforeSharing=resume=>{go('Medications');editMedication(null,'dose',resume);};
 function editMedication(g=null,use='dose',resume=null){
   editing=true;main.scrollTop=0;root.replaceChildren();
   const form=el('form',null,'care-form');root.append(form);
   const back=()=>go('Medications');
   form.append(btn('‹ Medications',back));
   const info=section(g?'Edit details':'Add medication',form);
   const name=field(info,'Name',g?.name);name.required=true;name.maxLength=Jab.limits.NAME_MAX;
   const action=field(info,'Reminder action',g?.use||use,'select',[['dose','Take dose'],['apply','Apply treatment'],['observe','Record observation'],['task','Complete a task']]);
   const strength=field(info,'Strength (optional)',g?.strength);strength.maxLength=80;
   const measure=section('Amount (optional)',form);
   const unit=field(measure,'Unit',g?.quantity?.unit);unit.maxLength=Jab.limits.UNIT_MAX;unit.placeholder='Optional, e.g. tablet';
   const amount=field(measure,'Usual amount',g?.quantity?.value);amount.inputMode='decimal';
   const ask=statusButton('Ask each time',g?.quantity?.mode==='ask');measure.append(ask);
   const times=section('When',form);
   const repeat=field(times,'Schedule','none','select',[['none','As needed'],['once','Once'],['days','Daily'],['weeks','Weekly'],['hours','Every few hours, day and night'],['custom','More scheduling options…']]);
   const first=field(times,'First reminder',toLocalInput(new Date(Date.now()+3600000).toISOString()).slice(0,16),'datetime-local');
   const hours=field(times,'Hours between reminders',8,'number');hours.min=1;hours.max=Jab.limits.REPEAT_MAX;
   repeat.onchange=()=>{first.parentNode.hidden=['none','custom'].includes(repeat.value);hours.parentNode.hidden=repeat.value!=='hours';};repeat.onchange();
   if(g){times.replaceChildren(detail('Edit times separately under Schedules and reminders.'));}
   if(!g){
     const warning=el('p','','awake-warning');times.append(warning);
     function warnTime(){
       const startAt=fromLocalInput(first.value);
       const active=!['none','custom'].includes(repeat.value);
       const sc=startAt&&active&&Jab.clean('schedule',{startAt,repeats:[{unit:repeat.value==='once'?'days':repeat.value,every:repeat.value==='hours'?Number(hours.value)||1:1}],endsAfter:repeat.value==='once'?1:null});
       warning.textContent=sc?AwakeHours.preview({type:'series',gid:'draft',followUps:[]},sc):'';
     }
     times.addEventListener('input',warnTime);times.addEventListener('change',warnTime);
   }
   const tracking=section('Tracking',form);
   const site=statusButton('Record body sites',g?g.trackSite!==false:use==='observe');tracking.append(site);
   tracking.append(detail(['circuit','tally'].includes(g?.type)?'Site rotation and tallies require markers.':'Turn off to record without a marker. Previous sites and pending placements stay in History.'));
   const rotation=statusButton('Rotate between sites',g?.type==='circuit');tracking.append(rotation);
   if(!g)rotation.addEventListener('change',()=>{
     if(rotation.checked&&!site.checked){site.checked=true;toast('Body sites turned on for rotation.');}
     site.disabled=rotation.checked;
   });
   const count=field(tracking,'Course length (optional)',g?.start,'number');count.min=1;count.max=Jab.limits.COUNTDOWN_MAX;
   if(g){rotation.hidden=true;count.parentNode.hidden=true;count.disabled=true;site.disabled=['circuit','tally'].includes(g.type);measure.hidden=g.type==='tally';}
   const notes=field(tracking,'Notes',g?.notes,'textarea');
   const extra=el('details');extra.append(el('summary','Stock and refill reminders'));form.append(extra);
   const stockCount=field(extra,'Count on hand',g?.stock),refill=field(extra,'Show a priority at or below',g?.refillAt);
   let recount=false;
   stockCount.oninput=()=>recount=true;
   if(g?.stock!=null)extra.append(btn('Count stock now',()=>{recount=true;stockCount.focus();stockCount.select();extra.querySelector('.care-note').textContent='Saving starts a new count now, even if the number is unchanged.';}));
   extra.append(detail('Entering a new count starts tracking from now. Missing amounts are flagged for review.'));
   if(g?.countedFrom)extra.append(detail('Current count · '+reminderDate(g.countedFrom)));
   if(g?.priorCounts){
     const past=el('details'),rows=el('p',g.priorCounts);
     rows.style.whiteSpace='pre-wrap';past.append(el('summary','Previous stock counts'),rows);extra.append(past);
   }
   if(g?.type==='tally')extra.hidden=true;
   form.oninput=()=>form.dataset.dirty='1';
   form.addEventListener('click',e=>{if(e.target.closest('[aria-pressed]')||recount)form.dataset.dirty='1';});
   const submit=btn('Save',null,'primary');submit.type='submit';form.append(rows(submit,btn('Cancel',back)));
   const error=detail('');error.setAttribute('role','alert');form.append(error);
   form.onsubmit=async e=>{
     e.preventDefault();const fail=t=>{error.textContent=t;error.scrollIntoView({block:'nearest'});};
     const label=name.value.trim(),u=unit.value.trim()||null,val=quantityValue(amount.value);
     if(!label||groupNameTaken(label,g?.gid)){name.focus();return fail('Give this medication a name you can recognise in reminders. Each name must be different.');}
     if(amount.value.trim()&&val==null)return fail('Enter a number from 0 to 1,000,000 with up to four decimal places.');
     if(!g&&rotation.checked&&count.value)return fail('Site rotation and fixed course length use separate progress rules. Choose one.');
     if(!g&&rotation.checked)site.checked=true;
     if((stockCount.value||refill.value)&&(quantityValue(stockCount.value)==null||quantityValue(refill.value)==null))return fail('Enter your current count and when you want a refill reminder.');
     if(g?.quantity&&u!==g.quantity.unit&&!await confirmBox('Change the unit for future records? Previous amounts stay in their original units.','Change unit'))return;
     if(g&&groupById(g.gid)!==g)return back();
     const kind=rotation.checked?'circuit':count.value?'countdown':'series';
     const sc=['none','custom'].includes(repeat.value)?null:{sid:'s-'+mintId(),startAt:fromLocalInput(first.value),dayClock:'local',allowance:5,
       repeats:[{unit:repeat.value==='once'?'days':repeat.value,every:repeat.value==='hours'?Number(hours.value):1}],endsAfter:repeat.value==='once'?1:null};
     if(sc&&!sc.startAt)return fail('Choose a start time.');
     if(sc&&Date.parse(sc.startAt)<Date.now()-86400000&&!await confirmBox('This starts in the past. Previous scheduled times will appear as unanswered until reviewed.','Use this start'))return;
     const prior=g&&JSON.parse(JSON.stringify(g));
     const reset=recount||g?.stock!==quantityValue(stockCount.value)||prior?.quantity?.unit!==u;
     let counts=prior?.priorCounts;
     if(g?.type!=='tally'&&prior?.stock!=null&&(reset||!stockCount.value)){
       const stamp=prior.countedFrom?reminderDate(prior.countedFrom):'Date unknown';
       counts=[stamp+' · '+prior.stock+' '+(prior.quantity?.unit||'')+' · Replaced '+reminderDate(nowISO()),counts].filter(Boolean).join('\n');
       if(counts.length>64000)return fail('Stock count history is full. Export your records before changing the count.');
     }
     const m=g||newGroup(kind,label,sc);if(!m)return;
     if(counts)m.priorCounts=counts;
     if(!g&&m.schedule)rememberCalendarZone(m.schedule);
     m.name=label;m.use=action.value;m.strength=strength.value.trim();m.notes=notes.value.trim();
     m.trackSite=['circuit','tally'].includes(m.type)||site.checked;
     if(!g&&count.value){m.start=Number(count.value);m.courseProgress=0;}
     if(m.type!=='tally'){
       if(u||val!=null||ask.checked||stockCount.value)m.quantity={unit:u,...(val!=null?{value:val}:{}),mode:ask.checked||val==null?'ask':'default',missing:g?.quantity?.missing||'exclude'};
       else delete m.quantity;
       if(stockCount.value){
         if(reset)m.countedFrom=nowISO();
         m.stock=quantityValue(stockCount.value);m.refillAt=quantityValue(refill.value);
       }else{delete m.stock;delete m.refillAt;delete m.countedFrom;}
     }
     if(!save({transactional:true})){
       if(g){for(const k of Object.keys(g))delete g[k];Object.assign(g,prior);}else state.groups.pop();
       return fail('Could not save. Review the fields and available storage.');
     }
     delete form.dataset.dirty;renderAll();go('Medications');
     if(m.quantity&&m.quantity.mode==='ask'&&!ask.checked&&g?.type!=='tally')
       toast('Ask each time is on until you set a usual amount.');
     if(resume&&repeat.value!=='custom'&&kind!=='circuit')return resume(m);
     if(!g&&repeat.value==='custom')editGroupSchedule(m.gid);
     else if(!g&&(kind==='circuit'||(m.use==='observe'&&m.trackSite))){setActiveGroup(m.gid);showView('body');}
   };
 }
 function more(){
   const list=section('People and data');
   tile(list,'People and sharing','Profiles, invitations and connected devices',()=>window.carePeople());
   if(!who?.child)tile(list,'Backups and recovery','Save a file, restore or keep an online copy',()=>window.carePeople('backup'));
   const prefs=section('This device');
   tile(prefs,'Phone alerts','Permissions and tests for '+person(),()=>openReminders({alerts:true}));
   const hours=AwakeHours.read();
   tile(prefs,'Awake hours',hours.start+'–'+hours.end+' · New schedules and warnings',awakeSettings);
   const quick=statusButton('One-tap recording',preference('quick')!=='off');
   quick.onchange=()=>V.storage.setItem('quick',quick.checked?'on':'off');
   prefs.append(quick,detail('For simple reminders due now, save immediately and use Undo or Edit record on Today.'));
   const swipe=statusButton('Swipe actions',preference('swipes')!=='off');swipe.onchange=()=>V.storage.setItem('swipes',swipe.checked?'on':'off');
   const response=field(prefs,'Notification completion',preference('replyMode')||'now','select',[['now','Quick reply · record now'],['scheduled','Use scheduled time'],['ask','Review before saving']]);
   response.onchange=()=>{V.storage.setItem('replyMode',response.value);window.dispatchEvent(new Event('jabbity:reply-mode'));};
   prefs.append(swipe,detail('Swipe right for the main action, left for more. Tap to confirm.'));
   if(!who?.child)tile(prefs,'Settings','Widgets, appearance, accessibility and updates',()=>showView('settings'));
   if(!who?.child)tile(prefs,'Classic layout','Use the original Body navigation',()=>layout(true));
 }
 window.refreshCare=()=>{if(!editing&&!root.hidden)paint();};
 window.careBack=()=>{
   if(!root.hidden&&page==='Today'&&!editing&&!family){window.JabbityNative?.app?.minimizeApp();return true;}
   if(!views.body.hidden&&(movingId||pendingPlacement||tallyPlacing||drawerOpen||placingActiveGroup()))return false;
   family='';go('Today');return true;
 };
 addEventListener('jabbity:view',e=>{const v=e.detail.to;if(v!=='care'){editing=false;highlight(({reminders:'Schedule',history:'History',reports:'History',settings:'More'})[v]);}});
 addEventListener('jabbity:exchange',()=>{if(!appLocked)highlight(root.hidden?'':page);});
 addEventListener('jabbity:unlocked',()=>go('Today'));
 // A horizontal gesture exposes controls. Releasing never commits a change.
 let drag=null,revealed=null;
 const dismiss=()=>{revealed?.remove();revealed=null;};
 document.addEventListener('pointerdown',ev=>{
   if(!revealed?.contains(ev.target))dismiss();
   const item=ev.target.closest('.care-card,.agenda-slot');
   drag=item&&ev.isPrimary&&ev.clientX>20&&ev.clientX<innerWidth-20&&preference('swipes')!=='off'&&!ev.target.closest('.agenda-controls')?
     {item,x:ev.clientX,y:ev.clientY}:null;
 });
 document.addEventListener('pointercancel',()=>drag=null);
 document.addEventListener('pointerup',ev=>{
   if(!drag)return;
   const {item,x,y}=drag;drag=null;
   const dx=ev.clientX-x;
   if(Math.abs(dx)<48||Math.abs(dx)<Math.abs(ev.clientY-y)*1.8)return;
   const open=item.querySelector('.care-link,.manage-reminder');
   if(!open)return;
   const btns=[...item.querySelectorAll(':scope > .care-row > button')];
   const links=dx>0?btns.slice(0,1):btns.slice(1);
   if(!links.length)links.push(open);
   const area=rows(...links.map(target=>btn(target===open?(item.classList.contains('place')?'Record site':item.classList.contains('agenda-slot')?'Manage reminder':page==='History'?'Edit record':'Open details'):target.textContent,()=>{dismiss();target.click();})));
   if(dx<0&&!links.includes(open))area.append(btn('More',()=>{dismiss();open.click();}));
   area.classList.add('swipe-actions');item.append(area);revealed=area;
   const stop=e=>{if(e.isTrusted&&item.contains(e.target)&&!area.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();}};
   document.addEventListener('click',stop,true);setTimeout(()=>document.removeEventListener('click',stop,true),300);
 });
 const tick=()=>{if(!document.hidden&&!appLocked&&(!root.contains(document.activeElement)||document.activeElement.tagName==='BUTTON')&&!editing&&!root.hidden&&page==='Today')paint();};
 document.addEventListener('visibilitychange',tick);setInterval(tick,30000);
 if(views.reminders.hidden&&!appLocked)go('Today');
})();
