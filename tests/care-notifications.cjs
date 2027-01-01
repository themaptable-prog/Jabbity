const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try {
 const p=await browser.newPage({viewport:{width:370,height:780},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 p.setDefaultTimeout(6000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
   const hooks=window.hooks={};
   const addListener=async(n,f)=>{hooks[n]=f;};
   const ns=new Map(JSON.parse(sessionStorage.q||'[]').map(n=>[n.id,n]));
   const store=()=>{window.pending=[...ns.values()];sessionStorage.q=JSON.stringify(window.pending);};store();
   window.JabbityNative={platform:'android',notifications:{
     addListener,registerActionTypes:async o=>{window.categories=o.types;},checkPermissions:async()=>({display:'granted'}),
     areEnabled:async()=>({value:true}),checkExactNotificationSetting:async()=>({exact_alarm:'granted'}),
     getAll:async o=>({notifications:o.state==='SCHEDULED'?[...ns.values()]:[]}),
     cancel:async({notifications})=>{for(const n of notifications)ns.delete(n.id);store();},
     schedule:async({notifications})=>{for(const n of notifications)ns.set(n.id,n);store();},
     removeAllDeliveredNotifications:async()=>{}
   },app:{addListener}};
 });
 await p.goto(process.env.TEST_URL);
 await p.waitForFunction(()=>window.hooks.localNotificationActionPerformed);
 await p.evaluate(()=>{
   const g=state.groups[0];g.name='Sample';g.use='dose';g.trackSite=false;
   g.quantity={unit:'tablet',mode:'default',value:1,missing:'exclude'};
   g.schedule=Jab.clean('schedule',{sid:'primary',startAt:new Date(Date.now()+120000).toISOString(),endsAfter:1});
   save();renderAll();
 });
 await p.waitForFunction(()=>window.pending?.length===1);
 const personal=await p.evaluate(()=>window.pending[0]);
 assert.equal(personal.title,'Sample');
 assert.match(personal.body,/Take dose.*1 tablet/);
 assert.match(personal.actionTypeId,/\.taken$/);
 await p.evaluate(()=>localStorage.setItem('jabbity.alerts.v1',JSON.stringify({enabled:true,details:false})));
 await p.reload();
 const hint=p.locator('#alert-hint');
 await hint.waitFor({state:'visible'});
 assert.match(await hint.innerText(),/details hidden/i);
 await hint.tap();
 const detail=p.locator('#alert-details.alert-focus');
 await detail.waitFor({state:'visible'});
 assert.ok(await detail.evaluate(n=>getComputedStyle(n).outlineStyle==='solid'&&n.getBoundingClientRect().top<innerHeight));
 await p.getByText('Keep details hidden',{exact:true}).tap();
 await p.waitForFunction(()=>JSON.parse(localStorage['jabbity.alerts.v1']).accepted.details);
 await p.reload();
 await p.waitForFunction(()=>window.categories&&window.pending[0]?.extra.detail===false);
 assert.ok(await hint.isHidden());
 assert.ok(!JSON.stringify(await p.evaluate(()=>window.pending)).includes('Sample'));
 await p.evaluate(()=>openReminders({alerts:true}));
 await p.locator('#alert-details').tap();
 await p.waitForFunction(()=>window.pending[0]?.title==='Sample');
 const k=await p.evaluate(()=>{
   const k=Vault.random(),d=Vault.fresh('Parent'),from=Vault.random(),at=new Date().toISOString();
   d.peers.push({sign:from,label:'Other parent',verified:true});
   for(const name of ['Approved alias','Another share']){
     const when=new Date(Date.now()+5000).toISOString();
     d.inbox.push({grant:Vault.random(18),from,rev:1,at,view:{name,records:[{time:at,site:'REDACTED'}],fields:['time','amount'],
       turns:[{token:Vault.random(18),stamp:Vault.random(18),when,amount:'2 units',delay:10,needsInput:false}]}});
   }
   Vault.create(k,d,{[d.owner]:JSON.stringify(state)});return k;
 });
 await Promise.all([p.waitForEvent('load'),p.evaluate(k=>Vault.enter(k),k)]);
 await p.waitForFunction(()=>window.pending?.length===3);
 const items=await p.evaluate(()=>window.pending);
 const target=items.find(n=>n.title==='Approved alias');
 assert.ok(target);assert.match(target.body,/2 units.*\nFrom Other parent\nSnooze 10 min/);
 assert.equal(new Set(items.map(n=>n.id)).size,3);
 assert.ok(items.some(n=>n.title==='Sample'));
 const choices=await p.evaluate(id=>categories.find(c=>c.id===id).actions.map(a=>a.title),target.actionTypeId);
 assert.deepEqual(choices,['Report done','Snooze','Skip']);
 const notices=await p.evaluate(async()=>{
   const d=Vault.db;
   const r={key:Vault.random(18),from:d.peers[0].sign,person:d.owner,address:'example',action:'given',at:new Date().toISOString()};
   d.reports.push(r);d.review.push({address:r.address,person:d.owner,count:2,status:'Possible multiple doses'});
   const changes=d.inbox.map(item=>({item,from:item.from}));
   await window.notifyExchange([...changes,{from:r.from,report:r}]);
   const quiet=window.pending.filter(n=>n.extra.notice);
   d.changeNotice=true;
   await window.notifyExchange(changes);
   return [quiet,window.pending.filter(n=>n.extra.notice)];
 });
 assert.equal(notices[0].length,1);
 assert.match(notices[0][0].title,/Possible multiple doses/);
 assert.equal(new Set(notices[1].map(n=>n.id)).size,3);
 assert.ok(!JSON.stringify(notices).includes('REDACTED'));
 await p.waitForTimeout(Math.max(0,target.extra.when-Date.now()+100));
 await p.evaluate(n=>hooks.localNotificationActionPerformed({actionId:'complete',notification:n}),target);
 await p.locator('#people-panel[open]').waitFor();
 assert.match(await p.locator('#people-panel').innerText(),/Report to Other parent for Approved alias/);
 assert.equal(await p.evaluate(()=>Vault.db.reports.length),1);
 await p.evaluate(n=>{
   $('people-panel').close();
   Vault.db.inbox[0].view.turns[0].stamp=Vault.random(18);
   hooks.localNotificationActionPerformed({actionId:'complete',notification:n});
 },target);
 await p.waitForFunction(()=>document.querySelector('#people-panel')?.innerText.includes('changed or ended'));
 assert.equal(await p.evaluate(()=>Vault.db.reports.length),1);
 assert.deepEqual(errors,[]);
 console.log('PASS',engine.name(),'default details, privacy choice, setup focus, distinct alerts, filtering, confirmation and stale reply');
 }finally{await browser.close();}
}
(async()=>{for(const e of [chromium,webkit])await run(e);})().catch(e=>{console.error(e);process.exitCode=1;});
