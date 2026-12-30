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
 const familyList=()=>db?.families.filter(f=>f.roles[who.id])||[];
 const isPlaceholder=g=>g.name==='Site'&&!g.use&&!g.schedule&&!g.notes&&!g.quantity&&!g.followUps.length&&!state.events.some(v=>v.gid===g.gid)&&!state.entries.some(v=>v.gid===g.gid);
 const meds=()=>state.groups.filter(g=>!isPlaceholder(g));
 const destinations=['Today','Schedule','Medications','History','More'];
 const icons=['M3 10 12 3l9 7v11h-6v-7H9v7H3Z','M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 5h3','M4 12l8-8a5.65 5.65 0 0 1 8 8l-8 8a5.65 5.65 0 0 1-8-8Zm4-4 8 8','M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v6l4 2','M4 6h16M4 12h16M4 18h16'];
 let page='Today',family='',limit=6,selectedDay=day(nowISO()),editing=false,query='',managed=null;
 const header=el('header',null,'care-head'),nav=el('nav',null,'care-nav');
 nav.setAttribute('aria-label','Main navigation');
 const icon=d=>{const s=svgEl('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});s.append(svgEl('path',{d}));return s;};
 const personBtn=btn('',()=>window.carePeople('switch'),'care-person');
 const map=btn('Body',()=>showView('body'),'care-body');map.prepend(icon('M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M4 10l8 2 8-2m-8 2v4m-4 6 4-6 4 6'));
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
   if(!keep){limit=6;query='';managed=null;selectedDay=day(nowISO());}
   editing=false;page=name;showView('care');paint();main.scrollTop=0;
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
   const due=[],missed=[],next=[];
   for(const g of reminderSources()){
     const times=collectReminderTimes(g,now,1,depth);
     for(const r of times.due)if(!r.blocked)(r.expiry<Date.parse(now)&&g.schedule.anchor!=='rolling'?missed:due).push({...r,g});
     for(const r of times.upcoming)if(!r.blocked)next.push({...r,g});
   }
   const sort=(a,b)=>a.when.localeCompare(b.when);
   return {due:due.sort(sort),missed:missed.sort((a,b)=>sort(b,a)),next:next.sort(sort),review:reviewItems()};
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
   const complex=activity&&(reminderProblems(g)||changedReminderTarget(g,r.at)||m.type==='tally'||needsQuantityPrompt(m,marker));
   async function reply(kind){
     if(kind==='actioned'&&(complex||type==='missed'))return openSlot(r);
     if(kind==='actioned'&&db?.grants.some(x=>!x.revoked&&x.respond&&x.person===who.id)&&!await confirmBox('Check whether someone else has already recorded this event. Record it for '+person()+' now?',titleOf(m)))return;
     if(kind==='ignored'&&!await confirmBox('Skip '+m.name+' for '+reminderDate(r.when)+' only?','Skip this time'))return;
     const to=kind==='snoozed'?new Date(Date.now()+delay*60000).toISOString():null;
     if(to&&collectReminderTimes(g,nowISO(),1,0).upcoming.some(v=>v.when<=to)&&!await confirmBox('Another reminder comes first. Both will stay scheduled.','Snooze this one'))return;
     if(liveReminder(g)?.schedule!==sc||!phoneOccurrenceRow(g,r.at,r.when)){paint();return toast('Reminder changed. Check again.');}
     if(answerReminder(g,r.at,kind,to,options))paint();
   }
   const choice=type==='missed'&&missedMedication(r);
   const actions=rows(btn(type==='missed'?'Review':complex?'Details':activity?titleOf(m):'Reviewed',()=>reply('actioned'),choice?'':'primary'));
   if(choice)actions.prepend(btn(choice.label,async()=>{
     if(complex)return openSlot(r);
     if(!await confirmOnTime(r,choice,q))return;
     if(liveReminder(g)?.schedule!==sc)return paint();
     if(answerReminder(g,r.at,'actioned',null,{...options,activityAt:choice.at}))paint();
   },'primary taken-on-time'));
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
     if(!shared.length)tile(list,link?.label||'Organiser','Waiting for a share · Check device pairing',()=>window.carePeople());
     for(const {view,at:received} of shared)tile(list,view.name,[link?.label,view.turns?.length?view.turns.length+' shared reminders':'View records','Received '+at(received)].filter(Boolean).join(' · '),()=>window.carePeople('shared',f.organiser));
   }
   tile(list,'Manage family','Members and roles',()=>window.carePeople('family'));
 }
 function stock(g){
   if(g.stock==null||!g.quantity)return;
   const entries=state.events.filter(v=>v.gid===g.gid&&v.at>=g.countedFrom);
   const unknown=entries.some(v=>v.quantity?.unit!==g.quantity.unit);
   const left=g.stock-entries.reduce((n,v)=>n+(v.quantity?.unit===g.quantity.unit?v.quantity.value:0),0);
   return {text:unknown?'Check stock · missing or changed units':Number(left.toFixed(5))+' '+g.quantity.unit+' remaining',low:unknown||left<=g.refillAt};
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
   const {due,missed,next,review}=queue();
   if(db?.inbox.some(v=>!v.view.closed))tile(section('Shared with me'),'View shared reminders','Review updates and respond',showSharing);
   if(!meds().length&&!state.events.length){
     const welcome=section('Get started');
     tile(welcome,'Add a medication','Set a schedule or record it as needed.',()=>editMedication(),'welcome');
     tile(welcome,'Mark a site','Track an injection, ointment or skin change.',()=>showView('body'));
     tile(welcome,'Join a family or restore a copy','Open an invitation or existing records.',()=>window.carePeople());
     return;
   }
   const urgent=section('Priorities');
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
   if([missed,due,review.events].some(x=>x.length>limit))urgent.append(btn('Show more priorities',()=>{limit+=20;paint();}));
   for(const g of meds())if(stock(g)?.low)tile(urgent,g.name,stock(g).text+' · Review stock',()=>editMedication(g));
   const up=section('Up next');
   if(!next.length)up.append(detail('Nothing scheduled.'));
   for(const r of next.slice(0,3))slot(up,r,'future');
   if(next.length>3)up.append(btn('See all upcoming',()=>openReminders({mode:'upcoming'})));
   const past=section('Recently recorded');
   const log=timeline().filter(v=>Date.now()-Date.parse(v.time)<86400000);
   for(const v of log.slice(0,3))tile(past,v.name,v.text,v.run);
   if(!log.length)past.append(detail('No records in the past 24 hours.'));
   past.append(btn('View history',()=>go('History')));
 }
 function timeline(){
   const list=recent().map(v=>{
     const g=groupById(v.gid),q=recordedQuantity(v,g);
     return {name:g?.name||'Record',time:v.at,text:[at(v.at),v.pendingLocation?'Recorded · Place site':v.mid&&v.mid!==NO_MARKER_ID&&byId(v.mid)?markerName(byId(v.mid)):'Recorded',q&&quantityText(q),Date.parse(v.created)-Date.parse(v.at)>=60000?'Logged '+at(v.created):null].filter(Boolean).join(' · '),
      run:()=>v.pendingLocation?placePendingRecord(v.eid):g?showGroupDetails(g.gid):showView('history')};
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
   root.append(rows(btn('Today',()=>go('Schedule')),btn('All reminders',()=>openReminders()),btn('Edit schedules',()=>openReminders({mode:'schedules'}))));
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
     else slot(list,r,'future');
   }
   if(slots.length>limit)list.append(btn('Show more',()=>{limit+=20;paint();}));
   if(!slots.length)list.append(detail('No open reminders for this day.'));
   const past=timeline().filter(x=>day(x.time)===selectedDay);
   if(past.length){const hist=section('Recorded');for(const v of past.slice(0,limit))tile(hist,v.name,v.text,v.run);if(past.length>limit)hist.append(btn('Show more',()=>{limit+=20;paint();}));}
 }
 function medications(h){
   h.append(btn('+ Add',()=>editMedication(),'primary'));
   if(managed){
     const g=groupById(managed);
     if(g){
       const s=section(g.name);s.append(btn('‹ All medications',()=>go('Medications')));
       if(g.notes)s.append(detail(g.notes));
       tile(s,'Record now','Scheduled or additional record',()=>record(g));
       tile(s,'Medication details','Name, strength, amount and notes',()=>editMedication(g));
       tile(s,'Schedules and reminders',g.schedule?'Review times and future changes':'Add a schedule',()=>g.schedule?openReminders({gid:g.gid,mode:'schedules'}):editGroupSchedule(g.gid));
       tile(s,'Body map','View sites or place a marker',()=>{setActiveGroup(g.gid);showView('body');});
       tile(s,'Records and advanced settings','Sites, rotation, style and reminder rules',()=>showGroupDetails(g.gid));
       return;
     }
   }
   const list=section('');const logs=recent();
   for(const g of meds()){
     const last=logs.find(v=>v.gid===g.gid),schedule=reminderSources([g]).map(s=>agendaSummary(s)).filter(Boolean).sort((a,b)=>a.when.localeCompare(b.when))[0];
     const desc=[g.strength,g.quantity?quantityText(g.quantity):'',last?'Last recorded '+at(last.at):'',schedule?at(schedule.when)+' · '+reminderRelative(schedule.when):g.schedule?'Check schedule':'As needed',stock(g)?.text].filter(Boolean);
     const c=tile(list,g.name,desc.join(' · '),()=>{managed=g.gid;paint();});
     c.append(rows(btn('Record',()=>record(g),'primary'),btn('Details',()=>{managed=g.gid;paint();}),btn('Sites',()=>{setActiveGroup(g.gid);showView('body');})));
   }
   if(!meds().length)list.append(detail('Add a medication, skin observation or other activity.'));
 }
 function addMenu(){
   editing=true;root.replaceChildren();main.scrollTop=0;
   root.append(btn('‹ Today',()=>go('Today')));
   const list=section('Add');
   tile(list,'Medication','With or without a schedule',()=>editMedication());
   tile(list,'Reminder','One time or recurring',()=>newReminder());
   tile(list,'Skin observation or application','Track a rash, treatment or site',()=>editMedication(null,'observe'));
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
     const r=agendaSummary(source);if(!r)continue;
     tile(s,'Scheduled · '+at(r.when),'Review this occurrence or adjust timing',()=>openSlot({...r,g:source}));
   }
   if(['circuit','tally'].includes(g.type)){tile(s,'Record at a site','Open the body map',()=>{setActiveGroup(g.gid);showView('body');});return;}
   const a=section(sources.length?'Record separately':'New record');
   if(sources.length)a.append(detail('This leaves the scheduled reminder open. Use the scheduled time above to complete it.'));
   const time=field(a,'Recorded at',toLocalInput(nowISO()).slice(0,16),'datetime-local');
   const amount=reminderQuantityInput(a,g,null);
   a.append(btn('Save record',async()=>{
     const actual=fromLocalInput(time.value),opts=amount();
     if(!opts||!actual||Date.parse(actual)>Date.now())return toast('Check the time and amount.');
     if(sources.length&&!await confirmBox('Add a separate record for '+g.name+' and leave scheduled reminders open?','Add separate record'))return;
     if(groupById(g.gid)!==g)return go('Medications');
     const commit=beginMapActivity(g);
     const t=applyActivity({...g,schedule:g.schedule||{}},'actioned',{...opts,activityAt:actual,extraRecord:!!sources.length});
     if(!t||!commit())return;
     renderAll();go('Today');
     if(pendingRecord(t.eid))placePendingRecord(t.eid);
   },'primary'));
 }
 function editMedication(g=null,use='dose'){
   editing=true;main.scrollTop=0;root.replaceChildren();
   const form=el('form',null,'care-form');root.append(form);
   const back=()=>go('Medications');
   form.append(btn('‹ Medications',back));
   const info=section(g?'Edit details':'Add medication',form);
   const name=field(info,'Name',g?.name);name.required=true;name.maxLength=Jab.limits.NAME_MAX;
   const action=field(info,'Reminder action',g?.use||use,'select',[['dose','Take dose'],['apply','Apply treatment'],['observe','Record observation'],['task','Complete a task']]);
   const strength=field(info,'Strength (optional)',g?.strength);strength.maxLength=80;
   const measure=section('Amount (optional)',form);
   const unit=field(measure,'Unit',g?.quantity?.unit);unit.maxLength=Jab.limits.UNIT_MAX;unit.placeholder='e.g. tablet';
   const amount=field(measure,'Usual amount',g?.quantity?.value);amount.inputMode='decimal';
   const ask=statusButton('Ask each time',g?.quantity?.mode==='ask');measure.append(ask);
   const times=section('When',form);
   const repeat=field(times,'Schedule','none','select',[['none','As needed'],['once','Once'],['days','Daily'],['weeks','Weekly'],['hours','Every few hours'],['custom','More scheduling options…']]);
   const first=field(times,'First reminder',toLocalInput(new Date(Date.now()+3600000).toISOString()).slice(0,16),'datetime-local');
   const hours=field(times,'Hours between reminders',8,'number');hours.min=1;hours.max=Jab.limits.REPEAT_MAX;
   repeat.onchange=()=>{first.parentNode.hidden=['none','custom'].includes(repeat.value);hours.parentNode.hidden=repeat.value!=='hours';};repeat.onchange();
   if(g){times.replaceChildren(detail('Edit times separately under Schedules and reminders.'));}
   const tracking=section('Tracking',form);
   const site=statusButton('Record body sites',g?g.trackSite!==false:use==='observe');tracking.append(site);
   const rotation=statusButton('Rotate between sites',g?.type==='circuit');tracking.append(rotation);
   const count=field(tracking,'Course length (optional)',g?.start,'number');count.min=1;count.max=Jab.limits.COUNTDOWN_MAX;
   if(g){rotation.hidden=true;count.parentNode.hidden=true;count.disabled=true;site.disabled=['circuit','tally'].includes(g.type);measure.hidden=g.type==='tally';}
   const notes=field(tracking,'Notes',g?.notes,'textarea');
   const extra=el('details');extra.append(el('summary','Stock and refill reminders'));form.append(extra);
   const stockCount=field(extra,'Count on hand',g?.stock),refill=field(extra,'Show a priority at or below',g?.refillAt);
   extra.append(detail('Entering a new count starts tracking from now. Missing amounts are flagged for review.'));
   if(g?.type==='tally')extra.hidden=true;
   const submit=btn('Save',null,'primary');submit.type='submit';form.append(rows(submit,btn('Cancel',back)));
   const error=detail('');error.setAttribute('role','alert');form.append(error);
   form.onsubmit=async e=>{
     e.preventDefault();const fail=t=>{error.textContent=t;error.scrollIntoView({block:'nearest'});};
     const label=name.value.trim(),u=unit.value.trim(),val=quantityValue(amount.value);
     if(!label||groupNameTaken(label,g?.gid))return fail('Choose a unique name.');
     if(amount.value&&(!u||val==null))return fail('Add a unit and valid amount.');
     if(!g&&rotation.checked&&count.value)return fail('Site rotation and fixed course length use separate progress rules. Choose one.');
     if(!g&&rotation.checked&&!site.checked)return fail('Enable body sites for rotation.');
     if((stockCount.value||refill.value)&&(!u||quantityValue(stockCount.value)==null||quantityValue(refill.value)==null))return fail('Enter a unit, stock count and refill level.');
     if(g&&g.quantity?.unit&&u!==g.quantity.unit&&!await confirmBox('Change the unit for future records? Previous amounts stay in their original units.','Change unit'))return;
     if(g&&groupById(g.gid)!==g)return back();
     const kind=rotation.checked?'circuit':count.value?'countdown':'series';
     const sc=['none','custom'].includes(repeat.value)?null:{sid:'s-'+mintId(),startAt:fromLocalInput(first.value),dayClock:'local',allowance:5,
       repeats:[{unit:repeat.value==='once'?'days':repeat.value,every:repeat.value==='hours'?Number(hours.value):1}],endsAfter:repeat.value==='once'?1:null};
     if(sc&&!sc.startAt)return fail('Choose a start time.');
     if(sc&&Date.parse(sc.startAt)<Date.now()-86400000&&!await confirmBox('This starts in the past. Previous scheduled times will appear as unanswered until reviewed.','Use this start'))return;
     const prior=g&&JSON.parse(JSON.stringify(g));
     const m=g||newGroup(kind,label,sc);if(!m)return;
     if(!g&&m.schedule)rememberCalendarZone(m.schedule);
     m.name=label;m.use=action.value;m.strength=strength.value.trim();m.notes=notes.value.trim();
     m.trackSite=['circuit','tally'].includes(m.type)||site.checked;
     if(!g&&count.value){m.start=Number(count.value);m.courseProgress=0;}
     if(m.type!=='tally'){
       if(u)m.quantity={unit:u,...(val!=null?{value:val}:{}),mode:ask.checked||val==null?'ask':'default',missing:g?.quantity?.missing||'exclude'};
       else delete m.quantity;
       if(stockCount.value){
         if(m.stock!==quantityValue(stockCount.value)||prior?.quantity?.unit!==u)m.countedFrom=nowISO();
         m.stock=quantityValue(stockCount.value);m.refillAt=quantityValue(refill.value);
       }else{delete m.stock;delete m.refillAt;delete m.countedFrom;}
     }
     if(!save({transactional:true})){
       if(g){for(const k of Object.keys(g))delete g[k];Object.assign(g,prior);}else state.groups.pop();
       return fail('Could not save. Review the fields and available storage.');
     }
     renderAll();go('Medications');
     if(!g&&repeat.value==='custom')editGroupSchedule(m.gid);
     else if(!g&&(kind==='circuit'||m.use==='observe')){setActiveGroup(m.gid);showView('body');}
   };
 }
 function more(){
   const list=section('People and data');
   tile(list,'People and sharing','Profiles, invitations and connected devices',()=>window.carePeople());
   tile(list,'Backups and recovery','Save a file, restore or keep an online copy',()=>window.carePeople('backup'));
   const prefs=section('This device');
   tile(prefs,'Phone alerts','Permissions and tests for '+person(),()=>openReminders({alerts:true}));
   tile(prefs,'Settings','Widgets, appearance, accessibility and updates',()=>showView('settings'));
   tile(prefs,'Classic layout','Use the original Body navigation',()=>layout(true));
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
 const tick=()=>{if(!document.hidden&&!appLocked&&(!root.contains(document.activeElement)||document.activeElement.tagName==='BUTTON')&&!editing&&!root.hidden&&page==='Today')paint();};
 document.addEventListener('visibilitychange',tick);setInterval(tick,30000);
 if(views.reminders.hidden&&!appLocked)go('Today');
})();
