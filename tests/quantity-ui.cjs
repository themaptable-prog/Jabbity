'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');

async function check(engine) {
  const browser=await engine.launch(engine===chromium ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:812},timezoneId:'Australia/Sydney'});
    p.setDefaultTimeout(6500);
    const errors=[];
    p.on('pageerror',e=>{errors.push(String(e));console.error(e);});
    const tap=selector=>p.locator(selector).first().tap();
    const configured=()=>p.evaluate(()=>state.groups.at(-1).quantity);
    const hideToast=()=>p.evaluate(()=>{$('toast').hidden=true;});
    const save=async()=>{await tap('#quantity-accept');await hideToast();};
    await p.goto(process.env.TEST_URL);
    await tap('#wt-skip');
    await p.evaluate(()=>{showView('settings');showSetPage('Groups');});
    await tap('#grp-new-quantity');
    await tap('#grp-new-series');
    await tap('#quantity-cancel');
    assert.equal(await p.evaluate(()=>state.groups.length),1);
    await tap('#grp-new-series');
    await p.fill('#quantity-unit','mL');
    await p.fill('#quantity-value','1.23456');
    await tap('#quantity-accept');
    assert.match(await p.innerText('.quantity-error'),/four decimal/);
    await p.fill('#quantity-value','1,25');
    await p.selectOption('#quantity-mode','default');
    await save();
    assert.deepEqual(await configured(),{unit:'mL',value:1.25,mode:'default',missing:'exclude'});
    await p.selectOption('.quantity-missing','zero');
    assert.equal((await configured()).missing,'zero');
    await hideToast();
    const ref=await p.evaluate(()=>{
      const g=state.groups.at(-1), m=addEntry(36,46,{gid:g.gid});
      save();openModal(m.id);
      return {gid:g.gid,mid:m.id};
    });
    assert.equal(await p.innerText('#f-events .ev-amount'),'1.25 mL');
    await tap('#marker-quantity .marker-quantity-edit');
    await p.fill('#quantity-value','2.75'); await save();
    assert.match(await p.innerText('#marker-quantity'),/2.75 mL/);
    await tap('#f-add-record');
    assert.equal(await p.inputValue('#quantity-value'),'2.75');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#modal-overlay').isVisible(),true);
    assert.equal(await p.evaluate(()=>state.events.length),1);
    await tap('#f-add-record');
    await p.fill('#quantity-value','0'); await save();
    assert.deepEqual(await p.evaluate(()=>state.events.map(v=>v.quantity.value)),[1.25,0]);
    await tap('#f-add-record'); await tap('#quantity-omit'); await hideToast();
    assert.equal(await p.evaluate(()=>Object.hasOwn(state.events.at(-1),'quantity')),false);
    assert.equal(await p.locator('#f-events .ev-amount').first().innerText(),'Not recorded');
    await tap('#f-events .ev-amount');
    await p.fill('#quantity-value','7.25');
    // A failed edit leaves the amount missing and the draft available.
    await p.evaluate(()=>{window.normalSave=window.save;window.save=()=>false;});
    await tap('#quantity-accept');
    assert.match(await p.innerText('.quantity-error'),/Could not save/);
    assert.equal(await p.evaluate(()=>Object.hasOwn(state.events.at(-1),'quantity')),false);
    await p.evaluate(()=>{window.save=window.normalSave;});
    await save();
    assert.deepEqual(await p.evaluate(()=>state.events.map(e=>e.quantity.value)),[1.25,0,7.25]);
    await tap('#f-save');await hideToast();
    await tap('#tab-history');
    assert.equal(await p.locator('#history-list .lad-quantity').count(),3);
    await tap('#history-list .lad-quantity');
    assert.equal(await p.inputValue('#quantity-value'),'7.25');
    await tap('#quantity-omit');await hideToast();
    assert.equal(await p.evaluate(()=>Object.hasOwn(state.events.at(-1),'quantity')),false);

    // Reconfiguring defaults never changes historical observations.
    await p.evaluate(({gid})=>{showView('settings');showSetPage('Groups');openGroupDetail(gid);},ref);
    await tap('.group-quantity-edit');
    await p.fill('#quantity-unit','cups');
    await tap('#quantity-accept');
    assert.match(await p.innerText('.quantity-error'),/without converting/);
    assert.equal((await configured()).unit,'mL');
    await p.fill('#quantity-value','');
    await save();
    assert.deepEqual(await configured(),{unit:'cups',mode:'ask',missing:'zero'});
    assert.deepEqual(await p.evaluate(({mid})=>[quantityOf(groupOf(byId(mid)),byId(mid)),byId(mid).quantity],ref),
      [null,{value:2.75,unit:'mL'}]);
    await tap('.group-quantity-edit');await tap('#quantity-omit');await hideToast();
    await p.reload();
    assert.deepEqual(await p.evaluate(({gid})=>[Object.hasOwn(groupById(gid),'quantity'),state.events.map(v=>v.quantity?.unit || '')],ref),
      [false,['mL','mL','']]);
    await tap('#tab-history');
    await tap('#history-list .lad-quantity');
    await p.fill('#quantity-unit','drops');
    await p.fill('#quantity-value','9');await save();
    assert.deepEqual(await p.evaluate(()=>state.events.at(-1).quantity),{value:9,unit:'drops'});

    // A labelled legacy Tally amount can still exist on a moved record.
    await p.evaluate(({mid})=>{
      const old=state.events.at(-1);
      delete old.quantity;old.unit='drops';old.amount=9;
      openModal(mid);
    },ref);
    assert.equal(await p.locator('#f-events .ev-amount').first().innerText(),'9 drops');
    await tap('#f-events .ev-amount');
    await p.fill('#quantity-unit','units');
    await tap('#quantity-accept');await save();
    assert.equal(await p.locator('#f-events .ev-amount').first().innerText(),'9 units');
    await tap('#f-events .ev-amount');
    assert.match(await p.innerText('#quantity-omit'),/Restore original/);
    await tap('#quantity-omit');await hideToast();
    assert.equal(await p.locator('#f-events .ev-amount').first().innerText(),'9 drops');
    await tap('#f-save');await hideToast();

    // Layout checks with long labels, high scale, all themes and landscape.
    for (const [width,height,scale,theme] of [[375,812,100,'light'],[390,844,125,'dark'],[320,568,150,'terminal'],
        [420,900,150,'ocean'],[812,375,150,'bubblegum']]) {
      await p.setViewportSize({width,height});
      const errors=await p.evaluate(({scale,theme,ref})=>{
        Object.assign(state.settings,{uiScale:scale,theme});
        applyTheme(); applyUiScale();
        const g=groupById(ref.gid),m=byId(ref.mid);
        g.quantity={mode:'ask',missing:'exclude',unit:'U'.repeat(24),value:999999.1234};
        const failures=[];
        const fit=selector=>{
          const el=document.querySelector(selector);
          if (!el || el.scrollWidth>el.clientWidth+1) failures.push(selector);
        };
        showView('settings'); showSetPage('Groups');openGroupDetail(g.gid);fit('#grp-detail');
        openModal(m.id);fit('#marker-sections');
        promptQuantity(g,m,()=>{});
        fit('#quantity-overlay .card');
        document.querySelector('#quantity-accept').scrollIntoView({block:'center'});
        const btn=$('quantity-accept'),r=btn.getBoundingClientRect();
        if (!btn.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))) failures.push('Accept unreachable');
        cancelQuantityPrompt();closeModal();
        return failures;
      },{scale,theme,ref});
      assert.deepEqual(errors,[],theme);
    }
    await p.setViewportSize({width:375,height:812});
    await p.evaluate(()=>{state.settings.uiScale=100;applyUiScale();showView('body');addGroupFromBar();});
    await tap('#chooser-quantity');await tap('#chooser-overlay .chooser-list button:nth-child(2)');
    await p.fill('#quantity-unit','units');await save();
    assert.deepEqual(await configured(),{unit:'units',mode:'ask',missing:'exclude'});
    assert.equal(await p.evaluate(()=>state.groups.at(-1).type),'circuit');
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' group setup, marker and single-record quantities, explicit zero, missing values, rollback and phone layouts');
  } finally {await browser.close();}
}
(async()=>{await check(chromium);await check(webkit);})().catch(e=>{console.error(e);process.exitCode=1;});
