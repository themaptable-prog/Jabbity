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
     addListener,registerActionTypes:async()=>{},checkPermissions:async()=>({display:'granted'}),
     areEnabled:async()=>({value:true}),checkExactNotificationSetting:async()=>({exact_alarm:'granted'}),
     getAll:async o=>({notifications:o.state==='SCHEDULED'?[...ns.values()]:[]}),
     cancel:async({notifications})=>{for(const n of notifications)ns.delete(n.id);store();},
     schedule:async({notifications})=>{for(const n of notifications)ns.set(n.id,n);store();},
     removeAllDeliveredNotifications:async()=>{}
   },app:{addListener}};
 });
 await p.goto(process.env.TEST_URL);
 assert.equal(await p.locator('#view-care').getByText('Family',{exact:true}).count(),0);
 const k=await p.evaluate(()=>{
   const k=Vault.random(),d=Vault.fresh('Parent'),child=Vault.person('Alex',true);
   d.people.push(child);
   d.families.push({name:'Home',id:Vault.random(18),roles:{[child.id]:'Member',[d.owner]:'Admin'}});
   const g=state.groups[0];g.name='Test';g.trackSite=false;g.use='dose';
   g.schedule=Jab.clean('schedule',{sid:'same',startAt:new Date(Date.now()+7500).toISOString(),endsAfter:1});
   const raw=JSON.stringify(state);
   Vault.create(k,d,{[child.id]:raw,[d.owner]:raw});
   localStorage.setItem('jabbity.alerts.v1',JSON.stringify({enabled:true,details:true}));
   for(const p of d.people)Vault.copyAlertSettings(k,p.id);
   return k;
 });
 await Promise.all([p.waitForEvent('load'),p.evaluate(k=>Vault.enter(k),k)]);
 await p.waitForFunction(()=>window.pending?.length===2);
 await p.waitForFunction(()=>document.querySelector('#alert-coverage')?.textContent.includes('Alex'));
 for(const name of ['Alex','Parent'])assert.ok((await p.locator('#alert-coverage').textContent()).includes(name+' · 1 queued through'));
 const items=await p.evaluate(()=>window.pending);
 assert.notEqual(items[0].id,items[1].id);assert.notEqual(items[0].extra.token,items[1].extra.token);
 const target=items.find(n=>n.title.startsWith('Alex'));assert.ok(target);
 await p.locator('#view-care').getByText('Family',{exact:true}).tap();
 assert.match(await p.locator('#view-care').innerText(),/Alex/);
 // Wait for the actual due time across a reload, then use the other profile's action.
 await p.waitForTimeout(Math.max(0,target.extra.when-Date.now()+150));
 await Promise.all([p.waitForEvent('load'),p.evaluate(n=>hooks.localNotificationActionPerformed({actionId:'complete',notification:n}),target)]);
 await p.waitForFunction(()=>Vault.who?.name==='Alex'&&state.events.length===1);
 assert.equal(await p.evaluate(()=>Profiles.read(Vault.db.people[0],()=>state.events.length)),0);
 await p.evaluate(n=>hooks.localNotificationActionPerformed({actionId:'complete',notification:n}),target);
 assert.equal(await p.evaluate(()=>state.events.length),1);
 await p.locator('.care-nav').getByText('Today',{exact:true}).tap();
 await p.locator('.jump-replies').tap();
 assert.match(await p.locator('.quick-recent').innerText(),/Phone/);
 await p.locator('.quick-recent').getByText('Edit record').tap();
 assert.match(await p.locator('#record-sheet').innerText(),/Alex/);
 assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'family visibility, same-time profile alarms, reply routing and duplicate protection');
 }finally{await browser.close();}
}
(async()=>{for(const e of [chromium,webkit])await run(e);})().catch(e=>{console.error(e);process.exitCode=1;});
