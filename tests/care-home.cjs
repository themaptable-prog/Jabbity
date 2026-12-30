const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
 const p=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 p.setDefaultTimeout(4500);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const tap=t=>p.getByText(t,{exact:true}).first().tap(),care=p.locator('#view-care');
 const nav=t=>p.locator('.care-nav').getByText(t,{exact:true}).tap();
 await p.goto(process.env.TEST_URL);assert.match(await care.innerText(),/Get started/);assert.doesNotMatch(await care.innerText(),/Offline|Connected account/);
 await tap('Add a medication');
 const form=care.locator('form');await form.getByLabel('Name',{exact:true}).fill('Daily test');
 await form.getByLabel('Unit',{exact:true}).fill('tablet');await form.getByLabel('Usual amount').fill('1');
 await form.getByLabel('Schedule').selectOption('days');
 await form.getByLabel('First reminder').fill(await p.evaluate(()=>toLocalInput(new Date(Date.now()-86460000).toISOString()).slice(0,16)));
 await form.getByText('Save',{exact:true}).tap();
 await p.locator('#confirm-yes').tap();
 await nav('Today');await care.locator('.due').getByText('Record dose',{exact:true}).tap();await p.locator('.record-save').tap();
 assert.match(await care.innerText(),/Missed/);assert.equal(await care.locator('.missed').count(),1);
 await p.reload();assert.equal(await care.locator('.missed').count(),1);
 assert.deepEqual(await p.evaluate(()=>[state.events.length,state.events[0].withoutSite,state.events[0].quantity.value,state.groups.at(-1).trackSite]),[1,true,1,false]);
 await care.locator('.missed').getByText('Review').tap();await p.locator('.agenda-controls').waitFor();
 assert.equal(await p.locator('.complete-place').count(),0);
 await nav('Today');
 await p.evaluate(()=>{const g=newGroup('series','Skin test',{startAt:new Date(Date.now()-60000).toISOString(),allowance:10,sid:'s-test',repeats:[{unit:'days',every:1}]});g.trackSite=true;g.use='apply';save();renderAll();});
 await care.getByText('Record application',{exact:true}).tap();await p.locator('.record-save').tap();
 assert.match(await care.innerText(),/Place site/);
 await care.locator('.place button').tap();assert.ok(await p.evaluate(()=>pendingPlacement&&placePendingAt(pendingPlacement,{side:'front',x:40,y:40})!==false));
 await nav('Today');assert.equal(await care.locator('.place').count(),0);assert.equal(await p.evaluate(()=>state.events.length),2);
 for(const name of ['Schedule','Medications','History','More','Today']){
   await nav(name);assert.equal(await care.locator('h2').textContent(),name);
   assert.ok(await p.evaluate(()=>$('app-main').scrollWidth<=$('app-main').clientWidth+1),name);
 }
 await p.locator('.care-person').tap();assert.doesNotMatch(await p.locator('#people-panel').innerText(),/Offline|Connected account|private account/);
 assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'Today, past obligations, tablet, application, site completion, navigation and profile');
 }finally{await browser.close();}
}
(async()=>{for(const e of [chromium,webkit])await run(e);})().catch(e=>{console.error(e);process.exitCode=1;});
