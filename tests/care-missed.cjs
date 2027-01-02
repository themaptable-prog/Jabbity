const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');

async function run(engine){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
  try{
    const p=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(process.env.TEST_URL);
    const care=p.locator('#view-care'),missed=care.locator('.missed .taken-on-time');
    const nav=t=>p.locator('.care-nav').getByText(t,{exact:true}).tap();
    const yesterday=await p.evaluate(()=>{
      const at=new Date(Date.now()-86460000).toISOString();
      const g=newGroup('series','Daily test',{sid:'s1',startAt:at,repeats:[{unit:'days',every:1}],allowance:5});
      g.stock=10;g.countedFrom=new Date(Date.now()-3600000).toISOString();g.refillAt=2;
      g.trackSite=false;g.use='dose';g.quantity={unit:'tablet',mode:'default',value:1,missing:'exclude'};
      save();renderAll();
      return {at,label:reminderDate(at)};
    });
    assert.equal(await missed.textContent(),'Taken on time');
    assert.equal(await care.locator('.due .taken-on-time').count(),0);
    await care.locator('.due').getByText('Time or amount',{exact:true}).tap();await p.locator('.record-save').tap();
    const later=await p.evaluate(()=>({eid:state.events[0].eid,time:state.events[0].at,next:collectReminderTimes(state.groups.at(-1),new Date().toISOString(),1,0).upcoming[0].at}));
    await missed.tap();
    const text=await p.locator('#record-sheet').textContent();
    assert.ok(text.includes('Daily test')&&text.includes('1 tablet')&&text.includes(yesterday.label),text);
    await p.locator('#record-sheet footer button').first().tap();
    assert.equal(await p.evaluate(()=>state.events.length),1);
    const start=await p.evaluate(()=>Date.now());
    await missed.tap();await p.locator('.record-save').tap();
    await p.reload();
    assert.equal(await missed.count(),0);
    const result=await p.evaluate(at=>{
      const response=state.responses.find(r=>r.at===at&&r.kind==='actioned');
      const ev=state.events.find(v=>v.eid===response.eid);
      const next=collectReminderTimes(state.groups.at(-1),new Date().toISOString(),1,0).upcoming[0].at;
      return {response,ev,next,events:state.events};
    },yesterday.at);
    assert.equal(result.events.length,2);
    assert.equal(result.events.find(e=>e.eid===later.eid).at,later.time);
    assert.equal(result.next,later.next);
    assert.equal(result.ev.at,yesterday.at);
    assert.equal(result.ev.quantity.value,1);
    assert.ok(Date.parse(result.ev.created)>=start&&Date.parse(result.response.changedAt)>=start);
    await nav('Medications');assert.match(await care.innerText(),/9 tablet remaining/);
    await nav('History');assert.match(await care.innerText(),/Saved/);
    await nav('Today');
    const adjusted=await p.evaluate(()=>{
      const iso=h=>new Date(Date.now()-h*3600000).toISOString(),at=iso(8),to=iso(6);
      const g=newGroup('series','Site test',{sid:'s2',startAt:at,repeats:[{unit:'days',every:1}],allowance:1});
      g.use='dose';g.trackSite=true;g.quantity={unit:'mL',mode:'ask',missing:'exclude'};
      save();
      if(!answerReminder(g,at,'moved',to)||!answerReminder(g,at,'snoozed',iso(5))||!answerReminder(g,at,'snoozed',iso(4)))throw Error('fixture');
      renderAll();return {at,to,label:reminderDate(to)};
    });
    await missed.tap();
    await p.locator('#record-sheet .reply-quantity').fill('2.5');
    const msg=await p.locator('#record-sheet').innerText();
    assert.ok(msg.includes(adjusted.label)&&msg.includes('mL'),msg);
    await p.locator('.record-save').tap();
    await nav('Today');
    const event=await p.evaluate(at=>state.events.find(v=>v.eid===state.responses.find(r=>r.at===at&&r.kind==='actioned').eid),adjusted.at);
    assert.equal(event.at,adjusted.to);assert.equal(event.quantity.value,2.5);assert.ok(event.pendingLocation);
    assert.equal(await care.locator('.place').count(),1);
    assert.equal(await missed.count(),0);
    // A competing reply while the confirmation is open must win.
    const at=await p.evaluate(()=>{
      const at=new Date(Date.now()-3600000).toISOString();
      const g=newGroup('series','Race test',{sid:'s3',startAt:at,repeats:[{unit:'days',every:1}],allowance:1});
      g.use='dose';g.trackSite=false;save();renderAll();return at;
    });
    await missed.tap();
    assert.ok(await p.evaluate(at=>answerReminder(state.groups.at(-1),at,'ignored'),at));
    await p.locator('.record-save').tap();
    assert.deepEqual(await p.evaluate(at=>[state.events.length,state.responses.filter(r=>r.at===at).map(r=>r.kind)] ,at),[3,['ignored']]);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'missed dose, cancellation, subsequent dose, timestamps, reload, move, snoozes, amount and site');
  }finally{await browser.close();}
}
(async()=>{for(const engine of [chromium,webkit])await run(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
