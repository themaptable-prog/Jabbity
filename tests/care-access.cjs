const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
 const p=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,timezoneId:'Australia/Sydney',serviceWorkers:'block'});
 p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(process.env.TEST_URL);
async function med(days,min){
return await p.evaluate(([days,min])=>{
 const g=newGroup('series','Sample A',{sid:'s1',startAt:new Date(Date.now()-days*86400000-min*60000).toISOString(),repeats:[{unit:'days',every:1}],allowance:5});
 g.trackSite=false;g.use='dose';g.quantity={unit:'tablet',mode:'default',value:1,missing:'exclude'};g.stock=10;g.countedFrom=new Date(Date.now()-86400000).toISOString();g.refillAt=2;
 save();renderAll();return collectReminderTimes(g,new Date().toISOString(),1,100).due.length
},[days,min]);}

let sent=[];
await p.route('https://**/*',async route=>{
const u=new URL(route.request().url());sent.push(u.pathname);
await route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':new URL(process.env.TEST_URL).origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'},json:{sent:true,connected:true,packets:[]}});});
await med(0,1);
const k=await p.evaluate(()=>{const k=Vault.random(),d=Vault.fresh('Owner');d.pilot='test-only-'.repeat(4);d.online=true;Vault.create(k,d);return k;});
await Promise.all([p.waitForEvent('load'),p.evaluate(k=>Vault.enter(k),k)]);
await p.evaluate(()=>window.carePeople('family'));const ui=p.locator('#people-panel');
const click=label=>ui.getByRole('button',{name:label,exact:true}).tap();
await ui.getByLabel('New family name').fill('Home');await click('Create family');
await ui.getByLabel('Display name').fill('Child');await click('Managed child · Off');await click('Add person');await click('Close');

assert.ok(!sent.includes('/v1/email/start'));
assert.deepEqual(await p.evaluate(k=>{const d=Vault.restore(k,Vault.archive()).data;return [d.people.length,d.people[1]?.child,!!d.online,d.families.length,d.recovered]},k),[2,true,false,1,true]);
await med(2,1);
assert.deepEqual(await p.evaluate(()=>{
 const g=state.groups.at(-1),grant={id:'example',gid:g.gid,fields:['time','amount'],respond:true};
 const list=Exchange.project(grant).turns, start=new Date(Date.now()+10*86400000).toISOString(),end=new Date(Date.now()+12*86400000).toISOString();
 const later=Exchange.project({...grant,start,end}).turns;
 return [list.filter(t=>Date.parse(t.when)<=Date.now()).length,list.some(t=>Date.parse(t.when)>Date.now()),later.length,later.every(t=>t.when>=start&&t.when<end)];
}),[3,true,2,true]);
await p.evaluate(()=>Vault.commit(d=>{d.reports.push({person:d.people[1].id,key:'sample',action:'given',from:'simulated',at:new Date().toISOString()});}));
await p.evaluate(()=>Exchange.sync());
assert.equal(await p.evaluate(()=>Profiles.status()),'Needs review');
await p.evaluate(()=>window.carePeople('switch'));
await Promise.all([p.waitForEvent('load'),ui.getByRole('button',{name:/Child.*Managed/}).tap()]);
await p.evaluate(()=>window.carePeople('switch'));
assert.equal(await ui.getByRole('button',{name:/Owner/}).count(),0);
assert.deepEqual(await p.evaluate(async()=>{
 let refused=0;
 for(const action of [()=>Vault.switchTo(Vault.db.owner),()=>Vault.returnToOwner('wrong'),()=>Vault.archive()])try{await action()}catch{refused++}
 const key=Vault.random(),d=Vault.restore(key,Vault.archive(true,key)).data;
 return [refused,d.people.length,d.people[0].child,d.families.length];
}),[3,1,false,0]);
await ui.getByLabel('Adult account key').fill(k);
await Promise.all([p.waitForEvent('load'),click('Unlock adult profile')]);
assert.equal(await p.evaluate(()=>Vault.who.name),'Owner');
assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'family access, personal export, recovery, pending replies, scoped shared times');
 }finally{await browser.close()}
}
(async()=>{for(const engine of [chromium,webkit])await run(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
