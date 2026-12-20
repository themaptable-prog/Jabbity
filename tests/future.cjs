'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');

async function check(engine) {
  const browser=await engine.launch(engine===chromium ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:812},timezoneId:'Australia/Sydney',serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(8500);
    await page.clock.setFixedTime(new Date('2026-10-01T08:00:00+10:00'));
    await page.goto(process.env.TEST_URL);
    const tap=async (selector,n=0)=>{
      const el=page.locator(selector).nth(n);
      await el.evaluate(node=>node.scrollIntoView({block:'center'}));
      await el.tap();
    };
    const open=async (gid,rid='primary')=>{
      await page.evaluate(({gid,rid})=>openReminders({gid,sourceId:rid,mode:'schedules'}),{gid,rid});
      await tap('.agenda-series .future-exceptions');
    };
    const choose=i=>tap('.future-slot',i);
    const times=()=>page.evaluate(()=>reminderInstances(state.groups.find(g=>g.name==='Series'),new Date().toISOString()).upcoming);
    const apply=()=>tap('#future-apply');
    const go=async()=>{await apply();await tap('#confirm-yes');};
    const fits=()=>page.evaluate(()=>['agenda','app-main','reminders'].every(id=>$(id).scrollWidth <= $(id).clientWidth+2));
    await tap('#wt-skip');
    const ids=await page.evaluate(()=>{
      const sc=sid=>({sid,startAt:new Date(2026,9,1,8,30).toISOString(),dayClock:'local',repeats:[{every:1,unit:'days'}],endsAfter:24});
      const g=newGroup('series','Series',sc('series'));
      g.followUps=[Jab.clean('followUp',{rid:'follow',title:'Review',schedule:sc('follow')})];
      const course=newGroup('countdown','Course',sc('course'));
      course.start=4;
      const ring=newGroup('circuit','Ring',sc('ring'));
      [12,23,34].forEach(x=>addEntry(x,20,{gid:ring.gid,noEvent:true}));
      const roll=newGroup('series','Rolling',{...sc('roll'),anchor:'rolling'});
      const autumn=newGroup('series','Autumn',{...sc('autumn'),startAt:new Date(2027,3,4,8,30).toISOString()});
      save();renderAll();
      return [g,course,ring,roll,autumn].map(o=>o.gid);
    });
    const [series,course,ring,roll,autumn]=ids;
    const before=await times();
    assert.equal(before.length,24);
    await open(series);
    assert.equal(await page.locator('.future-slot').count(),10);
    await choose(0);await tap('#future-next');await choose(1);
    await page.fill('#future-from','2026-10-21');
    assert.equal(await page.locator('.future-slot').count(),4);
    assert.equal(await page.locator('.future-slot').first().getAttribute('data-at'),before[20].at);
    await choose(0);await apply();
    assert.equal(await page.locator('.future-change').count(),3);
    await page.selectOption('#future-rule','earlier');
    assert.equal(await page.isDisabled('#future-apply'),true,'moving in the past is refused');
    await page.selectOption('#future-rule','later');
    await apply();await tap('#confirm-no');
    assert.deepEqual(await times(),before,'cancel keeps times');
    await page.evaluate(()=>{window.realFutureSave=window.save;window.save=()=>false;});
    await go();
    assert.equal(await page.evaluate(()=>state.responses.length),0);
    assert.deepEqual(await times(),before,'failed batch has no partial writes');
    await page.evaluate(()=>{window.save=window.realFutureSave;});
    await go();
    const changed=await times();
    assert.deepEqual(changed.map(r=>r.at),before.map(r=>r.at));
    for (let i=0;i<24;i++) assert.equal(Date.parse(changed[i].when)-Date.parse(before[i].when),[0,11,20].includes(i)?3600000:0);
    assert.deepEqual(await page.evaluate(()=>[state.responses.length,state.events.length,state.settings.futurePresets]),[3,0,[{kind:'shift',value:60}]]);
    await page.evaluate(()=>undo());
    assert.deepEqual(await times(),before);
    await page.evaluate(()=>redo());
    assert.deepEqual(await times(),changed);
    await page.reload();
    assert.deepEqual(await times(),changed);
    const older=await page.evaluate(()=>JSON.stringify(backupPayload()));
    assert.deepEqual(JSON.parse(older).settings.futurePresets,[{kind:'shift',value:60}]);
    await page.clock.setFixedTime(new Date('2026-10-01T08:01:00+10:00'));
    await open(series);
    await page.selectOption('#future-filter','changed');
    assert.equal(await page.locator('.future-slot').count(),3);
    await tap('#future-all');await tap('#future-clear');assert.equal(await page.isDisabled('#future-apply'),true);
    await choose(1);await apply();await page.selectOption('#future-rule','restore');await go();
    assert.deepEqual((await times())[11],before[11]);
    assert.deepEqual(await page.evaluate(()=>[state.responses.length,state.responses.at(-1).to===state.responses.at(-1).at]),[4,true]);
    // Reconcile a restored time regardless of which device has the newer copy.
    assert.deepEqual(await page.evaluate(({series,older})=>{
      const original=state;
      const fold=incoming=>{
        const {next}=mergedStore(incoming);
        return [next.groups.find(g=>g.gid===series).schedule.changes.map(c=>c.at),next.responses.length];
      };
      try {
        const previous=decodeStore(JSON.parse(older));
        const left=fold(previous);
        state=decodeStore(JSON.parse(older));
        return [left,fold(JSON.parse(JSON.stringify(original)))];
      } finally {state=original;}
    },{series,older}),Array(2).fill([[before[0].at,before[20].at],4]));
    await open(series,'follow');
    await choose(3);await apply();
    await page.selectOption('#future-rule','clock');
    await page.fill('#future-clock','02:30');
    assert.equal(await page.isDisabled('#future-apply'),true,'DST gap is not silently normalised');
    await page.fill('#future-clock','09:45');await go();
    assert.deepEqual(await page.evaluate(()=>{
      const r=state.responses.at(-1);
      return [r.rid,toLocalInput(r.to),r.eid,r.mid,state.events.length,state.settings.futurePresets[0]];
    }),['follow','2026-10-04T09:45:00',null,null,0,{kind:'clock',value:'09:45'}]);
    for (const gid of [course,ring]) {
      await open(gid);await choose(1);await apply();
      await page.selectOption('#future-rule','preset-0');await go();
      assert.deepEqual(await page.evaluate(()=>{
        const r=state.responses.at(-1);
        return [r.gid,r.mid,r.step,r.pos,r.lap,toLocalInput(r.to),state.events.length];
      }),[gid,null,null,null,null,'2026-10-02T09:45:00',0]);
    }
    await open(autumn);await choose(0);await apply();
    await page.fill('#future-amount','24');
    assert.match(await page.innerText('#future-overlap'),/share one alert/);
    await page.selectOption('#future-rule','clock');
    await page.fill('#future-clock','02:30');
    assert.equal(await page.isDisabled('#future-apply'),true,'DST fold requires a precise relative shift');
    await tap('#future-close');
    await open(roll);
    assert.equal(await page.locator('.future-slot').count(),1);
    await choose(0);await apply();
    await page.fill('#future-amount','24');
    assert.equal(await page.isDisabled('#future-apply'),true);
    await page.fill('#future-amount','1');await go();
    assert.equal(await page.evaluate(()=>state.responses.at(-1).gid),roll);
    await page.setViewportSize({width:320,height:700});
    await page.evaluate(()=>{state.settings.uiScale=150;applyUiScale();});
    await open(series);assert.equal(await fits(),true,'picker fits at 150%');
    await choose(1);await apply();
    assert.equal(await fits(),true,'review fits at 150%');
    await apply();
    await page.evaluate(gid=>{const g=groupById(gid);g.schedule={...g.schedule};},series);
    const n=await page.evaluate(()=>state.responses.length);
    await tap('#confirm-yes');
    assert.equal(await page.evaluate(()=>state.responses.length),n,'stale schedule refused');
    assert.match(await page.innerText('.future-editor [role=alert]'),/changed/);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' future exception batches, restore, presets, merge, DST, turns, rollback and narrow layouts');
  } finally {await browser.close();}
}
(async()=>{await check(chromium);await check(webkit);})().catch(e=>{console.error(e);process.exitCode=1;});
