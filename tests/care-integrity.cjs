const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
 const p=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,timezoneId:'Australia/Sydney',serviceWorkers:'block'});
 p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(process.env.TEST_URL);
 const care=p.locator('#view-care'),sheet=p.locator('#record-sheet');
 const nav=t=>p.locator('.care-nav').getByText(t,{exact:true}).tap();
 const tap=t=>care.getByText(t,{exact:true}).first().tap();
 const save=()=>sheet.locator('.record-save').tap();
 async function seed(rolling=false){
   await p.evaluate(()=>localStorage.clear());await p.reload();
   await p.evaluate(rolling=>{
     const g=newGroup('series','Sample',{sid:'s1',startAt:new Date(Date.now()-(rolling?9*3600000:12*86400000+60000)).toISOString(),
       anchor:rolling?'rolling':'grid',repeats:[{unit:rolling?'hours':'days',every:rolling?8:1}],allowance:5});
     Object.assign(g,{trackSite:false,use:'dose',quantity:{unit:'tablet',mode:'default',value:1,missing:'exclude'},stock:10,countedFrom:new Date(Date.now()-3600000).toISOString(),refillAt:2});
     save();renderAll();
   },rolling);
 }
 const report=()=>p.evaluate(()=>{const g=state.groups.at(-1),now=new Date().toISOString(),t=collectReminderTimes(g,now,2,50);return {due:t.due.map(x=>x.at),next:t.upcoming[0]?.when,answers:state.responses.length,records:state.events.length}});
 async function separately(){
   await nav('Medications');await tap('Record');await care.getByRole('button',{name:'Record separately',exact:true}).tap();await save();
 }
 await seed(true);const before=await report();assert.equal(before.due.length,1);
 await separately();await p.reload();assert.deepEqual(await report(),{...before,records:1});
 await seed();await tap('Show more priorities');assert.equal(await care.locator('.missed').count(),12);
 await separately();await care.locator('.due .primary').tap();
 assert.equal((await report()).records,1);await save();
 assert.equal((await report()).answers,0);await sheet.getByText(/Use existing ·/).tap();
 const used=await report();assert.equal(used.records,1);assert.equal(used.answers,1);
 await nav('History');await tap('Sample');
 const actual=await p.evaluate(()=>toLocalInput(new Date(Date.now()-5*60000).toISOString()).slice(0,16));
 await sheet.locator('input[type=datetime-local]').fill(actual);
 await sheet.locator('input[inputmode=decimal]').fill('2');
 await sheet.locator('textarea').fill('Edited on purpose');
 await sheet.getByText('Save changes').tap();await p.reload();
 const result=await p.evaluate(()=>{const v=state.events[0];return [toLocalInput(v.at).slice(0,16),v.note,v.quantity.value,!!v.corrections,v.eid===state.responses[0].eid]});
 assert.deepEqual(result,[actual,'Edited on purpose',2,true,true]);
 await nav('Medications');assert.match(await care.innerText(),/8 tablet remaining/);
 await tap('Sample');await tap('Medication details');await care.locator('summary').tap();
 await tap('Count stock now');await tap('Save');assert.match(await care.innerText(),/10 tablet remaining/);
 await p.reload();await nav('Medications');
 assert.match(await p.evaluate(()=>state.groups.at(-1).priorCounts),/10 tablet/);
 await tap('Sample');await tap('Medication details');await care.getByLabel('Name',{exact:true}).fill('Unsaved');await nav('Today');
 await p.locator('#confirm-no').tap();assert.equal(await care.getByLabel('Name',{exact:true}).inputValue(),'Unsaved');
 await nav('History');await p.locator('#confirm-yes').tap();await tap('Sample');
 await sheet.getByText('Delete record').tap();await sheet.getByText('Reopen reminder').tap();assert.equal((await report()).records,1);
 await sheet.getByText('Confirm delete').tap();assert.equal((await report()).records,0);assert.equal((await report()).due.length,13);
 await nav('Today');await care.locator('.due').getByText('Time or amount',{exact:true}).tap();
 await sheet.getByText('Another time').tap();await sheet.locator('input[type=datetime-local]').fill(actual);
 await save();assert.equal(await p.evaluate(()=>toLocalInput(state.events[0].at).slice(0,16)),actual);
 await p.locator('#toast').getByText('View record').tap();
 await sheet.getByLabel('Notes (optional)').fill('Draft');
 await sheet.getByText('Medication details').tap();
 assert.equal(await sheet.getByText('Discard changes').count(),1);
 await sheet.getByText('Cancel',{exact:true}).tap();
 assert.deepEqual(await p.evaluate(()=>{
   const orig=JSON.parse(Vault.storage.getItem(STORE_KEY));
   return [['groups','stock',99],['groups','use','task'],['groups','trackSite',true],['events','created','wrong'],['responses','changedAt','wrong']].map(([area,k,val])=>{
     const copy=decodeStore(JSON.parse(JSON.stringify(orig)));copy[area].at(-1)[k]=val;
     try{checkUpgradeRecords(orig,copy);return false;}catch{return true;}
   });
 }),[true,true,true,true,true]);
 assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'rolling, backlog, record reuse, history, recount, drafts, reopen, custom time, validation');
 }finally{await browser.close()}
}
(async()=>{for(const engine of [chromium,webkit])await run(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
