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
    const list=page.locator('#agenda .agenda-item');
    const agenda=async mode=>{
      if (['upcoming','due'].includes(mode)) await tap('[data-agenda=agenda]');
      await tap('[data-agenda='+mode+']');
    };
    const manage=()=>tap('.manage-reminder');
    const change=async selector=>{await manage();await tap(selector);};
    const slots=()=>page.evaluate(()=>reminderInstances(reminderSources()[0],new Date().toISOString()).upcoming);
    const confirm=async (second='yes')=>{
      await tap('#confirm-yes');
      assert.equal(await page.locator('#confirm-overlay').isVisible(),true);
      await tap('#confirm-'+second);
    };
    await tap('#wt-skip');
    const times=await page.evaluate(()=>{
      addEntry(36,45);save();renderAll();
      return [1,2,3,4].map(h=>toLocalInput(new Date(Date.now()+h*3600000).toISOString()).slice(0,16));
    });
    await tap('#tab-reminders');
    await tap('#reminder-add');
    await page.locator('#reminder-target').selectOption('record');
    await page.fill('#reminder-title','Follow up <patient>');
    await page.fill('#reminder-time',times[0]);
    await page.selectOption('#reminder-unit','days');
    await page.selectOption('#reminder-ends','count');
    await page.fill('#reminder-count','5');
    await tap('#reminder-save');
    assert.equal(await list.count(),1);
    const baseline=await slots();
    assert.equal(baseline.length,5);
    assert.deepEqual(await page.evaluate(()=>[state.groups[0].followUps[0].eid===state.events[0].eid,state.events.length]),[true,1]);
    await change('.snooze');
    const snoozed=await slots();
    assert.equal(Date.parse(snoozed[0].when)-Date.parse(baseline[0].when),600000);
    assert.deepEqual(snoozed.slice(1),baseline.slice(1));
    await page.reload();
    await tap('#tab-reminders');
    assert.deepEqual(await slots(),snoozed);
    assert.doesNotMatch(await list.first().innerText(),/Snoozed|Manage|Open group/);
    await manage();
    assert.match(await list.first().innerText(),/Snoozed/);
    await page.fill('.move-time',times[1]);
    await tap('.agenda-move button');
    await tap('#confirm-no');
    assert.deepEqual(await slots(),snoozed);
    await tap('.agenda-move button');
    await tap('#confirm-yes');
    const moved=await slots();
    assert.equal(Date.parse(moved[0].when)-Date.parse(baseline[0].when),3600000);
    assert.deepEqual(moved.slice(1),baseline.slice(1));
    await change('.mark-done');
    await change('.mark-ignored');
    assert.deepEqual(await slots(),baseline.slice(2));
    assert.equal(await page.evaluate(()=>state.events.length),1);
    await agenda('history');
    assert.equal(await list.count(),4);
    assert.match(await list.first().innerText(),/Skipped/);
    assert.match(await list.nth(2).innerText(),/Moved/);
    assert.match(await list.nth(3).innerText(),/Snoozed/);
    await list.first().getByText('Reopen').tap();
    await tap('#confirm-yes');
    assert.deepEqual(await slots(),baseline.slice(1));
    await agenda('upcoming');
    await change('.remove-reminder');
    await tap('#confirm-no');
    await tap('.remove-reminder');await confirm('no');
    assert.deepEqual(await slots(),baseline.slice(1));
    await tap('.remove-reminder');await confirm();
    assert.deepEqual(await slots(),baseline.slice(2));
    await agenda('schedules');
    await tap('.edit-schedule');
    await page.fill('#reminder-time',times[2]);
    await tap('#reminder-save');
    await tap('#confirm-no');
    assert.deepEqual(await slots(),baseline.slice(2));
    await tap('#reminder-save');
    await tap('#confirm-yes');
    assert.equal((await slots()).length,5);
    const pause=page.locator('.agenda-series').getByText('Pause series');
    await pause.tap();await tap('#confirm-no');
    assert.equal((await slots()).length,5);
    await pause.tap();await tap('#confirm-yes');
    assert.equal((await slots()).length,0);
    await page.locator('.agenda-series').getByText('Resume series').tap();await tap('#confirm-yes');
    assert.equal((await slots()).length,5);
    await tap('.remove-reminder');await confirm('no');
    assert.equal((await slots()).length,5);
    await tap('.remove-reminder');await confirm();
    assert.deepEqual(await page.evaluate(()=>[state.groups[0].followUps.length,state.events.length]),[0,1]);

    // An overdue one-off can be snoozed to the future, with no new log entries.
    await page.evaluate(()=>{
      const g=state.groups[0];
      g.followUps.push(Jab.clean('followUp',{rid:'test',title:'Overdue',schedule:{
        startAt:new Date(Date.now()-86400000).toISOString(),endsAfter:1,neverAsk:true
      }}));
      save();openReminders({gid:g.gid});
    });
    assert.equal(await page.locator('[data-agenda=due]').getAttribute('aria-pressed'),'true');
    await change('.snooze');
    await agenda('upcoming');
    assert.equal(await list.count(),1);
    assert.equal((await slots())[0].kind,'snoozed');
    await change('.remove-reminder');await confirm();
    assert.equal(await list.count(),0);
    await page.evaluate(()=>{
      const g=state.groups[0];
      g.schedule=Jab.clean('schedule',{startAt:new Date(Date.now()+3600000).toISOString(),dayClock:'local'});
      save();
    });
    assert.equal(await list.count(),1);
    assert.equal(await page.locator('.agenda-more').count(),0);
    assert.equal((await slots()).length,60,'collapsed list leaves the scheduling horizon intact');
    const jump=await page.evaluate(()=>toLocalInput(new Date(Date.now()+90*86400000).toISOString()).slice(0,10));
    await page.fill('.agenda-filters input',jump);
    assert.equal(await list.first().locator('time').evaluate(el=>toLocalInput(el.dateTime).slice(0,10)),jump);
    await tap('.agenda-filters button');
    await manage();
    await page.setViewportSize({width:320,height:720});
    await page.evaluate(()=>{state.settings.uiScale=150;applyUiScale()});
    const fits=()=>page.evaluate(()=>['agenda','app-main','reminders'].every(id=>$(id).scrollWidth <= $(id).clientWidth+2));
    assert.equal(await fits(),true,'narrow control overflow');
    await tap('#reminder-add');
    await page.selectOption('#reminder-unit','months');
    assert.equal(await fits(),true,'narrow editor overflow');
    // Native WebKit select labels may escape their boxes even at the correct
    // element width. Cover the built-in wide-font theme and long group names.
    await tap('#reminder-cancel');
    await page.evaluate(()=>{
      state.settings.theme='terminal';applyTheme();
      state.groups[0].name='A very long group name for the reminder editor';
    });
    await tap('#reminder-add');
    await page.selectOption('#reminder-unit','months');
    assert.equal(await fits(),true,'wide-font narrow editor overflow');
    await page.selectOption('#reminder-purpose','review');
    await page.selectOption('#snooze-preset','custom');
    assert.equal(await fits(),true,'wide-font expanded editor overflow');
    assert.equal(await page.locator('#reminder-purpose').inputValue(),'review');
    await tap('#reminder-cancel');
    assert.equal(await page.locator('input[type="checkbox"],[role="checkbox"],#privacy-cover,#pv-screen').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' follow-up creation, scoped edits, confirm cancellation, completion, history, snooze, reload and phone layout');
  } finally { await browser.close(); }
}
(async()=>{await check(chromium);await check(webkit)})().catch(err=>{console.error(err);process.exitCode=1});
