'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');

async function check(engine) {
  const browser=await engine.launch(engine===chromium ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:812},timezoneId:'Australia/Sydney'});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(6500);
    await page.goto(process.env.TEST_URL);
    const tap=selector=>page.locator(selector).first().tap();
    const choose=text=>page.locator('#agenda').getByText(text,{exact:true}).first().tap();
    const open=(gid,mode='due')=>page.evaluate(({gid,mode})=>openReminders({gid,mode}),{gid,mode});
    const manage=()=>tap('.manage-reminder');
    const apply=async()=>{await choose('Save defaults');await tap('#confirm-yes');};
    await tap('#wt-skip');
    const ids=await page.evaluate(()=>{
      const make=(type,extra={})=>newGroup(type,'Test '+type,{sid:'test-'+type,startAt:new Date(Date.now()-120000).toISOString(),
        repeats:[{unit:'days',every:1}],...extra});
      const s=make('series'),c=make('circuit'),g=make('tally',{amountMode:'ask',unit:'mL'}),d=make('countdown');
      d.start=1;
      for (const [x,label] of [[30,'Left'],[50,'Right']]) {
        const m=addEntry(x,40,{gid:c.gid,noEvent:true});m.label=label;
      }
      g.tally.unit='mL';
      const m=addEntry(33,33,{gid:g.gid,noEvent:true});m.label='Glass';
      g.schedule.targetMid=m.id;
      save();renderAll();
      return [s,c,g,d].map(row=>row.gid);
    });
    const [series,ring,tally,course]=ids;
    await open(series,'schedules');
    await choose('App defaults');
    await page.selectOption('#snooze-preset','gradual');
    await apply();
    assert.deepEqual(await page.evaluate(()=>state.settings.snooze.steps),[10,30,60]);
    await choose('Medication defaults');
    await page.selectOption('#snooze-preset','custom');
    await tap('[aria-label="Remove delay 3"]');await tap('[aria-label="Remove delay 2"]');
    await page.fill('.snooze-row input','5');
    await choose('+ Add delay');
    await page.locator('.snooze-row input').last().fill('15');
    await page.selectOption('#snooze-end','ask');
    await apply();
    assert.deepEqual(await page.evaluate(ids=>ids.map(gid=>snoozeRuleFor(groupById(gid)).steps),ids),
      [[5,15],[10,30,60],[10,30,60],[10,30,60]]);
    await open(series);
    await manage();
    assert.match(await page.innerText('.snooze'),/Snooze 5 min/);
    await tap('.snooze');
    await page.reload();
    await open(series,'upcoming');
    await manage();
    assert.match(await page.innerText('.snooze'),/Snooze 15 min/);
    await tap('.snooze');
    await manage();
    assert.equal(await page.locator('.snooze').count(),0);
    assert.equal(await page.locator('.custom-minutes').isVisible(),true);
    await tap('.mark-done');
    assert.match(await page.innerText('.review-item'),/Originally due/);
    const original=await page.evaluate(()=>state.events[0].at);
    await tap('.place-pending');
    const map=await page.locator('#stage').boundingBox();
    await page.touchscreen.tap(map.x+map.width/2,map.y+map.height/2);
    assert.deepEqual(await page.evaluate(()=>[state.events.length,state.events[0].at,state.events[0].pendingLocation,
      state.responses.map(r=>r.kind)]),[1,original,false,['snoozed','snoozed','actioned']]);
    await open(series,'upcoming');
    await manage();
    assert.match(await page.innerText('.snooze'),/Snooze 5 min/);

    await open(tally,'review');
    await tap('.review-decision');
    await tap('.mark-done');
    assert.equal(await page.evaluate(()=>state.events.length),1);
    await page.fill('.reply-amount','275');
    await tap('.mark-done');
    assert.deepEqual(await page.evaluate(()=>[state.events.length,state.events.at(-1).amount,state.responses.at(-1).unit]),[2,275,'mL']);

    await open(ring);
    await manage();
    await tap('.snooze');
    await page.evaluate(gid=>{groupById(gid).rotation.order.reverse();save();},ring);
    await open(ring,'upcoming');
    await manage();
    assert.match(await page.innerText('.agenda-controls'),/Current target.*Right/);
    await tap('.mark-ignored');
    await tap('#confirm-no');
    assert.equal(await page.evaluate(()=>state.responses.at(-1).kind),'snoozed');
    await tap('.mark-ignored');
    await tap('#confirm-yes');
    await tap('[data-agenda=review]');
    assert.match(await page.innerText('.review-item'),/Right/);
    await tap('.review-dismiss');
    assert.equal(await page.locator('.review-item').count(),0);
    await tap('[data-agenda=history]');
    assert.equal(await page.evaluate(()=>state.responses.at(-1).kind),'ignored');
    await tap('.agenda-correct summary');
    await choose('Record completion');
    await tap('#confirm-yes');
    assert.match(await page.locator('.agenda-item').first().innerText(),/Corrected from skip/);
    assert.deepEqual(await page.evaluate(gid=>[nextInSet(groupById(gid)).label,eventsOfGroup(gid).length],ring),['Left',1]);

    await open(course);
    await manage();await tap('.mark-ignored');
    assert.equal(await page.evaluate(gid=>courseProgress(groupById(gid)),course),0);
    await open(course,'upcoming');
    await manage();await tap('.mark-done');
    assert.match(await page.innerText('.review-item'),/Step 1/);
    await tap('.undo-completion');await tap('#confirm-no');
    assert.equal(await page.evaluate(gid=>courseProgress(groupById(gid)),course),1);
    await tap('.undo-completion');await tap('#confirm-yes');
    assert.equal(await page.evaluate(gid=>courseProgress(groupById(gid)),course),0);
    await manage();await tap('.mark-done');
    await page.reload();await open(course,'review');
    assert.deepEqual(await page.evaluate(gid=>[courseProgress(groupById(gid)),scheduleStopped(groupById(gid))],course),[1,true]);
    assert.equal(await page.locator('.place-pending').count(),1);
    await open(series,'schedules');
    await tap('.edit-schedule');
    await tap('#reminder-advanced summary');await tap('#reminder-add-interval');
    await page.selectOption('.extra-interval select','hours');
    await page.fill('.extra-interval input','8');
    await tap('#reminder-save');await tap('#confirm-yes');
    assert.deepEqual(await page.evaluate(gid=>groupById(gid).schedule.repeats.map(r=>[r.unit,r.every]),series),[['days',1],['hours',8]]);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' mobile reminder replies, inherited snoozes, marker placement, changed targets and corrections');
  } finally { await browser.close(); }
}
(async()=>{await check(chromium);await check(webkit)})().catch(e=>{console.error(e);process.exitCode=1;});
