const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
   const p=await browser.newPage({viewport:{width:360,height:760},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   const errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
   await p.route('https://jabbity-api.themaptable.com/**',route=>{
     const path=new URL(route.request().url()).pathname;
     if(route.request().method()==='POST')requests.push([path,Object.keys(route.request().postDataJSON())]);
     return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':new URL(process.env.TEST_URL).origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'},json:{sent:true,connected:true,packets:[]}});
   });
   await p.goto(process.env.TEST_URL);
   const care=p.locator('#view-care');
   const nav=t=>p.locator('.care-nav').getByText(t,{exact:true}).tap();
   await care.getByText('Add a medication',{exact:true}).tap();
   const form=care.locator('form');
   await form.getByLabel('Name',{exact:true}).fill('Number only');
   await form.getByLabel('Usual amount').fill('1.25');
   await form.getByLabel('Schedule').selectOption('days');
   await form.getByLabel('First reminder').fill(await p.evaluate(()=>toLocalInput(new Date(Date.now()-120000).toISOString()).slice(0,16)));
   await form.getByText('Save',{exact:true}).tap();
   await p.reload();await nav('Today');
   assert.match(await p.evaluate(()=>{
     const g=state.groups.at(-1),row=collectReminderTimes(g,new Date().toISOString(),1,1).due[0];
     return phoneAlertDescription(g,row).body;
   }),/Amount · 1\.25\n/);
   await care.getByText('Taken now',{exact:true}).tap();
   await p.reload();
   assert.deepEqual(await p.evaluate(()=>[state.events[0].quantity,quantityText(state.events[0].quantity),storeRefused()]),[{unit:null,value:1.25},'1.25',false]);
   await p.evaluate(()=>RecordSheet.edit(state.events[0].eid));
   await p.getByLabel('Amount · blank if unknown').fill('0');
   await p.getByRole('button',{name:'Save changes',exact:true}).tap();
   await p.reload();
   assert.deepEqual(await p.evaluate(()=>{
     const g=state.groups.at(-1),v=state.events[0];
     g.quantity.unit='mg';
     const facts={tallyByUnit:Object.create(null)};
     const [a]=quantityStats({groups:new Map([[g.gid,g]]),events:[v,{gid:g.gid,amount:1},{gid:g.gid,quantity:{unit:'mg',value:2}}]},facts);
     const stats=[v.quantity,a.missing,a.units.map(u=>[u.unit,u.total,u.included]),amountUnit(v,g),amountUnit({},g)];
     save();return stats;
   }),[{unit:null,value:0},1,[['',0,1],['mg',2,1]],'',null]);
   await p.reload();
   assert.equal(await p.evaluate(()=>quantityText(state.events[0].quantity)),'0');
   await p.locator('.care-person').tap();
   const ui=p.locator('#people-panel'),tap=s=>ui.getByRole('button',{name:s,exact:true}).tap();
   await tap('Add a child');
   await ui.getByLabel('Email address').fill('synthetic@example.test');await tap('Email a code');
   await p.waitForFunction(()=>$('people-panel').textContent.includes('Check your email'));
   await ui.getByLabel('Code from email').fill('J2.production.'+'a'.repeat(43));await tap('Continue');
   const key=await ui.getByLabel('New private key').inputValue();
   await ui.getByLabel('Paste the saved key').fill(key);await Promise.all([p.waitForEvent('load'),tap('Continue')]);
   await ui.getByText('Save child',{exact:true}).waitFor();
   await tap('Close');
   const counts=()=>p.evaluate(()=>[Vault.db.families.length,Vault.db.people.length,Vault.db.grants.length]);
   assert.deepEqual(await counts(),[0,1,0]);
   await p.evaluate(()=>window.carePeople());await tap('Add a child');
   await p.evaluate(()=>{
     const orig=Storage.prototype.setItem;
     Storage.prototype.setItem=function(){Storage.prototype.setItem=orig;throw new DOMException('Full','QuotaExceededError');};
   });
   await tap('Save child');
   assert.deepEqual(await counts(),[0,1,0]);
   await tap('Save child');
   assert.deepEqual(await counts(),[1,2,0]);
   const saved=ui.locator('.setup-saved');
   assert.match(await saved.innerText(),/Created “My family”. Added Child 1/);
   await saved.getByText('Edit names').tap();
   await ui.getByLabel('Family name').fill('Home');
   await ui.getByLabel('Child 1').fill('Sam');await tap('Save names');
   await ui.getByLabel('New family name').fill('Second');await tap('Create family');
   await tap('Close');await p.evaluate(()=>window.carePeople());await tap('Add a child');
   await ui.getByLabel('Display name').fill('Jo');await tap('Save child');
   assert.deepEqual(await counts(),[2,2,0]);
   await ui.getByLabel('Add to family').selectOption({label:'Second'});await tap('Save child');
   assert.deepEqual(await p.evaluate(k=>{
     const d=Vault.restore(k,Vault.archive()).data,[owner,sam,jo]=d.people,[home,second]=d.families;
     return [home.name,home.roles[owner.id],sam.name,sam.child,home.roles[sam.id],!!home.roles[jo.id],second.roles[jo.id],jo.name];
   },key),['Home','Admin','Sam',true,'Member',false,'Member','Jo']);
   assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'unitless amounts, history, alerts, reports, family defaults, rollback, renaming and choice');
 }finally{await browser.close();}
}
(async()=>{for(const engine of [chromium,webkit])await run(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
