'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function check(engine) {
  const browser=await engine.launch(engine===chromium?
    {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,timezoneId:'Australia/Sydney'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(5000);
    await page.goto(process.env.TEST_URL);
    const tap=selector=>page.locator(selector).first().tap();
    const pageFits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
      ['agenda','app-main','sched-banner'].every(id=>$(id).scrollWidth<=$(id).clientWidth+1));
    await tap('#wt-skip');
    const {gid,start,at2,at3}=await page.evaluate(()=>{
      const time=n=>new Date(Date.now()+n*60000).toISOString();
      const start=time(15);
      const s=newGroup('series','Daily',{sid:'d',startAt:start,repeats:[{every:1,unit:'days'}]});
      const c=newGroup('circuit','Rotation',{sid:'c',startAt:time(28),repeats:[{every:1,unit:'hours'}]});
      const m=addEntry(35,43,{gid:c.gid,noEvent:true});m.label='Left arm';
      addEntry(50,50,{gid:c.gid,noEvent:true});
      const at2=slotAt(s.schedule,s.schedule.repeats[0],1);
      const at3=slotAt(s.schedule,s.schedule.repeats[0],2);
      const g=newGroup('series','Monthly review',{sid:'other',startAt:time(4300),repeats:[{every:1,unit:'months'}]});
      save();renderAll();
      return {gid:s.gid,start,at2,at3};
    });
    const row=page.locator('.agenda-slot');
    const screenshot=async name=>{
      if (process.env.JABBITY_LAYOUT_DIR) await page.screenshot({path:process.env.JABBITY_LAYOUT_DIR+'/'+engine.name()+'-'+name+'.png'});
    };
    assert.equal(await page.locator('.sched-next').count(),1);
    assert.match(await page.innerText('#sched-banner'),/Daily/);
    await screenshot('single');
    await tap('.sched-next');
    await page.waitForSelector('.agenda-controls');
    assert.equal(await row.count(),1);
    assert.equal(await row.first().getAttribute('data-at'),start);
    await tap('[data-agenda=agenda]');
    // Body opens one exact reminder. Returning to all groups resets the filter.
    await page.selectOption('.agenda-filters select','');
    assert.equal(await row.count(),3);
    assert.equal(await row.locator('time').count(),3);
    assert.equal(await page.locator('.agenda-slot .slot-marker.visit-source').innerText(),'Left arm');
    assert.doesNotMatch(await page.innerText('.agenda-list'),/Open group|Group schedule|Lap|Site 1|Manage|#1/);
    assert.match(await page.innerText('.agenda-list'),/in \d/);
    await screenshot('compact');
    await row.nth(1).locator('.slot-group').tap();
    assert.equal(await page.evaluate(()=>groupById(openGroupGid).name),'Rotation');
    await tap('#tab-reminders');
    await row.first().locator('time').tap();
    assert.equal(await page.locator('.agenda-controls').count(),1);
    assert.equal(await page.locator('.future-exceptions').count(),1);
    await row.first().locator('time').tap();
    assert.equal(await page.locator('.agenda-controls').count(),0);
    // A later occurrence moved on top of another should still open the right
    // original when entering through Schedules. The body shows just one.
    await page.evaluate(({gid,at2,at3})=>{
      const s=groupById(gid);
      if (!answerReminder(s,at3,'moved',at2)) throw Error('Could not change a projected time.');
      manageAgendaSlot(s,{at:at3,when:at2});
    },{gid,at2,at3});
    await page.waitForSelector('.agenda-controls');
    assert.equal(await row.count(),2);
    assert.equal(await page.locator('.agenda-slot:has(.agenda-controls)').getAttribute('data-at'),at3);
    await page.setViewportSize({width:320,height:610});
    await page.evaluate(()=>{
      state.settings.uiScale=150;applyUiScale();
      state.groups[1].name='A long group name '.repeat(3);
      openReminders();
    });
    await screenshot('compact-small');
    assert.ok(await pageFits());
    await tap('#tab-body');
    assert.ok(await pageFits());
    await screenshot('single-small');
    // Check that versioned storage cannot carry references inside a preset
    // or silently drop non-text group notes during a restore.
    const result=await page.evaluate(({gid})=>{
      const g=groupById(gid);
      g.notes='Day one\nKeep the usual schedule';
      state.settings.futurePresets=[{kind:'shift',value:55},{kind:'clock',value:'09:30'}];
      const data=JSON.parse(JSON.stringify(backupPayload()));
      const original=decodeStore(data);
      const invalid=[{kind:'shift',value:1,gid}, {kind:'shift',value:0}, {kind:'shift',value:0.5},
        {kind:'clock',value:'24:00'}, {kind:'clock',value:'9:60'}, {kind:'shift',value:-525601}];
      let refused=0;
      for (const item of invalid) {
        data.settings.futurePresets=[item];
        try { decodeStore(data); } catch (_) {refused++;}
      }
      data.settings.futurePresets=[];
      data.groups.find(o=>o.gid===gid).notes={wrong:true};
      try {decodeStore(data);} catch (_) {refused++;}
      const restored=original.groups.find(o=>o.gid===gid);
      restored.notes='Entry from backup';
      const merged=mergedStore(original).next.groups.find(o=>o.gid===gid);
      return [refused,original.settings.futurePresets.length,merged.notes,prepareUpdateData().status];
    },{gid});
    assert.deepEqual(result,[7,2,'Day one\nKeep the usual schedule\n\n— Imported notes —\nEntry from backup','prepared']);
    await page.reload();
    assert.equal(await page.evaluate(id=>groupById(id).notes,gid),'Day one\nKeep the usual schedule');
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' compact agenda, linked group, single map alert, overlapping occurrences and notes/preset safety');
  } finally {await browser.close();}
}
(async()=>{await check(chromium);await check(webkit)})().catch(e=>{console.error(e);process.exitCode=1;});
