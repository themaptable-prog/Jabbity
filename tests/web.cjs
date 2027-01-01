const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=process.env.TEST_URL || 'http://127.0.0.1:8765/';
function serverOffline(offline) {
  return new Promise(resolve=>{process.once('message',resolve);process.send({offline});});
}
async function run(engine) {
  const browser=await engine.launch(engine===chromium ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {});
  try {
    const ctx=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,timezoneId:'Australia/Sydney'});
    const page=await ctx.newPage();
    page.setDefaultTimeout(9000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.locator('#wt-skip').tap();
    await page.evaluate(()=>{
      const group=state.groups[0];
      group.name='Sample, evening';
      group.schedule=Jab.clean('schedule',{dayClock:'local',startAt:new Date(Date.now()+3600000).toISOString(),repeats:[{unit:'days',every:1}]});
      addEntry(47,43);save();renderAll();
    });
    // Taps on the back should not find an invisible front marker at the same coordinates.
    assert.equal(await page.evaluate(()=>{
      const marker=state.entries[0];
      state.settings.tapSlop=100;
      const point=()=>{
        const e=document.querySelector('#markers').getScreenCTM();
        const p=new DOMPoint(marker.x/100*FIG_W,marker.y/100*FIG_H).matrixTransform(e);
        return markerNear({clientX:p.x,clientY:p.y,target:stage});
      };
      const front=point()===marker.id;
      setSide('back');
      return front && point()===null;
    }),true);
    await page.locator('#tab-settings').tap();
    await page.locator('#set-chips button').filter({hasText:'Reminders'}).tap();
    await page.locator('#reminder-settings-link').tap();
    assert.match(await page.locator('#reminders').innerText(),/In-app reminders/);
    if (engine===chromium) {
      await page.locator('[data-agenda=schedules]').tap();
      const file=page.waitForEvent('download');
      await page.getByRole('button',{name:'Save calendar file'}).tap();
      await page.getByRole('button',{name:'Export times only'}).tap();
      const cal=fs.readFileSync(await (await file).path(),'utf8');
      assert.equal(cal.match(/BEGIN:VEVENT/g).length,30);
      assert.equal(cal.match(/BEGIN:VALARM/g).length,30);
      assert.ok(!cal.includes('Site')&&!cal.includes('Sample'));
      const detailed=page.waitForEvent('download');
      await page.getByRole('button',{name:'Save calendar file'}).tap();
      await page.getByRole('button',{name:'Export with details'}).tap();
      const full=fs.readFileSync(await (await detailed).path(),'utf8');
      assert.ok(full.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
      assert.ok(full.includes('SUMMARY:Sample\\, evening'));
      assert.ok(!full.includes('Open Jabbity to review your schedule'));
      assert.ok(cal.endsWith('END:VCALENDAR\r\n'));
    }
    await page.locator('#tab-history').tap();
    await page.locator('#tab-reports').tap();
    assert.equal(await page.evaluate(()=>reportData().events.length),1);
    assert.equal(await page.evaluate(()=>csvEscape(' =1+2')),"' =1+2");
    await page.evaluate(()=>{
      toast('First message');
      const target=$('toast');
      for (const [type,x] of [['pointerdown',160],['pointermove',30],['pointerup',5]])
        target.dispatchEvent(new PointerEvent(type,{clientX:x,pointerId:99,button:0}));
      toast('Second message');
    });
    await page.waitForTimeout(350);
    assert(await page.locator('#toast').isVisible());
    assert.equal(await page.locator('#toast').innerText(),'Second message');
    await page.waitForFunction(()=>document.getElementById('offline-status').textContent.includes('ready offline'));
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await serverOffline(true);
    await page.reload();
    await page.waitForFunction(()=>typeof openReminders==='function');
    assert.equal(await page.evaluate(()=>state.events.length),1);
    assert.equal(await page.evaluate(()=>state.groups[0].schedule.dayClock),'local');
    await serverOffline(false);
    await page.goto(new URL('dist/?layout=classic',url).href);
    await page.waitForFunction(()=>typeof openReminders==='function');
    assert.equal(await page.evaluate(()=>state.events.length),1);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' offline reload, modular and bundled startup, map, reminders, reports and swipe replacement');
  } finally {await browser.close();}
}
(async()=>{await run(chromium);await run(webkit);})().catch(err=>{console.error(err);process.exitCode=1;});
