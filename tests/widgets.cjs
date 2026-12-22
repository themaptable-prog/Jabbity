'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine) {
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
  try {
    const page=await browser.newPage({viewport:{width:390,height:820},isMobile:true,hasTouch:true,timezoneId:'Australia/Sydney'});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.widgetCalls=[];
      window.widgetListeners={};
      window.JabbityNative={platform:'android',widgets:{
        publish:async({snapshot})=>{widgetCalls.push(JSON.parse(snapshot));},
        consumeRoute:async()=>({}),
        addListener:async(name,callback)=>{widgetListeners[name]=callback;}
      },app:{addListener:async()=>{},getLaunchUrl:async()=>({})}};
    });
    await page.goto(process.env.TEST_URL);
    await page.locator('#wt-skip').tap();
    const fixture=await page.evaluate(()=>{
      const now=new Date().toISOString(), future=new Date(Date.now()+2*3600000).toISOString();
      const g=newGroup('series','Widget series',{sid:'widget-series',startAt:future,repeats:[{every:1,unit:'days'}]});
      const m=addEntry(44,41,{gid:g.gid,noEvent:true});m.label='Old site';g.notes='Never copy this note';
      const c=newGroup('circuit','Widget circuit',{sid:'widget-circuit',startAt:future,repeats:[{every:1,unit:'days'}]});
      c.rotation.state='placing';
      const a=addEntry(25,30,{gid:c.gid,noEvent:true});a.label='Left site';
      const b=addEntry(71,50,{gid:c.gid,noEvent:true});b.side='back';
      closeCircuit(c);setLoopCount(c,1);
      const r=ruleById('r-next-up');r.anno.next='both';r.anno.nextAt='above';r.anno.nextScope='marker';
      const sr=ruleById('r-newest');g.styleId='s-numbered';sr.anno.next='relative';sr.anno.nextScope='group';sr.anno.nextAt='below';
      const expected=nextInSet(c).id;
      const q=(e,scope='marker',clock=now)=>markerReminderLines(e,{next:'both',nextScope:scope},eventIndex(),clock);
      const result={series:q(m,'group'),site:q(byId(expected)),other:q(expected===a.id?b:a),at:future,sgid:g.gid,cgid:c.gid,mid:expected};
      const before=JSON.stringify([state.entries,state.events,state.groups,state.responses]);save();renderAll();
      return result;
    });
    assert.match(fixture.series[0],/Group · Next in 2h/);
    assert.match(fixture.site[0],/Next in 2h/);
    assert.match(fixture.site[1],/Due /);
    assert.deepEqual(fixture.other,['Next —']);
    const labels=await page.evaluate(id=>{const e=byId(id);return markerReminderLines(e,{next:'relative',nextScope:'marker'},eventIndex(),new Date(Date.parse(groupById(e.gid).schedule.startAt)-600000).toISOString());},fixture.mid);
    assert.match(labels.join(),/10m/);
    // A stored new rule must survive cold startup as well as a live edit.
    await page.reload();
    await page.waitForFunction(()=>document.querySelectorAll('#markers .marker').length>0);
    assert.equal(await page.evaluate(()=>ruleById('r-newest').anno.next),'relative');
    await page.evaluate(()=>{showView('settings');showSetPage('Privacy');});
    // No private snapshot before a deliberate opt-in.
    assert.ok(await page.evaluate(()=>widgetCalls.every(x=>!x.enabled)));
    await page.locator('#widgets-enable').click();
    await page.locator('#confirm-yes').click();
    await page.waitForFunction(()=>widgetCalls.some(x=>x.enabled && x.front && x.back));
    const snap=await page.evaluate(()=>widgetCalls.filter(x=>x.enabled).at(-1));
    assert.equal(snap.agenda.length,2);
    assert.equal(snap.agenda[0].when,Date.parse(fixture.at));
    assert.ok(snap.agenda.some(r=>r.label==='Left site'));
    assert.ok(!JSON.stringify(snap).includes('Never copy this note'));
    const png=Buffer.from(snap.front,'base64'), back=Buffer.from(snap.back,'base64');
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.notDeepEqual(png,back,'front and back are independently rendered');
    const before=await page.evaluate(()=>JSON.stringify([state.entries,state.events,state.groups,state.responses]));
    await page.evaluate(()=>widgetListeners.widgetOpened({route:'body:back'}));
    assert.equal(await page.evaluate(()=>side),'back');
    assert.equal(await page.evaluate(()=>JSON.stringify([state.entries,state.events,state.groups,state.responses])),before);
    const series=snap.agenda.find(x=>x.title==='Widget series');
    await page.evaluate(route=>widgetListeners.widgetOpened({route}),series.route);
    await page.locator('.agenda-controls').waitFor();
    assert.equal(await page.locator('.agenda-slot').getAttribute('data-at'),fixture.at);
    // Shortcut does not record until the user explicitly completes and confirms.
    await page.locator('.place-shortcut').click();
    assert.equal(await page.evaluate(()=>JSON.stringify([state.entries,state.events,state.groups,state.responses])),before);
    await page.locator('.complete-place').click();
    await page.locator('#confirm-no').click();
    assert.equal(await page.evaluate(()=>JSON.stringify([state.entries,state.events,state.groups,state.responses])),before);
    await page.locator('.complete-place').click();
    await page.locator('#confirm-yes').click();
    await page.waitForFunction(()=>!!pendingPlacement);
    const record=await page.evaluate(()=>pendingRecord(pendingPlacement));
    assert.ok(record.pendingLocation);
    assert.equal(record.gid,fixture.sgid);
    await page.evaluate(()=>placePendingAt(pendingPlacement,{side:'front',x:40,y:42}));
    await page.waitForFunction(()=>!pendingPlacement);
    assert.equal(await page.evaluate(id=>state.events.filter(e=>e.eid===id).length,record.eid),1);
    await page.evaluate(()=>{showView('settings');showSetPage('Privacy');});
    await page.locator('#widgets-enable').click();
    await page.waitForFunction(()=>widgetCalls.at(-1)?.enabled===false);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' marker countdowns, exact widget routes, privacy, snapshots and complete/place');
  } finally {await browser.close();}
}
(async()=>{await run(chromium);await run(webkit);})().catch(e=>{console.error(e);process.exitCode=1;});
