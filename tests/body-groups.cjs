'use strict';
const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright');

async function run(engine) {
  const browser = await engine.launch(engine === chromium
    ? {executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox']} : {});
  try {
    const p = await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', e=>errors.push(e.message));
    const tap = selector => p.locator(selector).tap();
    await p.goto(process.env.TEST_URL);
    await tap('#wt-skip');
    await p.evaluate(()=>{
      state.settings.animSpeed='off';
      applyAnimSpeed();
      const first = state.groups[0];
      const second = newGroup('series','Evening');
      addEntry(15,40,{gid:first.gid});
      addEntry(28,60,{gid:second.gid});
      setActiveGroup(first.gid);
      save(); renderAll();
      $('toast').hidden = true;
    });
    assert.equal(await p.locator('#gb-row button').count(),1);
    assert.equal(await p.locator('#body-group').textContent(),'Site');
    const top = await p.locator('.overlay-row').boundingBox();
    const trigger = p.locator('#body-group');
    const active = await trigger.boundingBox();
    assert(active.y >= top.y+top.height && active.x<35);
    await trigger.tap();
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    const visibility = p.locator('.bg-show');
    const uses = p.locator('.bg-use');
    const stateOf = ()=>p.evaluate(()=>[...state.groups.map(g=>groupShown(g.gid)),
      groupById(state.settings.activeGid).name,mapEntries().length,ladderRows().length>0,reportFacts(reportData()).records]);
    await visibility.nth(1).tap();
    assert.deepEqual(await stateOf(),[true,false,'Site',1,true,2]);
    assert.equal(await visibility.nth(1).getAttribute('aria-pressed'),'false');
    await p.locator('.bg-bulk').getByText('All on').tap();
    await visibility.nth(0).tap();
    assert.deepEqual(await stateOf(),[false,true,'Site',1,true,2]);
    assert.equal(await uses.first().getAttribute('aria-pressed'),'true');
    await p.locator('.bg-bulk').getByText('All off').tap();
    assert.deepEqual(await stateOf(),[false,false,'Site',0,false,2]);
    await tap('.bg-done');
    assert.match(await p.locator('#click-intent-text').innerText(),/Medication off/);
    const map = await p.locator('#stage').boundingBox();
    await p.touchscreen.tap(map.x+map.width/2,map.y+map.height/2);
    assert.equal(await p.locator('#body-groups').isVisible(),true);
    assert.deepEqual(await stateOf(),[false,false,'Site',0,false,2]);
    assert.equal(await p.locator('.bg-choice button').getByText(/^(Use|Active)$/).count(),0);
    await p.locator('.bg-name').nth(1).tap();
    assert.deepEqual(await stateOf(),[false,true,'Evening',1,true,2]);
    assert.equal(await p.locator('#body-groups').count(),0);
    assert.equal(await trigger.textContent(),'Evening');
    await trigger.press('Enter');
    assert.equal(await p.locator('.bg-choice.is-active .bg-name').first().evaluate(e=>e.firstChild.textContent),'Evening');
    assert.equal(await uses.nth(1).getAttribute('aria-pressed'),'true');
    await p.locator('.bg-bulk').getByText('All on').press('Space');
    await p.locator('.bg-bulk').getByText('Active only').press('Enter');
    assert.deepEqual(await stateOf(),[false,true,'Evening',1,true,2]);
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'body-group');
    assert.equal(await trigger.getAttribute('aria-expanded'),'false');
    await trigger.tap();
    await p.locator('.bg-details').first().tap();
    assert.equal(await p.locator('#grp-detail-name').innerText(),'Site');
    assert.equal(await p.evaluate(()=>groupById(state.settings.activeGid).name),'Evening');
    await tap('#tab-body');
    const b = await trigger.boundingBox();
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await p.mouse.down();
    await p.waitForFunction(()=>$('grp-detail-name').textContent==='Evening' && !$('view-settings').hidden);
    await p.mouse.up();
    assert.equal(await p.locator('#body-groups').count(),0);
    assert.equal(await p.locator('#grp-detail-name').innerText(),'Evening');
    await tap('#tab-body');
    await trigger.tap();
    await tap('.bg-add');
    assert.equal(await p.locator('#chooser-quantity').isVisible(),true);
    await tap('#chooser-overlay .card-actions button');
    await p.reload();
    assert.deepEqual(await stateOf(),[true,true,'Evening',2,true,2]);

    // Hiding the owner of a pending record should never place an unseen
    // marker or lose that pending completion.
    await p.evaluate(()=>{
      const startAt = new Date(Date.now()-10000).toISOString();
      const g = newGroup('series','Pending',{sid:'future',startAt,repeats:[{every:1,unit:'days'}]});
      answerReminder(g,startAt,'actioned');
      placePendingRecord(state.events.find(v=>v.pendingLocation).eid);
    });
    await trigger.tap();
    await p.locator('.bg-bulk').getByText('All off').tap();
    await tap('.bg-done');
    await p.touchscreen.tap(map.x+map.width/2,map.y+map.height/2);
    assert.equal(await p.locator('#body-groups').isVisible(),true);
    assert.equal(await p.evaluate(()=>!!pendingRecord(pendingPlacement)),true);
    await uses.first().tap();
    assert.deepEqual(await p.evaluate(()=>[!!pendingPlacement,state.events.filter(v=>v.pendingLocation).length]),[false,1]);

    // Group-level notes are kept when two groups become one. Both
    // confirmation prompts precede any changes.
    await p.evaluate(()=>{
      const [dst,src] = state.groups;
      dst.notes='Original text'; src.notes='Additional text';
      save();
      window.mergePromise = mergeGroupInto(src.gid,dst.gid);
    });
    assert.match(await p.locator('#confirm-text').innerText(),/notes/);
    await tap('#confirm-yes'); await tap('#confirm-yes');
    assert.equal(await p.evaluate(()=>window.mergePromise),true);
    await p.reload();
    assert.equal(await p.evaluate(()=>state.groups[0].notes),'Original text\n\nEvening\nAdditional text');

    await p.evaluate(()=>{
      for (let i=0;i<18;i++) newGroup('series','A very long descriptive group name ' + i);
      setActiveGroup(state.groups.at(-1).gid);
    });
    for (const [width,height,scale,theme] of [[375,812,100,'light'],[320,568,150,'dark'],[812,375,150,'terminal']]) {
      await p.setViewportSize({width,height});
      await p.evaluate(({scale,theme})=>{
        state.settings.uiScale=scale; applyUiScale();
        state.settings.theme=theme; applyTheme();
      },{scale,theme});
      assert.equal(await trigger.evaluate(el=>{
        const rect = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
      }),true,engine.name()+' active group obscured at '+width+'px '+scale+'%');
      await trigger.tap();
      const fits = await p.evaluate(()=>{
        const box = $('body-groups').querySelector('.card');
        const row = box.querySelector('.bg-choice.is-active');
        const check = e=>{
          const b=e.getBoundingClientRect();
          return b.width>5 && b.height>5 && e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
        };
        return [box.scrollWidth<=box.clientWidth+1,check(box.querySelector('.bg-done')),
          check(row.querySelector('.bg-use')),check(row.querySelector('.bg-show'))];
      });
      assert.deepEqual(fits,[true,true,true,true],engine.name()+' '+width+'px '+scale+'%');
      await tap('.bg-done');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' Body group activation, visibility, placement guards, notes, keyboard and phone layouts');
  } finally {await browser.close();}
}
(async()=>{for (const engine of [chromium,webkit]) await run(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
