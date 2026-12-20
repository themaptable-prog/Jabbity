'use strict';
const assert = require('node:assert/strict');
const {chromium,webkit}=require('playwright');

async function check(engine) {
  const browser=await engine.launch(engine===chromium ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:812},timezoneId:'Australia/Sydney'});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(7000);
    await page.goto(process.env.TEST_URL);
    await page.locator('#wt-skip').tap();

    const ids=await page.evaluate(()=>{
      const g=newGroup('series','Sample <a>');
      const s=addEntry(28,52,{gid:g.gid,noEvent:true});
      s.label='North';
      const day=new Date();
      day.setHours(10,0,0,0);
      const at=i=>new Date(day.getTime()+i*1000).toISOString();
      // The first three values include an observed zero. The next record has
      // the older amount:1 count and no quantity. The final one uses mg.
      for (const [i,value] of [.1,.2,0,null,7].entries()) {
        const quantity=value===null?null:{value,unit:i===4?'mg':'mL'};
        addEvent(s,{at:at(i),quantity});
      }
      g.quantity={value:15,unit:'mL',mode:'default',missing:'exclude'};
      s.quantity={value:12.5,unit:'mL'};
      const t=newGroup('tally','Water');
      t.tally.unit='mL';
      const m=addEntry(60,34,{gid:t.gid,noEvent:true});
      addEvent(m,{at:at(10),amount:45});
      const c=newGroup('countdown','Course');
      const step=addEntry(66,30,{gid:c.gid,noEvent:true});
      addEvent(step,{at:at(11)});
      c.quantity={unit:'IU',mode:'ask',missing:'exclude'};
      const plain=addEntry(15,38,{gid:state.groups[0].gid,noEvent:true});
      addEvent(plain,{at:at(12)});
      renderAll();
      return [g.gid,s.id,c.gid];
    });
    await page.locator('#tab-reports').tap();
    const [gid,mid,cid]=ids;
    const stats=()=>page.evaluate(({gid,cid})=>{
      const facts=reportFacts(reportData());
      const summary=id=>facts.quantities.find(g=>g.gid===id);
      const values=id=>summary(id).units.map(u=>[u.unit,u.total,u.average,u.measured,u.included]);
      return [facts.records, facts.tallyLines, facts.tallyByUnit, summary(gid).missing, values(gid), values(cid)];
    },{gid,cid});
    assert.deepEqual(await stats(),[8,5,{mL:45.3,mg:7},1,[['mL',.3,.1,3,3],['mg',7,7,1,1]],[['IU',null,null,0,0]]]);
    assert.match(await page.innerText('#rc-quantities'),/excluded from averages/);
    assert.equal(await page.locator('#rc-quantities a').count(),0);
    assert.equal(await page.evaluate(()=>reportFortnight(reportData().events).byUnit.mL.at(-1)),45.3);
    assert.equal(await page.evaluate(()=>reportFortnight(reportData().events).byUnit.mL.at(-2)),null);

    assert.deepEqual(await page.evaluate(mid=>{
      const m=byId(mid), g=groupById(m.gid), evs=eventsOfMarker(mid);
      const roll=rule=>buildRows({rule:{...historyRule,...rule,sum:1,dir:'asc'},markers:[m],window:0})
        .map(r=>[r.it.run.unit,r.it.run.amount,r.it.run.all.length]);
      return [eventRuns(evs,g,15).map(r=>[r.unit,r.amount,r.all.length]),
        roll({group:1}),roll({marker:1,key:'event'}),
        runAmount(g,ladderRun([evs[3]],'run')), runAmount(g,ladderRun([evs[2]],'run')),
        runAmount({type:'circuit'},ladderRun([{...evs[2],pos:3}],'run')),
        ladderRun(evs,'run').mixed];
    },mid),Array(3).fill([['mL',.3,3],[null,null,1],['mg',7,1]]).concat(['Not recorded','0 mL','pos 3 · 0 mL',true]));

    await page.evaluate(({gid,cid})=>{
      groupById(gid).quantity.missing='zero';
      groupById(cid).quantity.missing='zero';
      renderReports();
    },{gid,cid});
    assert.deepEqual(await stats(),[8,5,{mL:45.3,mg:7,IU:0},1,[['mL',.3,.075,3,4],['mg',7,7,1,1]],[['IU',0,0,0,1]]]);
    assert.match(await page.innerText('#rc-quantities'),/counted as zero in mL/);
    assert.equal(await page.locator('#rc-amounts circle').count(),1);
    const exports=await page.evaluate(gid=>{
      const d=reportData(), rows=reportRows(d), csv=csvText(d), html=reportHtml();
      const series=rows.filter(r=>r.cells[4]===groupById(gid).name);
      const marker=series.find(r=>r.kind==='marker').cells;
      const values=series.filter(r=>r.kind==='event').map(r=>[r.cells[6],r.cells[7],r.cells[11]]);
      const eventLines=csv.split('\r\n').filter(line=>line.startsWith('event,,North,'));
      return [values,marker.slice(12,16),rows.every(r=>r.cells.length===reportHead.length),
        eventLines.map(line=>line.split(',').slice(6,8)),csv.includes('Not recorded,,,,,Count as zero in mL'),
        html.includes('0.075 mL'),html.includes('Sample &lt;a&gt;'),html.includes('Not recorded'),
        csvText(d,{events:false}).split('\r\n').length];
    },gid);
    assert.deepEqual(exports,[[[.1,'mL','Recorded'],[.2,'mL','Recorded'],[0,'mL','Recorded'],
      ['','','Not recorded'],[7,'mg','Recorded']],[15,'mL',12.5,'mL'],true,
      [['0.1','mL'],['0.2','mL'],['0','mL'],['',''],['7','mg']],true,true,true,true,5]);

    const exceptional=await page.evaluate(()=>{
      const g={gid:'x',type:'series',name:'Sample',quantity:{unit:'unit',missing:'exclude'}};
      const sample=records=>reportFacts({groups:new Map([['x',g]]),markers:[],orphans:[],
        events:records.map(quantity=>({gid:'x',amount:1,quantity}))});
      const test=sample([null,{}, {value:null,unit:'unit'},{value:0,unit:'__proto__'},
        {value:1.1111,unit:'constructor'},{value:2,unit:'unit'}]);
      const large=sample(Array(10000).fill({value:999999.9999,unit:'unit'}));
      const empty=sample([null]);
      return [test.quantities[0].missing,test.tallyByUnit.unit,test.tallyByUnit['__proto__'],test.tallyByUnit.constructor,
        large.tallyByUnit.unit,empty.quantities[0].units[0].average,Object.keys(empty.tallyByUnit).length,
        recordedQuantity({unit:'old',amount:50},null),recordedQuantity({amount:1},null),
        recordedQuantity({unit:'old',amount:50},g),
        recordedQuantity({unit:'old',amount:50,quantity:{unit:'unit',value:0}},g)];
    });
    assert.deepEqual(exceptional,[3,2,0,1.1111,9999999999,null,0,{unit:'old',value:50},null,
      {unit:'old',value:50},{unit:'unit',value:0}]);

    // Keep record and blank amounts independent from changing group settings.
    await page.evaluate(gid=>{
      delete groupById(gid).quantity;
      filter.q='North';
      renderReports();
    },gid);
    const visible=await page.evaluate(()=>{
      const d=reportData(), facts=reportFacts(d);
      return [facts.records,facts.tallyByUnit,facts.quantities[0].missing,
        facts.quantities[0].units.map(u=>u.average),reportSeries(d.events,'day')[0].count];
    });
    assert.deepEqual(visible,[5,{mL:.3,mg:7},1,[.1,7],5]);
    await page.setViewportSize({width:320,height:720});
    await page.evaluate(()=>{
      state.settings.uiScale=150;applyUiScale();
      state.events[0].quantity={unit:'very_long_unit_name_1234',value:999999.9876};
      renderReports();
    });
    assert.equal(await page.evaluate(()=>['rc-quantities','rf-grid'].every(id=>$(id).scrollWidth<=$(id).clientWidth+2)),true);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' quantity totals and averages, missing policy, mixed units, grouped rows, charts and exports');
  } finally { await browser.close(); }
}
(async()=>{await check(chromium);await check(webkit)})().catch(e=>{console.error(e);process.exitCode=1;});
