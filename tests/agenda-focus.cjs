'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');

async function check(engine){
  const b=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
  try{
    const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:812},timezoneId:'Australia/Sydney'});
    p.setDefaultTimeout(6500);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const tap=s=>p.locator(s).tap();
    const select=g=>p.selectOption('.agenda-filters select',g);
    const selected=()=>p.locator('.agenda-filters select').inputValue();
    const mode=m=>tap('[data-agenda="'+m+'"]');
    const active=m=>p.locator('[data-agenda="'+m+'"]').getAttribute('aria-pressed');
    const shot=async name=>{
      if(process.env.JABBITY_LAYOUT_DIR)await p.screenshot({path:process.env.JABBITY_LAYOUT_DIR+'/'+engine.name()+'-'+name+'.png'});
    };
    await p.goto(process.env.TEST_URL);
    await tap('#wt-skip');
    const data=await p.evaluate(()=>{
      state.settings.animSpeed='off';applyAnimSpeed();
      const time=m=>new Date(Date.now()+m*60000).toISOString();
      const make=(name,m)=>newGroup('series',name,{sid:'s'+m,startAt:time(m),repeats:[{unit:'days',every:1}],allowance:10});
      const due=make('Morning',-7),late=make('Evening',-180),next=make('Afternoon',60),done=make('Night',-21),skip=make('Lunch',-19),snooze=make('Bedtime',-2);
      answerReminder(done,done.schedule.startAt,'actioned');
      answerReminder(skip,skip.schedule.startAt,'ignored');
      answerReminder(snooze,snooze.schedule.startAt,'snoozed',time(30));
      save();renderAll();$('toast').hidden=true;
      return {gid:due.gid,other:next.gid,late:late.gid,date:toLocalInput(time(3*1440)).slice(0,10),at:state.events[0].at};
    });
    await shot('body-placement');
    await tap('#tab-reminders');
    assert.equal(await active('due'),'true');
    assert.deepEqual(await p.locator('.slot-group').allTextContents(),['Morning']);
    await shot('due');
    await mode('missed');
    assert.deepEqual(await p.locator('.slot-group').allTextContents(),['Evening']);
    await mode('recent');
    assert.deepEqual((await p.locator('.agenda-tag').allTextContents()).sort(),['Completed','Skipped','Snoozed']);
    await shot('recent');
    await mode('upcoming');
    assert.equal(await p.locator('.slot-group').first().textContent(),'Bedtime');
    await select(data.other);await mode('due');
    assert.equal(await selected(),'');
    await select(data.gid);await mode('upcoming');
    assert.equal(await selected(),'');
    await select(data.other);await tap('.pin-gid');
    await p.fill('.agenda-filters input',data.date);
    await tap('.pin-date');
    await mode('due');
    assert.equal(await selected(),data.other);
    await mode('upcoming');
    assert.equal(await p.locator('.agenda-filters input').inputValue(),data.date);
    await shot('pinned');
    await p.reload();await tap('#tab-reminders');
    assert.equal(await selected(),data.other);
    assert.equal(await active('upcoming'),'true');
    assert.equal(await p.locator('.agenda-filters input').inputValue(),data.date);
    await p.evaluate(gid=>openReminders({gid}),data.late);
    assert.equal(await selected(),data.late);
    assert.equal(await active('missed'),'true');
    await mode('upcoming');
    assert.equal(await selected(),data.other);
    await tap('.pin-gid');await tap('.pin-date');
    await mode('due');await mode('upcoming');
    assert.equal(await selected(),'');
    assert.notEqual(await p.locator('.agenda-filters input').inputValue(),data.date);
    await tap('.placement-call');
    assert.equal(await p.locator('.placement-queue .review-item').count(),1);
    assert.match(await p.innerText('.placement-queue'),/Night/);
    await shot('placement');
    await tap('#tab-body');
    await tap('.sched-place');
    await tap('.placement-queue .place-pending');
    const map=await p.locator('#stage').boundingBox();
    await p.touchscreen.tap(map.x+map.width/2,map.y+map.height/2);
    assert.deepEqual(await p.evaluate(()=>[state.events.length,state.events[0].at,state.events[0].pendingLocation]),[1,data.at,false]);
    await tap('#tab-reminders');
    assert.equal(await p.locator('.placement-call').count(),0);
    await p.setViewportSize({width:320,height:568});
    await p.evaluate(()=>{state.settings.uiScale=150;applyUiScale();});
    for(const m of ['upcoming','recent','due','missed']){
      await mode(m);
      assert.ok(await p.evaluate(()=>['agenda','reminders','app-main'].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)),m+' overflow');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'due, missed, recent, upcoming, pin lifetime, route override and completion placement');
  }finally{await b.close();}
}
(async()=>{for(const engine of [chromium,webkit])await check(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
