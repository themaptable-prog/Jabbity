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
    assert.match(fixture.series[0],/Medication · Next in 2h/);
    assert.match(fixture.site[0],/Next in 2h/);
    assert.match(fixture.site[1],/Due /);
    assert.deepEqual(fixture.other,['Next —']);
    const labels=await page.evaluate(id=>{const e=byId(id);return markerReminderLines(e,{next:'relative',nextScope:'marker'},eventIndex(),new Date(Date.parse(groupById(e.gid).schedule.startAt)-600000).toISOString());},fixture.mid);
    assert.match(labels.join(),/10m/);
    // A stored new rule must survive cold startup as well as a live edit.
    await page.reload();
    await page.waitForFunction(()=>document.querySelectorAll('#markers .marker').length>0);
    assert.equal(await page.evaluate(()=>ruleById('r-newest').anno.next),'relative');
    // A temporary body-page visibility selection must not hide the group
    // from a widget whose own All groups/group filter is independent.
    await page.evaluate(gid=>{bodyHidden.add(gid);renderStage();showView('settings');showSetPage('Privacy');},fixture.sgid);
    // No private snapshot before a deliberate opt-in.
    assert.ok(await page.evaluate(()=>widgetCalls.every(x=>!x.enabled)));
    await page.locator('#widgets-enable').click();
    await page.locator('#confirm-yes').click();
    await page.waitForFunction(()=>widgetCalls.some(x=>x.enabled && x.maps?.all && x.groups?.length));
    const snap=await page.evaluate(()=>widgetCalls.filter(x=>x.enabled).at(-1));
    assert.equal(snap.agenda.length,2);
    assert.equal(snap.agenda[0].when,Date.parse(fixture.at));
    assert.ok(snap.agenda.some(r=>r.label==='Left site'));
    assert.equal(snap.agenda.find(r=>r.title==='Widget series').gid,fixture.sgid);
    assert.equal(snap.agenda.find(r=>r.title==='Widget circuit').gid,fixture.cgid);
    assert.ok(!JSON.stringify(snap).includes('Never copy this note'));
    const seriesGroup=snap.groups.find(g=>g.gid===fixture.sgid);
    const circuitGroup=snap.groups.find(g=>g.gid===fixture.cgid);
    assert.ok(seriesGroup.front,'temporarily hidden page group remains selectable in widgets');
    assert.equal(seriesGroup.back,'','no back markers in series');
    assert.ok(circuitGroup.front && circuitGroup.back);
    assert.notEqual(snap.maps.all.front,snap.maps.all.back);
    assert.notEqual(seriesGroup.front,circuitGroup.front);
    assert.notEqual(snap.maps.light.front,snap.maps.dark.front);
    assert.equal(snap.groups.length,await page.evaluate(()=>state.groups.length),'include empty groups, too');
    assert.ok(JSON.stringify(snap).length<3000000);
    // Decode the actual images and compare their backgrounds and alpha.
    const pixels=await page.evaluate(async images=>{
      async function pixel(encoded){
        const image=new Image();
        image.src='data:image/'+(encoded.startsWith('iVBOR')?'png':'webp')+';base64,'+encoded;
        await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
        return [...ctx.getImageData(0,0,1,1).data];
      }
      return Promise.all(images.map(pixel));
    },[snap.maps.light.front,snap.maps.dark.front,seriesGroup.front]);
    assert.ok(pixels[0][0]>220 && pixels[1][0]<45);
    assert.equal(pixels[2][3],0,'marker layer is transparent outside its marks');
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
    console.log('PASS '+engine.name()+' marker countdowns, widget groups/themes, transparent maps, exact routes, privacy and complete/place');
  } finally {await browser.close();}
}
(async()=>{await run(chromium);if(process.env.JABBITY_CHROMIUM_ONLY!=='1')await run(webkit);})().catch(e=>{console.error(e);process.exitCode=1;});
