'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine) {
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:740},timezoneId:'Australia/Sydney'});
    page.setDefaultTimeout(7000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.TEST_URL);
    const tap=s=>page.locator(s).first().tap();
    await tap('#wt-skip');
    const id=await page.evaluate(()=>{
      const g=newGroup('series','Daily check',{sid:'daily',startAt:new Date(Date.now()+4*3600000).toISOString(),
        repeats:[{every:24,unit:'hours'}],endsAfter:4});
      setActiveGroup(g.gid);save();renderAll();return g.gid;
    });
    const map=async()=>{
      const b=await page.locator('#stage').boundingBox();
      await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
    };
    const stateOf=()=>page.evaluate(gid=>{
      const g=groupById(gid),ev=state.events.at(-1),now=ev?.at||new Date().toISOString();
      return [state.events.length,state.responses.length,g.schedule.shifts?.length||0,
        ...upcomingSlots(g,now,4).map(at=>Math.round((Date.parse(at)-Date.parse(now))/3600000))];
    },id);
    await map();
    await page.locator('#timing-dialog').waitFor();
    if (process.env.CAPTURE_TEST) await page.screenshot({path:'/tmp/early-'+engine.name()+'.png'});
    assert.equal(await page.locator('.timing-row').count(),3);
    assert.equal(await page.locator('#timing-dialog').evaluate(n=>n.scrollWidth<=n.clientWidth),true);
    await tap('.timing-cancel');assert.deepEqual(await stateOf(),[0,0,0,4,28,52,76]);
    for (const [complete,shift,expected] of [
      [false,false,[1,0,0,4,28,52,76]], [true,false,[1,1,0,28,52,76]],
      [false,true,[1,0,1,4,24,48,72]], [true,true,[1,1,1,24,48,72]]
    ]) {
      await map();
      if (!complete) await tap('button:has-text("Leave open")');
      if (shift) await tap('button:has-text("From this record")');
      await tap('.timing-save');
      if (shift) {assert.equal((await stateOf())[0],0);await tap('.timing-save');}
      assert.deepEqual(await stateOf(),expected);
      await page.evaluate(()=>undo());
      assert.deepEqual(await stateOf(),[0,0,0,4,28,52,76]);
    }
    await page.evaluate(()=>redo());
    await page.reload();
    assert.deepEqual(await stateOf(),[1,1,1,24,48,72]);
    await page.evaluate(gid=>openReminders({gid,mode:'upcoming'}),id);
    await tap('.manage-reminder');await tap('.record-timing');await tap('.timing-save');
    assert.deepEqual(await stateOf(),[2,2,1,48,72]);
    assert.equal(await page.evaluate(()=>state.events.at(-1).pendingLocation),true);
    await page.evaluate(()=>{
      const eq=(a,b,msg)=>{if(JSON.stringify(a)!==JSON.stringify(b)) throw Error(msg+' '+JSON.stringify([a,b]));};
      const at=n=>new Date(Date.parse('2026-10-02T22:00:00Z')+n*3600000).toISOString();
      const sc={startAt:at(0),sid:'test',dayClock:'local',timeZone:'Australia/Sydney',repeats:[{unit:'days',every:1}]};
      const group=newGroup('series','DST',sc);
      const plan=recordTiming.draft(group,{at:at(0),when:at(0)},at(2),true,true);
      eq(plan.preview.map(x=>x.when),[at(25),at(49),at(73)],'late DST');
      recordTiming.apply(plan,{eid:'fake'});state.responses.pop();
      const second=recordTiming.draft(group,plan.preview[0],at(24),true,true);
      eq(second.preview[0].when,at(48),'second shift');
      const clock=second.next;
      for (let i=0;i<7;i++) {
        const t=slotAt(clock,clock.repeats[0],i);
        eq(slotsBy(clock,clock.repeats[0],t),i+1,'inverse');
        eq(slotsBefore(clock,clock.repeats[0],t),i,'previous');
      }
      const extra=newGroup('series','Exception',sc);
      changeReminderInstance(extra,at(23),'moved',at(24));
      eq(recordTiming.draft(extra,{at:at(0),when:at(0)},at(-1),true,true),null,'future exception');
      const r=newGroup('series','Rolling',{...sc,anchor:'rolling'});
      const row=reminderInstances(r,at(20),1).upcoming[0];
      const keep=recordTiming.draft(r,row,at(20),true,false);
      const ev={eid:'rolling',at:at(20),gid:r.gid,mid:NO_MARKER_ID,amount:1};
      state.events.push(ev);recordTiming.apply(keep,ev);
      eq(nextDue(r,at(20)),at(47),'rolling retained');
      const migrated=JSON.parse(JSON.stringify(state));
      migrated.schema=15;delete migrated.groups.find(x=>x.name==='DST').schedule.shifts;
      eq(decodeStore(migrated).schema,16,'old store');
      const invalid=structuredClone(state);
      invalid.groups.find(x=>x.name==='DST').schedule.shifts[0].origin=at(-50);
      let refused=false;try{decodeStore(invalid);}catch{refused=true;}
      eq(refused,true,'bad timing data');
    });
    await page.reload();
    const countdown=await page.evaluate(()=>{
      const g=newGroup('countdown','Course step',{sid:'step',startAt:new Date(Date.now()+3600000).toISOString(),repeats:[{unit:'days',every:1}]});
      g.start=2;
      setActiveGroup(g.gid);save();renderAll();
      showView('settings');showSetPage('Groups');openGroupDetail(g.gid);
      return g.gid;
    });
    await tap('.timing-settings summary');
    await page.locator('.timing-settings select').first().selectOption('extra');
    await page.locator('.timing-settings input').first().fill('120');
    await tap('.timing-settings button');
    await page.reload();
    await page.evaluate(gid=>{showView('body');setActiveGroup(gid);renderAll();},countdown);
    await page.evaluate(()=>{addEntry(23,41,{manualTap:true});});
    assert.deepEqual(await page.evaluate(gid=>{
      const g=groupById(gid);
      return [g.earlyRule,g.earlyMinutes,courseProgress(g),eventsOfGroup(gid).length,!!nextDue(g,new Date().toISOString())];
    },countdown),['extra',120,0,1,true]);
    await page.evaluate(()=>{
      const g=newGroup('tally','Tap counter',{sid:'t',startAt:new Date(Date.now()+3600000).toISOString(),repeats:[{unit:'hours',every:2}]});
      const m=addEntry(20,35,{gid:g.gid,noEvent:true});
      m.tallyAmount=3;g.schedule.targetMid=m.id;
      setActiveGroup(g.gid);save();renderAll();clickOnMarker(m.id);
    });
    await tap('.timing-save');
    assert.deepEqual(await page.evaluate(()=>[state.events.at(-1).amount,state.responses.at(-1).amount]),[3,3]);
    await page.evaluate(()=>{
      const g=newGroup('circuit','Course',{sid:'c',startAt:new Date(Date.now()+600000).toISOString(),repeats:[{unit:'hours',every:2}]});
      for (const x of [20,30]) addEntry(x,30,{gid:g.gid,noEvent:true});
      setActiveGroup(g.gid);save();renderAll();clickOnMarker(nextInSet(g).id);
    });
    await tap('button:has-text("Leave open")');await tap('.timing-save');
    assert.equal(await page.evaluate(()=>state.groups.at(-1).rotation.usedCount),0);
    await page.evaluate(()=>clickOnMarker(nextInSet(state.groups.at(-1)).id));
    await tap('.timing-save');
    assert.equal(await page.evaluate(()=>state.groups.at(-1).rotation.usedCount),1);
    await page.evaluate(()=>{
      const g=state.groups.at(-1);
      clickOnMarker(nextInSet(g).id);
      window.save=()=>false;
    });
    const before=await page.evaluate(()=>JSON.stringify(state));
    await tap('.timing-save');assert.equal(await page.evaluate(()=>JSON.stringify(state)),before);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' early/late, four choices, preview, cancel, undo, reload, DST, repeated shifts, rollback, agenda, circuit');
  } finally {await browser.close();}
}
(async()=>{await run(chromium);await run(webkit)})().catch(e=>{console.error(e);process.exitCode=1;});
