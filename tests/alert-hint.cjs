'use strict';
// The notice uses the existing permission controls. Only the OS is emulated.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
const {bridgeSource,phone}=require('./native.cjs');
const dist=path.resolve(__dirname,'../dist');

async function run(platform) {
  const android=platform==='android';
  const browser=platform==='ios'?await webkit.launch():
    await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const {receive,state:os,calls,listeners}=phone(android);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(6500);
    if (platform!=='web') {
      await p.exposeFunction('mockPlugin',receive);
      await p.addInitScript({content:bridgeSource(android)});
    }
    await p.route('**/*',route=>{
      const url=new URL(route.request().url());
      const f=path.resolve(dist,url.pathname.slice(1)||'index.html');
      if (url.origin!=='https://localhost' || !f.startsWith(dist+path.sep) || !fs.existsSync(f)) return route.abort();
      return route.fulfill({path:f});
    });
    await p.goto('https://localhost/?layout=classic');
    await p.waitForFunction(()=>typeof openReminders==='function');
    const hint=p.locator('#alert-hint');
    const summary=p.locator('#alert-options summary');
    const alerts=p.locator('#alert-options');
    const idle=()=>p.waitForFunction(()=>!document.querySelector('.alert-actions .primary').disabled);
    const emit=(event,data)=>p.evaluate(message=>window.Capacitor.fromNative(message),
      {...listeners.get(event),data,success:true,save:true});
    const grant=async()=>{
      os.permission='granted';
      await emit('appStateChange',{isActive:true});
      await idle();
    };
    await p.evaluate(()=>closeWalkthrough());
    await idle();
    assert.equal(await hint.isVisible(),false);
    await p.evaluate(()=>{
      const g=state.groups[0];
      g.schedule=Jab.clean('schedule',{sid:'hint',startAt:new Date(Date.now()+86400000).toISOString(),endsAfter:1});
      save();renderAll();
    });
    if (platform==='web') {
      assert.equal(await hint.isVisible(),false);
      assert.deepEqual(errors,[]);
      console.log('PASS web has no native permission notice');
      return;
    }
    assert.match(await hint.innerText(),/Phone alerts off/);
    // Paused, cancelled and removed times should not offer setup.
    await p.evaluate(()=>{state.groups[0].schedule.pausedAt=new Date().toISOString();save();});
    assert.ok(await hint.isHidden());
    await p.evaluate(()=>{state.groups[0].schedule.pausedAt=null;save();});
    assert.ok(await hint.isVisible());
    assert.ok(await p.evaluate(()=>{
      const g=state.groups[0];
      return changeReminderInstance(g,g.schedule.startAt,'deleted') && save();
    }));
    assert.ok(await hint.isHidden());
    await p.evaluate(()=>{
      const g=state.groups[0];
      const m=addEntry(32,34,{gid:g.gid});
      g.schedule=null;
      g.followUps=[{rid:'check',title:'Private follow-up',mid:m.id,
        schedule:Jab.clean('schedule',{sid:'hint-event',startAt:new Date(Date.now()+180000).toISOString(),endsAfter:1})}];
      save();renderAll();$('toast').hidden=true;
    });
    assert.ok(await hint.isVisible());
    assert.doesNotMatch(await hint.innerText(),/Private/);
    await p.evaluate(()=>showLock());
    assert.ok(await hint.isHidden());
    await p.evaluate(()=>{hideLock();state.settings.uiScale=150;applyUiScale();});
    assert.ok(await hint.isVisible());
    const box=await hint.boundingBox();
    assert.ok(box.x>=0 && box.x+box.width<=321 && box.height>=44 && box.height<=90,JSON.stringify(box));
    assert.deepEqual(await p.evaluate(()=>['alert-hint','sched-banner','btn-undo','body-group','side-front'].filter(id=>{
      const el=$(id), rect=el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    })),[]);
    if (process.env.JABBITY_HINT) await p.screenshot({path:process.env.JABBITY_HINT+'-'+platform+'-scaled.png'});
    await p.evaluate(()=>{state.settings.uiScale=100;applyUiScale();});
    await p.setViewportSize({width:390,height:844});
    if (process.env.JABBITY_HINT) await p.screenshot({path:process.env.JABBITY_HINT+'-'+platform+'.png'});
    await p.locator('#body-group').tap();
    await emit('localNotificationActionPerformed',{actionId:'tap'});
    assert.ok(await p.locator('#body-groups').isVisible());
    assert.ok(await p.locator('#view-reminders').isHidden());
    if (android) await emit('backButton',{});
    else await p.locator('#body-groups .bg-done').tap();
    await p.locator('#view-reminders').waitFor();
    await p.locator('#tab-body').tap();
    await hint.tap();
    assert.ok(await hint.isHidden());
    assert.equal(await alerts.evaluate(el=>el.open),true);
    assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Enable phone alerts');
    assert.equal(calls.includes('LocalNotifications.requestPermissions'),false);
    await alerts.getByText('Enable phone alerts',{exact:true}).tap();
    await idle();
    await summary.tap();
    assert.match(await hint.innerText(),/Alerts blocked/);
    await grant();
    if (android) {
      assert.match(await hint.innerText(),/Precise alarms off/);
      await hint.tap();
      assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Allow precise alarms');
      assert.equal(await alerts.locator('.primary').textContent(),'Allow precise alarms');
      await alerts.locator('.alert-group').tap();
      await idle();
      await summary.tap();
      assert.ok(await hint.isHidden(),'Deliberately muted groups should not prompt for Android precise timing.');
      await summary.tap();
      await alerts.locator('.alert-group').tap();
      await idle();
      assert.equal(calls.includes('LocalNotifications.changeExactNotificationSetting'),false);
      await alerts.getByText('Allow precise alarms',{exact:true}).tap();
      await p.waitForFunction(()=>document.querySelector('.alert-status').textContent.includes('Precise alarms allowed.'));
      await idle();
      await summary.tap();
    } else assert.equal(calls.includes('LocalNotifications.checkExactNotificationSetting'),false);
    assert.ok(await hint.isHidden());
    await summary.tap();
    await alerts.getByText('Turn off alerts',{exact:true}).tap();
    await idle();
    await summary.tap();
    assert.ok(await hint.isVisible());
    await p.locator('#reminder-add').tap();
    assert.ok(await hint.isHidden());
    await p.evaluate(()=>window.reminderBack());
    assert.ok(await hint.isVisible());
    await p.evaluate(()=>{state.groups[0].followUps=[];save();});
    assert.ok(await hint.isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS '+platform+' phone notice, permission routing, precise alarms, privacy, layout and dismissal');
  } finally { await browser.close(); }
}

(async()=>{for (const os of ['web','android','ios']) await run(os);})()
  .catch(e=>{console.error(e);process.exitCode=1;});
