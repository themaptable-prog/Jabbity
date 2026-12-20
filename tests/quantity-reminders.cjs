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
    const open=(gid,mode='due')=>page.evaluate(({gid,mode})=>openReminders({gid,mode}),{gid,mode});
    const count=()=>page.evaluate(()=>state.events.length);
    const last=()=>page.evaluate(()=>state.events.at(-1));
    await tap('#wt-skip');
    const [series,ring,course]=await page.evaluate(()=>{
      const make=(type,value,mode='default')=>{
        const g=newGroup(type,'Test '+type,{sid:'test-'+type,startAt:new Date(Date.now()-120000).toISOString(),
          repeats:[{unit:'days',every:1}]});
        g.quantity={unit:'units',value,mode,missing:'exclude'};
        return g;
      };
      const s=make('series',1.75,'ask'),c=make('circuit',2),d=make('countdown',1);
      d.start=2;
      const m=addEntry(22,40,{gid:c.gid,noEvent:true});
      m.quantity={unit:'units',value:3.125};
      addEntry(60,40,{gid:c.gid,noEvent:true});
      save(); renderAll();
      return [s,c,d].map(g=>g.gid);
    });

    // A blank or invalid answer cannot consume an occurrence or course step.
    assert.deepEqual(await page.evaluate(gid=>{
      const g=groupById(gid), at=g.schedule.startAt;
      return [undefined,{value:2,unit:'mL'},{value:0.00001,unit:'units'},{value:-1,unit:'units'}]
        .map(quantity=>answerReminder(g,at,'actioned',null,{quantity}));
    },series),[false,false,false,false]);
    await open(series,'review');
    await tap('.review-decision');
    await tap('.mark-done');
    assert.equal(await count(),0);
    await tap('.reply-use-default');
    assert.equal(await page.inputValue('.reply-quantity'),'1.75');
    await page.fill('.reply-quantity','0,125');
    await tap('.mark-done');
    assert.equal((await last()).pendingLocation,true);
    assert.deepEqual((await last()).quantity,{value:.125,unit:'units'});
    assert.match(await page.innerText('.review-item'),/0\.125 units/);
    await tap('.edit-reply-quantity');
    await page.fill('#quantity-value','0');
    await tap('#quantity-accept');
    assert.match(await page.innerText('.review-item'),/0 units/);
    const before=await last();
    await page.evaluate(gid=>{
      groupById(gid).quantity={value:20,unit:'mL',mode:'default',missing:'exclude'};save();
    },series);
    await page.reload();
    await open(series,'review');
    await tap('.place-pending');
    const map=await page.locator('#stage').boundingBox();
    await page.touchscreen.tap(map.x+map.width/2,map.y+map.height/2);
    assert.equal(await count(),1);
    assert.deepEqual([(await last()).eid,(await last()).quantity],[before.eid,before.quantity]);
    assert.match(await page.evaluate(()=>reminderRecordName(state.events.at(-1))),/0 units/);
    await open(series,'history');
    assert.match(await page.innerText('.agenda-item'),/0 units/);

    await open(course);
    await tap('.manage-reminder');
    assert.equal(await page.inputValue('.reply-quantity'),'1');
    await tap('.reply-omit');
    assert.ok(await page.isDisabled('.reply-quantity'));
    await tap('.mark-done');
    assert.equal('quantity' in await last(),false);
    assert.equal((await last()).courseStep,1);
    assert.match(await page.innerText('.review-item'),/Not recorded/);
    assert.deepEqual(await page.evaluate(gid=>{
      const g=groupById(gid), next=firstOpenTurn(g).at;
      const before=window.save;
      let failed;
      try {
        window.save=()=>false;
        failed=answerReminder(g,next,'actioned',null,{quantity:{value:3,unit:'units'}});
      } finally {window.save=before;}
      const remaining=courseProgress(g);
      const ok=answerReminder(g,next,'actioned');
      return [failed,remaining,ok,courseProgress(g),state.events.at(-1).quantity];
    },course),[false,1,true,2,{value:1,unit:'units'}]);

    // A skipped site adds no quantity. Correcting it takes one actual
    // amount and preserves the active turn even after the group changes.
    await open(ring);
    await tap('.manage-reminder');
    assert.equal(await page.inputValue('.reply-quantity'),'3.125');
    await tap('.mark-ignored');
    assert.equal(await count(),3);
    await open(ring,'review');
    await tap('.agenda-correct summary');
    assert.equal(await page.inputValue('.reply-quantity'),'3.125');
    const next=await page.evaluate(gid=>nextInSet(groupById(gid)).id,ring);
    await page.fill('.reply-quantity','2.05');
    await page.getByRole('button',{name:'Record completion',exact:true}).tap();
    await tap('#confirm-yes');
    assert.deepEqual((await last()).quantity,{value:2.05,unit:'units'});
    assert.equal(await page.evaluate(gid=>nextInSet(groupById(gid)).id,ring),next);
    assert.equal(await count(),4);
    await page.reload();
    await open(ring,'history');
    assert.match(await page.innerText('.agenda-item'),/2\.05 units/);
    await open(ring,'upcoming');
    await tap('.manage-reminder');
    assert.equal(await page.inputValue('.reply-quantity'),'2');
    await page.evaluate(()=>{state.settings.uiScale=150;applyUiScale();});
    await page.setViewportSize({width:320,height:720});
    assert.ok(await page.evaluate(()=>['agenda','app-main','reminders'].every(id=>$(id).scrollWidth<=$(id).clientWidth+2)));
    await page.fill('.reply-quantity','4');
    await tap('.mark-done');
    assert.deepEqual((await last()).quantity,{value:4,unit:'units'});
    assert.equal(await count(),5);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' reminder quantities, corrections, validation, defaults and placement');
  } finally { await browser.close(); }
}
(async()=>{await check(chromium);await check(webkit)})().catch(e=>{console.error(e);process.exitCode=1;});
