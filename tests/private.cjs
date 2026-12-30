'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
const password='test-only-'.repeat(4);
function setup(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync('cloud/migrations/0001_relay.sql','utf8'));
  db.exec(readFileSync('cloud/migrations/0002_access_and_history.sql','utf8'));
  return {db,env:{PILOT_KEY:password,ENVIRONMENT:'stage',WEB_ORIGIN:new URL(process.env.TEST_URL).origin,
    DB:{batch:async rows=>rows.map(r=>r.run()),prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {
      first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)})
    };}};}}}};
}
async function run(engine,worker){
  const {env,db}=setup();
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),errors=[];
  try{
    async function device(name){
      const p=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:720}});
      p.setDefaultTimeout(6500);p.on('pageerror',e=>errors.push(e.message));
      await p.route('https://jabbity-stage-api.themaptable.com/**',async route=>{
        const q=route.request();
        const r=await worker.fetch(new Request(q.url(),{method:q.method(),headers:{...q.headers(),origin:env.WEB_ORIGIN},body:q.postData()||undefined}),env);
        await route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});
      });
      // A fake native ticket held by this isolated test page only.
      await p.addInitScript(()=>{
        window.JabbityResume=JSON.parse(sessionStorage.fakeTicket||'null');
        window.JabbityNative={session:{save:async data=>{sessionStorage.fakeTicket=JSON.stringify(data);},
          clear:async()=>{delete sessionStorage.fakeTicket;}}};
      });
      await p.goto(process.env.TEST_URL);
      await p.locator('#wt-skip').click();
      const key=await p.evaluate(n=>{
        const k=Vault.random(),d=Vault.fresh(n);d.pilot='test-only-'.repeat(4);
        Vault.create(k,d);return k;
      },name);
      await Promise.all([p.waitForEvent('load'),p.evaluate(k=>Vault.enter(k),key)]);
      assert.equal(await p.evaluate(()=>Vault.who?.name),name);
      await p.locator('#wt-skip').click();
      await p.locator('#active-profile').click();
      assert.equal(await p.locator('#people-panel').evaluate(n=>n.scrollWidth<=n.clientWidth),true);
      await p.locator('#people-panel').getByText('Close',{exact:true}).click();
      return {p,key,card:await p.evaluate(()=>Exchange.card())};
    }
    const owner=await device('TestOwner'),a=await device('TestParentA'),b=await device('TestParentB');
    for(const [x,y] of [[owner,a],[owner,b],[a,owner],[b,owner]]){
      await x.p.evaluate(card=>{Exchange.add('local label',card);Vault.commit(d=>{d.peers.at(-1).verified=true;});},y.card);
    }
    await owner.p.evaluate(()=>{
      const g=newGroup('series','Hidden group',{sid:'regimen',startAt:new Date(Date.now()+7200000).toISOString(),repeats:[{every:24,unit:'hours'}],endsAfter:4});
      g.notes='Never disclose';setActiveGroup(g.gid);save();renderAll();
      for(const p of Vault.db.peers)Exchange.grant({gid:g.gid,to:p.sign,alias:'Allowed alias',fields:['time','amount'],respond:true});
    });
    const sync=async d=>{
      const out=await d.p.evaluate(async()=>{
        if(!Vault.db.online)Vault.commit(d=>{d.online=true;});
        for(let i=0;i<80&&Exchange.info().running;i++)await new Promise(r=>setTimeout(r,50));
        await Exchange.sync();return Exchange.info();
      });
      assert.equal(out.lastError,'');
    };
    await sync(owner);
    const items=db.prepare('SELECT * FROM packets').all();
    assert.equal(items.length,2);
    assert.doesNotMatch(JSON.stringify(items),/Allowed alias|TestOwner|Hidden group|Never disclose/);
    for(const device of [a,b]){
      await sync(device);
      const view=await device.p.evaluate(()=>Vault.db.inbox[0].view);
      assert.equal(view.name,'Allowed alias');assert.equal(view.turns.length,1);
      assert.doesNotMatch(JSON.stringify(view),/Hidden group|Never disclose|TestParent/);
      assert.deepEqual(await device.p.evaluate(()=>{
        Vault.commit(d=>{d.online=false;d.sharedAlerts=true;});
        const item=Vault.db.inbox[0],turn=item.view.turns[0];
        const alert={id:71,when:Date.parse(turn.when),shared:true,token:'shared-'+Vault.fingerprint(item.from+item.grant+turn.stamp)};
        const rows=[alert,{id:72,token:'unrelated'}],before=jabbityObsoleteAlerts(rows);
        Exchange.report(item,turn,'given');
        return [before.length,jabbityObsoleteAlerts(rows).map(x=>x.id)];
      }),[0,[71]]);
    }
    await sync(a);await sync(b);await sync(owner);
    assert.deepEqual(await owner.p.evaluate(()=>[state.events.length,state.responses.length,Vault.db.reports.length,Vault.db.review[0]?.count]),[1,1,2,2]);
    await sync(a);await sync(b);await sync(owner);
    assert.equal(await owner.p.evaluate(()=>state.events.length),1);
    assert.equal(await a.p.evaluate(()=>Vault.db.out.find(o=>o.kind==='answer').status),'Received');
    assert.equal(await b.p.evaluate(()=>Vault.db.inbox[0].view.records.length),1);
    // Neither a second confirmation of somebody else's action nor duplicate
    // delivery of exhausted turns may advance an extra interval.
    for(const [d,action] of [[a,'observed'],[b,'given']]){
      await d.p.evaluate(action=>{
        const item=Vault.db.inbox[0];
        Exchange.report(item,item.view.turns[0],action);
      },action);
      await sync(d);
    }
    await sync(owner);
    assert.deepEqual(await owner.p.evaluate(()=>[state.events.length,Vault.db.review.length]),[2,1]);
    const projection=await owner.p.evaluate(()=>{
      const g=Vault.db.grants[0],event=state.events[0];
      const cfg={...g,fields:['amount'],event:event.eid,respond:false};
      const one=Exchange.project(cfg),empty=Exchange.project({...cfg,end:event.at});
      return [Object.keys(one.records[0]),one.records.length,empty.records.length,'turns' in one];
    });
    assert.deepEqual(projection,[['amount'],1,0,false]);
    await owner.p.evaluate(()=>{Exchange.revoke(Vault.db.grants[0]);});
    await sync(owner);await sync(a);
    assert.equal(await a.p.evaluate(()=>Vault.db.inbox[0].view.closed),true);
    const planned=await owner.p.evaluate(()=>{
      const at=new Date(Date.now()-6*3600000).toISOString();
      const g=newGroup('series','Private med',{sid:'old',startAt:at,repeats:[{every:1,unit:'days'}],allowance:1});
      g.use='dose';g.trackSite=false;save();
      Exchange.grant({gid:g.gid,to:Vault.db.grants[0].to,alias:'Morning',fields:['time','amount'],respond:true});
      return at;
    });
    await sync(owner);await sync(a);
    assert.equal(await a.p.evaluate(()=>{
      const item=Vault.db.inbox.find(i=>i.view.name==='Morning'),turn=item.view.turns[0];
      Exchange.report(item,turn,'given',true);return turn.onTime;
    }),planned);
    await sync(a);await sync(owner);
    assert.deepEqual(await owner.p.evaluate(at=>{
      const r=Vault.db.reports.find(x=>x.onTime);
      const event=state.events.find(e=>e.eid===state.responses.find(a=>a.id===r.applied)?.eid);
      return [event?.at,r.at,r.reportedAt>at,state.events.length];
    },planned),[planned,planned,true,3]);
    const test=await owner.p.evaluate(async key=>{
      const J=Vault;
      const raw=J.archive(),secret=J.db.backup;
      await Exchange.call('backup',{secret,body:raw});
      const copy=await Exchange.call('backup/get',{secret});
      const v=J.restore(key,copy.body);
      let rejected=false;
      try{J.restore(key,raw.slice(0,-3)+'XXX');}catch{rejected=true;}
      const k=J.random(),solo=J.restore(k,J.archive(true,k));
      return [Object.keys(v.logs).length,v.data.peers.length,v.data.sign!==J.db.sign,rejected,solo.data.people.length,solo.data.families.length,
        JSON.stringify(localStorage).includes('Hidden group'),localStorage.getItem('jabbity.v1').includes('Hidden group'),window.name,sessionStorage.length];
    },owner.key);
    assert.deepEqual(test,[1,0,true,true,1,0,false,false,'',0]);
    const p=owner.p;
    const extra=await p.evaluate(async key=>{
      const code=(await Continuity.issue('test')).code,card=await Exchange.card();
      const scans=[code,card].map(s=>PairCodes.decode(PairCodes.paint(s))===s);
      const cfg=await Continuity.redeem(code);
      const fails=async action=>{try{await action();return false;}catch{return true;}};
      const replay=await fails(()=>Continuity.redeem(code));
      const probe=()=>Exchange.call('pull',{secret:Vault.random()},cfg);
      await probe();
      await Continuity.revoke(Vault.db.invitations.at(-1));
      const withdrawn=await fails(probe);
      Vault.commit(d=>{d.retention=2;d.backupHours=6;});
      await Continuity.upload();
      await Continuity.upload();
      const latest=Vault.db.lastBackup;
      await Continuity.due();
      const secret=Vault.db.backup;
      const {versions}=await Exchange.call('backup/list',{secret});
      const prior=Vault.restore(key,(await Exchange.call('backup/get',{secret,written:versions[1]})).body);
      const onTime=latest===Vault.db.lastBackup;
      await Continuity.remove();
      return [...scans,replay,withdrawn,onTime,versions.length,prior.data.people.length,Vault.db.backupHours];
    },owner.key);
    assert.deepEqual(extra,[true,true,true,true,true,2,1,0]);
    await p.evaluate(()=>Vault.trust(true,true));
    await p.reload();
    assert.deepEqual(await p.evaluate(()=>[Vault.remembered(),Vault.background(),Vault.who.name,window.JabbityResume===undefined]),[true,true,'TestOwner',true]);
    await p.waitForFunction(()=>!Exchange.info().running);
    assert.equal((await p.evaluate(()=>Continuity.background())).ok,true);
    // Match the closed-app job, loading the packaged application without
    // the Capacitor bridge. Never load the test ticket from application data.
    await p.route('**/dist/device.js',r=>r.fulfill({contentType:'application/javascript',body:
      "window.JabbityNative={job:true,platform:'android'};let s=document.createElement('script');s.src='jabbity.js';document.body.append(s)"}));
    await p.goto(new URL('dist/?layout=classic',process.env.TEST_URL).href);
    await p.waitForFunction(()=>typeof window.jabbityObsoleteAlerts==='function');
    assert.deepEqual(await p.evaluate(async()=>[(await Continuity.background()).ok,Vault.db.lastJob?.success,Vault.who.name]),[true,true,'TestOwner']);
    await p.goto(process.env.TEST_URL);
    assert.equal(await p.evaluate(()=>Vault.db.lastJob.success),true);
    await p.evaluate(()=>Vault.trust(false));
    console.log('PASS',engine.name(),'QR pairing, invitation use and withdrawal, retention, recovery, remembered session and sync');

    await p.evaluate(()=>Vault.commit(d=>{d.people.push(Vault.person('Protected',true));}));
    await Promise.all([p.waitForEvent('load'),p.evaluate(()=>Vault.switchTo(Vault.db.people[1].id))]);
    assert.deepEqual(await p.evaluate(()=>[Vault.who.child,state.events.length,state.groups.some(g=>g.name==='Hidden group')]),[true,0,false]);
    assert.equal(await p.locator('#btn-erase').isVisible(),false);
    await p.reload();
    assert.equal(await p.evaluate(()=>Vault.db),null);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'three isolated devices, encrypted relay and snapshots, receipts, concurrent administrations, revocation, child separation');
  }finally{db.close();await browser.close();}
}
(async()=>{
  const {default:worker,digest}=await import('../cloud/worker.mjs');
  const {db,env}=setup();
  const post=(path,data,key=password,origin=env.WEB_ORIGIN)=>worker.fetch(new Request('https://test.invalid/v1/'+path,
    {method:'POST',headers:{Authorization:'Bearer '+key,Origin:origin},body:JSON.stringify(data)}),env);
  assert.equal((await post('pull',{},'wrong')).status,401);
  assert.equal((await post('pull',{},password,'https://untrusted.invalid')).status,403);
  const secret='n'.repeat(43),box=await digest('mail:'+secret),packet={id:'x'.repeat(24),box,body:'A'.repeat(80)};
  assert.equal((await post('send',packet)).status,200);
  assert.equal((await post('send',packet)).status,200);
  assert.equal((await post('send',{...packet,body:'B'.repeat(80)})).status,409);
  assert.equal((await (await post('pull',{secret:'z'.repeat(43)})).json()).packets.length,0);
  assert.equal((await (await post('pull',{secret})).json()).packets.length,1);
  db.exec('UPDATE packets SET expires=0');await worker.scheduled({},env);
  assert.equal(db.prepare('SELECT count(*) AS n FROM packets').get().n,0);db.close();
  for(const e of [chromium,webkit])await run(e,worker);
})().catch(e=>{console.error(e);process.exitCode=1;});
