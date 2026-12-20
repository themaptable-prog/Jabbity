'use strict';
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');

async function check(engine) {
  const browser = await engine.launch(engine === chromium ?
    {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:812},serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(5500);
    await page.goto(process.env.TEST_URL);
    await page.locator('#wt-skip').tap();
    const ids=await page.evaluate(()=>{
      const g=state.groups[0];
      g.name='Daily';g.styleId='s-numbered';
      g.quantity={value:8,unit:'mL',mode:'default',missing:'zero'};
      const marker=addEntry(48,41,{gid:g.gid,noEvent:true});
      marker.label='Site';marker.quantity={value:9,unit:'mL'};
      const at=new Date(Date.now()-60000).toISOString();
      addEvent(marker,{at,quantity:{value:5,unit:'mL'}});
      addEvent(marker,{at,quantity:{value:0,unit:'mL'}});
      addEvent(marker,{at:new Date(Date.now()-120000).toISOString(),quantity:{value:3,unit:'mg'}});
      save();renderAll();
      return [g.gid,marker.id];
    });
    const [gid,mid]=ids;
    const marker='#markers [data-id="'+mid+'"]';
    const amount=page.locator(marker+' .marker-quantity');
    assert.equal(await amount.count(),0);
    const editor=()=>page.evaluate(()=>{showView('settings');showSetPage('Styles');openRuleDetail('r-newest','s-numbered');});
    const body=()=>page.evaluate(()=>showView('body'));
    const change=(field,value)=>page.selectOption('#rl-'+field,value);
    await editor();
    assert.equal(await page.inputValue('#rl-quantity'),'off');
    await change('caption','marker');
    await change('stamp','time');
    await change('quantity','on');
    assert.equal(await page.innerText('#rl-preview .rule-match .mini-quantity'),'2 mL');
    assert.match(await page.innerText('#rl-quantity-help'),/number moves above/);
    await body();
    assert.equal(await amount.textContent(),'0 mL');
    assert.equal(await amount.getAttribute('y'),'0');
    assert.equal(await page.locator(marker+' .glyph').count(),1);
    assert.equal(await page.locator(marker+' .marker-text').count(),3);
    if (process.env.MARKER_SHOTS) await page.screenshot({path:'../'+engine.name()+'-units-on.png'});
    // Reports showing just the earlier record must not leak the latest value.
    assert.deepEqual(await page.evaluate(id=>{
      const d=reportData();
      d.events=d.events.filter(e=>e.quantity?.unit==='mg');
      const figure=new DOMParser().parseFromString(reportFigure('front',d),'text/html');
      const shown=figure.querySelector('.marker-quantity').textContent;
      const m=byId(id);
      const read=()=>markerAmountText(m,eventIndex());
      const ix=markerLabelIndex(eventIndex(),undefined,{on:true,i:0,
        steps:[{id,fire:true,at:Date.parse(d.events[0].at)}]});
      const replayed=markerAmountText(m,ix);
      addEvent(m,{quantity:null});save();renderAll();
      return [shown,replayed,read(),miniMarkerCell(m).querySelector('.mini-quantity').textContent];
    },mid),['3 mg','3 mg','—','—']);
    assert.equal(await amount.textContent(),'—');
    await page.evaluate(id=>{
      const m=byId(id);
      markerEditRecord(id).quantity={value:1.625,unit:'mL'};
      m.quantity.value=10;groupOf(m).quantity.unit='mg';save();renderAll();
    },mid);
    assert.equal(await amount.textContent(),'1.625 mL');
    for (const position of ['above','below','on']) {
      await editor();await change('number','off');await change('quantity',position);
      await body();
      assert.equal(await amount.textContent(),'1.625 mL');
      const y=Number(await amount.getAttribute('y'));
      assert.equal(Math.sign(y),{above:-1,below:1,on:0}[position]);
      const boxes=await page.locator(marker+' text').evaluateAll(nodes=>nodes.map(n=>{
        const rect=n.getBoundingClientRect();return [rect.top,rect.bottom];
      }).sort((a,b)=>a[0]-b[0]));
      assert.equal(boxes.length,3);
      for(let i=1;i<boxes.length;i++) assert.ok(boxes[i-1][1]<=boxes[i][0]+.5,JSON.stringify(boxes));
      if (process.env.MARKER_SHOTS) await page.screenshot({path:'../'+engine.name()+'-units-'+position+'-no-number.png'});
    }
    // The full precision and original unit survive on a small marker, in
    // both the live DOM and the downloadable report. User text stays text.
    assert.deepEqual(await page.evaluate(id=>{
      const ev=markerEditRecord(id), q=ev.quantity;
      ev.quantity={value:999999.1234,unit:'<long user defined unit>'};
      renderStage();
      const live=$('markers').querySelector('.marker-quantity').textContent;
      const report=new DOMParser().parseFromString(reportFigure('front'),'text/html');
      const exported=report.querySelector('.marker-quantity').textContent;
      ev.quantity=q;renderStage();
      return [live,exported];
    },mid),Array(2).fill('999999.1234 <long user defined unit>'));
    await editor();await change('form','symbol');
    assert.equal(await page.locator('#rl-quantity option[value=on]').evaluate(el=>el.disabled),true);
    assert.equal(await page.locator('#rl-preview .rule-match .below').last().innerText(),'2 mL');
    await body();
    assert.ok(Number(await amount.getAttribute('y'))>0);
    assert.ok(await page.locator(marker+' .glyph').textContent());
    await editor();await change('form','picture');await body();
    assert.ok(Number(await amount.getAttribute('y'))>0);
    assert.ok(await page.locator(marker+' .emoji-face').textContent());
    await editor();await change('form','shape');
    await page.setViewportSize({width:320,height:680});
    assert.equal(await page.evaluate(()=>{
      state.settings.uiScale=150;applyUiScale();const p=$('rl-detail');
      return p.scrollWidth<=p.clientWidth+1;
    }),true);
    if (process.env.MARKER_SHOTS) {
      await page.locator('#rl-quantity').scrollIntoViewIfNeeded();
      await page.screenshot({path:'../'+engine.name()+'-units-change.png'});
    }
    await page.evaluate(gid=>{state.settings.uiScale=100;applyUiScale();showSetPage('Groups');openGroupDetail(gid);},gid);
    await page.locator('.grp-suppress').filter({hasText:'Hide last amount'}).tap();
    await page.reload();
    assert.deepEqual(await page.evaluate(gid=>[ruleById('r-newest').anno.quantity,
      groupById(gid).suppress.quantity,Jab.clean('anno',{}).quantity],gid),['on',true,'off']);
    await body();
    assert.equal(await amount.count(),0);
    // A Tally has a separate next-tap value, last recorded value and rolling sum.
    assert.deepEqual(await page.evaluate(()=>{
      const g=newGroup('tally','Water');g.styleId='s-badge';g.tally.unit='mL';
      const m=addEntry(61,65,{gid:g.gid,noEvent:true});m.tallyAmount=5;
      const r=ruleById('r-badge');r.anno.number='on';r.anno.quantity='below';
      const read=()=>markerTextLines(resolveLook(m),m,{},null,eventIndex()).below;
      const empty=read().at(-1);
      addEvent(m,{amount:8});addEvent(m,{amount:6});save();renderAll();
      const labels=read();
      return [empty,resolveLook(m).num,labels[0].split(' ')[0],labels.at(-1)];
    }),['—','5','14','6 mL']);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' marker amount positions, previews, missing and zero, report scope, replay, Tally and suppression');
  } finally {await browser.close();}
}

(async()=>{ for (const engine of [chromium,webkit]) await check(engine); })()
  .catch(error=>{console.error(error);process.exitCode=1;});
