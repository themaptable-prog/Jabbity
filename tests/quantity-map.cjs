'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');

async function check(engine) {
  const browser=await engine.launch(engine===chromium ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:812},timezoneId:'Australia/Sydney'});
    const errors=[];
    page.on('pageerror', e=>errors.push(String(e)));
    page.setDefaultTimeout(6000);
    const tap=selector=>page.locator(selector).first().tap();
    const input=page.locator('#quantity-value');
    const map=async()=>{
      const stage=await page.locator('#stage').boundingBox();
      await page.touchscreen.tap(stage.x+stage.width/2,stage.y+stage.height/2);
    };
    const accept=async value=>{await input.fill(value);await tap('#quantity-accept');};
    const count=()=>page.evaluate(()=>[state.entries.length,state.events.length,state.responses.length]);
    await page.goto(process.env.TEST_URL);
    await tap('#wt-skip');
    const series=await page.evaluate(()=>{
      const g=newGroup('series','New positions');
      g.quantity={unit:'mL',value:2.25,mode:'ask',missing:'exclude'};
      setActiveGroup(g.gid);renderAll();
      return g.gid;
    });
    await map();
    assert.equal(await input.inputValue(),'2.25');
    await tap('#quantity-cancel');
    assert.deepEqual(await count(),[0,0,0]);
    await map();
    await accept('-2.1');
    assert.deepEqual(await count(),[0,0,0]);
    await accept('0.125');
    assert.deepEqual(await count(),[1,1,0]);
    assert.deepEqual(await page.evaluate(()=>state.events[0].quantity),{value:0.125,unit:'mL'});
    const mid=await page.evaluate(gid=>{
      const g=groupById(gid);
      g.quantity.mode='default';
      const m=addEntry(26,43,{gid});
      return m.id;
    },series);
    assert.match(await page.locator('#toast').innerText(),/2.25 mL/);
    await tap('.toast-quantity');
    await accept('0');
    assert.deepEqual(await page.evaluate(gid=>[state.events[1].quantity.value,groupById(gid).quantity.value],series),[0,2.25]);

    // A marker override shadows the group default, including a real zero.
    await page.evaluate(id=>{
      const m=byId(id);
      m.quantity={value:0,unit:'mL'};
      save();openPlacePop(id);
    },mid);
    await tap('#place-pop .primary');
    assert.equal(await page.evaluate(()=>state.events.at(-1).quantity.value),0);
    await page.evaluate(id=>openPlacePop(id),mid);
    await tap('.pp-quantity');
    await accept('4.25');
    assert.deepEqual(await page.evaluate(id=>{
      const m=byId(id), g=groupOf(m);
      const dupe=copyEntryInto(m,m.gid);
      const copied=dupe.quantity.value;
      dupe.quantity.value=99;
      return [copied,m.quantity.value,g.quantity.value,eventsOfMarker(id).map(v=>v.quantity.value).sort()];
    },mid),[0,0,2.25,[0,4.25]]);
    await page.evaluate(id=>{ openMenu(id,22,62); },mid);
    await tap('#menu .menu-quantity');
    assert.equal(await input.inputValue(),'4.25');
    await tap('#quantity-cancel');
    await page.evaluate(id=>{
      const m=byId(id);
      const g=groupOf(m);
      g.quantity={mode:'ask',unit:'g',missing:'exclude'};
      save();openPlacePop(id);
    },mid);
    await tap('#place-pop .primary');
    assert.equal(await input.inputValue(),'','an old marker unit cannot be applied to a new unit');
    await tap('#quantity-omit');
    assert.equal(await page.evaluate(()=>Object.hasOwn(state.events.at(-1),'quantity')),false);
    await page.reload();
    assert.deepEqual(await page.evaluate(gid=>eventsOfGroup(gid).map(v=>v.quantity || null),series),
      [{unit:'mL',value:0.125},{unit:'mL',value:0},{unit:'mL',value:4.25},null]);

    const course=await page.evaluate(()=>{
      const g=newGroup('countdown','Steps');
      g.start=1;
      g.quantity={unit:'units',mode:'ask',value:10,missing:'exclude'};
      setActiveGroup(g.gid);renderAll();
      addEntry(20,40,{gid:g.gid});
      return g.gid;
    });
    await accept('7');
    const step=await page.evaluate(gid=>{
      const g=groupById(gid), m=byId(eventsOfGroup(gid)[0].mid);
      m.quantity={unit:'units',value:4};
      save();addEntry(33,42,{gid});
      return [m.id,courseProgress(g),m.x];
    },course);
    assert.deepEqual(step.slice(1),[1,20]);
    assert.equal(await input.inputValue(),'4');
    await tap('#quantity-cancel');
    assert.equal(await page.evaluate(id=>byId(id).x,step[0]),20);
    await page.evaluate(gid=>{addEntry(33,42,{gid});},course);
    await accept('5.5555');
    assert.deepEqual(await page.evaluate(gid=>[courseProgress(groupById(gid)),eventsOfGroup(gid).map(v=>v.quantity.value),
      byId(eventsOfGroup(gid)[0].mid).x],course),[1,[7,5.5555],33]);

    const ring=await page.evaluate(()=>{
      const g=newGroup('circuit','Rotation');
      g.quantity={unit:'units',mode:'ask',value:10,missing:'exclude'};
      const [a,b]=[18,38].map(x=>addEntry(x,58,{gid:g.gid,noEvent:true}));
      a.quantity={unit:'units',value:3};
      setActiveGroup(g.gid);
      clickOnMarker(a.id);
      return [g.gid,a.id,b.id];
    });
    const turn=()=>page.evaluate(([gid,a,b])=>{
      const g=groupById(gid);
      return [nextInSet(g)?.id===a?'A':'B',g.rotation.usedCount,eventsOfGroup(gid).map(v=>v.quantity?.value??null)];
    },ring);
    assert.equal(await input.inputValue(),'3');
    await tap('#quantity-cancel');
    assert.deepEqual(await turn(),['A',0,[]]);
    await page.evaluate(id=>clickOnMarker(id),ring[1]);
    await accept('9.9');
    assert.deepEqual(await turn(),['B',1,[9.9]]);
    await page.evaluate(id=>clickOnMarker(id),ring[1]);
    await page.locator('#chooser-overlay .chooser-list button').nth(1).tap();
    await tap('#quantity-omit');
    assert.deepEqual(await turn(),['B',1,[9.9,null]]);
    await page.evaluate(id=>clickOnMarker(id),ring[2]);
    await page.evaluate(gid=>{groupById(gid).rotation.order.reverse();save();},ring[0]);
    await accept('200');
    assert.deepEqual(await turn(),['B',1,[9.9,null]],'changing a turn while entering its quantity blocks the stale reply');
    assert.deepEqual(await page.evaluate(([gid,a])=>{
      const m=byId(a),g=groupById(gid);
      g.quantity.mode='default';
      const ev=addEvent(m);
      m.quantity.value=25;
      const invalid=addEvent(m,{quantity:{value:-1,unit:'units'}});
      const other=newGroup('tally','Tallies');
      const t=addEntry(11,44,{gid:other.gid,noEvent:true});
      t.tallyAmount=19;
      const tally=addEvent(t,{quantity:{value:2,unit:'units'}});
      save();
      return [ev.quantity.value,invalid,tally.amount,Object.hasOwn(tally,'quantity')];
    },ring),[3,null,19,false]);

    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' optional map quantities, quick changes, missing amounts, zero, reuse, stale turns and one-off Circuit records');
  } finally { await browser.close(); }
}
(async()=>{await check(chromium);await check(webkit)})().catch(e=>{console.error(e);process.exitCode=1;});
