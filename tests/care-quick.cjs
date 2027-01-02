const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
 const p=await browser.newPage({viewport:{width:350,height:750},isMobile:true,hasTouch:true,timezoneId:'Australia/Sydney',serviceWorkers:'block'});
 p.setDefaultTimeout(6200);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
 const care=p.locator('#view-care'),nav=t=>p.locator('.care-nav').getByText(t,{exact:true}).tap(),tap=t=>care.getByText(t,{exact:true}).first().tap();
 await p.goto(process.env.TEST_URL);
 await tap('Daily medication');await care.getByLabel('Medication name').fill('Sample');
 await care.getByLabel('First time').fill('23:00');
 assert.match(await care.innerText(),/Outside awake hours/);
 await tap('Add medication');await p.reload();
 assert.deepEqual(await p.evaluate(()=>{const g=state.groups.at(-1);return [g.name,g.trackSite,g.schedule.timeZone,Date.parse(g.schedule.startAt)>Date.now()]}),['Sample',false,'Australia/Sydney',true]);
 assert.equal(await p.evaluate(()=>{setActiveGroup(state.groups.at(-1).gid);return clickIntent(null).kind;}),'choose-group');
 await nav('More');await tap('Awake hours');await care.getByLabel('Wake up').fill('22:00');await care.getByLabel('Bedtime').fill('06:00');await tap('Save hours');
 await nav('Medications');await tap('+ Add water reminders');await p.reload();
 assert.deepEqual(await p.evaluate(()=>{
   const g=state.groups.at(-1),a=reminderSources([g]);
   return [g.name,g.use,a.map(s=>toLocalInput(s.schedule.startAt).slice(11,16)),a.every(isActivityReminder),
     a.every(s=>collectReminderTimes(s,new Date().toISOString(),1,1).due.length===0),AwakeHours.warning(['22:00','05:59']),!!AwakeHours.warning(['06:00'])];
 }),['Water','task',['22:00','00:00','02:00','04:00'],true,true,'',true]);
 await nav('Medications');await tap('Twice a day');await care.getByLabel('Medication name').fill('Twice');
 await care.getByLabel('Second time').fill('22:00');await tap('Add medication');assert.match(await care.innerText(),/distinct/);
 await care.getByLabel('Second time').fill('10:00');await tap('Add medication');await p.reload();
 assert.equal(await p.evaluate(()=>state.groups.at(-1).followUps.length),1);
 await p.evaluate(()=>{
   const g=state.groups.at(-1);g.trackSite=true;g.quantity={value:1,mode:'default',unit:'tablet',missing:'exclude'};
   g.schedule.startAt=new Date(Date.now()-40000).toISOString();save();renderAll();
 });
 await nav('Today');await tap('Taken now');
 assert.deepEqual(await p.evaluate(()=>[state.events.length,state.events[0].pendingLocation,state.events[0].quantity.value,state.responses.length]),[1,true,1,1]);
 await care.locator('.quick-recent').getByText('Undo').tap();
 assert.deepEqual(await p.evaluate(()=>[state.events.length,state.responses.length]),[0,0]);
 await nav('Medications');await tap('Twice');await tap('Medication details');await care.locator('button').filter({hasText:'Record body sites'}).tap();
 await tap('Save');await nav('Today');await tap('Taken now');
 assert.ok(await p.evaluate(()=>state.events[0].withoutSite));
 await p.reload();await care.locator('.quick-recent').getByText('Edit record').tap();
 await p.locator('#record-sheet textarea').fill('Corrected');await p.locator('#record-sheet').getByText('Save changes').tap();
 assert.equal(await p.evaluate(()=>state.events[0].note),'Corrected');
 await p.evaluate(()=>{const g=state.groups.at(-1);g.followUps[0].schedule.startAt=new Date(Date.now()-10000).toISOString();save();renderAll();});
 await nav('Today');assert.equal(await care.locator('.quick-now').count(),0);
 assert.equal(await care.locator('.due').getByText('Record dose').count(),1);
 assert.ok(await p.evaluate(()=>$('app-main').scrollWidth<=$('app-main').clientWidth+1));
 await nav('More');
 const pref=care.locator('button').filter({hasText:'One-tap recording'});
 await pref.tap();
 await p.evaluate(()=>{
   const g=state.groups.find(m=>m.name==='Sample');g.schedule.startAt=new Date(Date.now()-15000).toISOString();save();renderAll();
 });
 await nav('Today');assert.equal(await care.locator('.quick-now').count(),0);
 await nav('More');await pref.tap();
 await p.evaluate(()=>openReminders({mode:'due',gid:state.groups.find(m=>m.name==='Sample').gid}));
 const quick=p.locator('#reminders .agenda-slot .quick-now:visible');
 await quick.first().tap();
 assert.equal(await p.evaluate(()=>state.events.length),2);
 await p.locator('#toast').getByText('Undo').tap();
 assert.equal(await p.evaluate(()=>state.events.length),1);
 await nav('Today');await tap('Taken now');await p.reload();
 const later=care.locator('.quick-recent').filter({hasText:'Sample'});
 await later.getByText('Undo…').tap();
 await p.locator('#record-sheet').getByText('Cancel').tap();
 assert.equal(await p.evaluate(()=>state.events.length),2);
 await later.getByText('Undo…').tap();
 await p.locator('#record-sheet').getByText('Undo and reopen reminder').tap();
 assert.deepEqual(await p.evaluate(()=>[state.events.length,state.events[0].note,state.responses.length]),[1,'Corrected',1]);
 assert.equal(await care.locator('.quick-now').count(),1);
 assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'guided setup, overnight hours, one tap, undo, site change, amend and duplicate guard');
 }finally{await browser.close();}
}
(async()=>{for(const e of [chromium,webkit])await run(e);})().catch(e=>{console.error(e);process.exitCode=1;});
