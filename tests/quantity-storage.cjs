'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');

async function run(engine) {
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
  try {
    const page=await browser.newPage({serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(process.env.TEST_URL);
    await page.locator('#wt-skip').click();
    // Include a pending record, a detached one, a recorded response and
    // an old Tally. Legacy counters must never become measured quantities.
    const legacy=await page.evaluate(()=>{
      const at=new Date(Date.now()-60000).toISOString();
      const g=newGroup('series','Legacy',{sid:'s',startAt:at,repeats:[{unit:'days',every:1}]});
      answerReminder(g,at,'actioned');
      const marker=addEntry(30,42,{gid:g.gid,noEvent:true});
      const v=addEvent(marker,{noMatch:true});
      state.events.push({...v,eid:'orphan',mid:NO_MARKER_ID,deadCopy:{id:'old'}});
      const t=newGroup('tally','Legacy tally');
      const m=addEntry(50,53,{gid:t.gid,noEvent:true});
      addEvent(m,{amount:250,unit:'mL'});
      const log=structuredClone(state);
      log.schema=13;
      localStorage.setItem(STORE_KEY,JSON.stringify(log));
      return log;
    });
    await page.reload();
    const migration=await page.evaluate(()=>[state.schema,storeRefused(),updateDataStatus()?.status,state.events.map(v=>[v.amount,v.quantity===undefined]),
      state.responses[0]?.eid===state.events[0]?.eid,!!state.events[0]?.pendingLocation,state.events[2]?.mid===NO_MARKER_ID]);
    assert.deepEqual(migration,[15,false,'verified',[[1,true],[1,true],[1,true],[250,true]],true,true,true]);
    const backup=async()=>{
      const [dl,ok]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>exportUpdateBackup())]);
      assert.equal(ok,true);
      return JSON.parse(await fs.readFile(await dl.path(),'utf8'));
    };
    const copy=await backup();
    assert.equal(copy.store,13);assert.deepEqual(copy.events,legacy.events);
    assert.equal('lock' in copy.settings,false);
    assert.deepEqual(await page.evaluate(()=>{
      const g=state.groups.find(g=>g.name==='Legacy');
      g.quantity={unit:'IU',mode:'ask',missing:'exclude'};
      const m=state.entries.find(m=>m.gid===g.gid);
      m.quantity={value:0,unit:'IU'};
      const [a,b,c]=state.events;
      a.quantity={unit:'IU',value:0.625};
      b.quantity={unit:'IU',value:0};
      c.quantity={unit:'mg',value:1000000};
      save();
      const text=JSON.stringify(backupPayload());
      const out=decodeStore(JSON.parse(text));
      const errors=[];
      for (const [i,change] of [
        p=>p.entries[0].quantity={unit:'mL',value:-1},
        p=>p.events[0].quantity.value=0.00001,
        p=>p.events[0].quantity.value=1000000.0001,
        p=>p.events[0].quantity.value='0',
        p=>p.events[0].quantity.unit='',
        p=>p.events[0].quantity.unit='x'.repeat(25),
        p=>p.events[0].quantity.unit='U\nL',
        p=>p.events[3].quantity={value:0,unit:'mL'},
        p=>p.groups.find(g=>g.name==='Legacy').quantity.missing='guess',
        p=>p.groups.find(g=>g.name==='Legacy').quantity.mode='other',
        p=>p.groups.find(g=>g.name==='Legacy').quantity.value=NaN,
        p=>p.groups.find(g=>g.name==='Legacy').quantity.value=Infinity,
        p=>p.groups.find(g=>g.type==='tally').quantity={unit:'mL'}
      ].entries()) {
        const p=JSON.parse(text);
        change(p);
        try {decodeStore(p);errors.push(i);} catch {}
      }
      const nulls=JSON.parse(text);
      nulls.events[0].quantity=null;
      nulls.events[1].quantity.value=null;
      nulls.entries[0].quantity=null;
      const clean=decodeStore(nulls);
      return [errors,out.groups.find(g=>g.name==='Legacy').quantity,
        out.entries.find(m=>m.id===state.events[1].mid).quantity,
        out.events.map(v=>v.quantity?.value ?? null),
        clean.events.slice(0,2).every(v=>!('quantity' in v)) && !('quantity' in clean.entries[0])];
    }),[[],{unit:'IU',mode:'ask',missing:'exclude'},{value:0,unit:'IU'},[.625,0,1000000,null],true]);
    await page.reload();
    assert.deepEqual(await page.evaluate(async()=>{
      const file=structuredClone(backupPayload());
      const apply=async(p,choice)=>{
        const promise=importPayloadText(JSON.stringify(p));
        if ($('confirm-overlay').hidden) throw new Error('Missing restore preview');
        settleConfirm(choice);await promise;
      };
      const before=localStorage.getItem(STORE_KEY);
      file.events[0].quantity.unit='mg';
      await apply(file,'extra');
      const sameUnit=localStorage.getItem(STORE_KEY)===before;
      Object.assign(file.events[0].quantity,{value:.2,unit:'IU'});
      await apply(file,'extra');
      const sameValue=localStorage.getItem(STORE_KEY)===before;
      file.events[0].quantity.unit='mL';
      await apply(file,'yes');
      const changed=state.events[0].quantity.unit;
      undo();
      const undone=state.events[0].quantity.unit;
      delete state.events[0].quantity;save();
      delete file.events[1].quantity;
      await apply(file,'extra');await apply(file,'extra');
      return [sameUnit,sameValue,changed,undone,state.events.length,state.events.map(v=>v.quantity?.value??null)];
    }),[true,true,'mL','IU',4,[.2,0,1000000,null]]);
    await page.reload();
    assert.deepEqual(await page.evaluate(async()=>{
      const check=await prepareUpdateData();
      return [check.status,check.markers,check.records,check.pending,check.responses,check.reminders];
    }),['prepared',2,4,1,1,1]);
    const prepared=await backup();
    assert.equal(prepared.store,15);assert.equal(prepared.events[0].quantity.unit,'mL');
    const simulateUpdate=()=>page.evaluate(()=>{
      const copy=JSON.parse(localStorage.getItem(UPDATE_COPY_KEY));
      copy.info.version='2026.12.20.1';
      localStorage.setItem(UPDATE_COPY_KEY,JSON.stringify(copy));
    });
    await simulateUpdate();
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>[updateDataStatus()?.status,storeRefused(),state.events.length,state.events[0]?.quantity?.value]),['verified',false,4,.2]);
    // A cancelled install followed by a legitimate log edit keeps the copy
    // available. A future install validates the latest log instead of treating
    // the new entry as evidence that migration lost or invented a record.
    assert.deepEqual(await page.evaluate(()=>{
      prepareUpdateData();
      state.events[0].quantity.value=.3;
      const committed=save({transactional:true});
      return [committed,updateDataStatus()?.status];
    }),[true,'retained']);
    assert.equal((await backup()).events[0].quantity.value,.2);
    await simulateUpdate();await page.reload();
    assert.deepEqual(await page.evaluate(()=>[updateDataStatus()?.status,storeRefused(),state.events[0]?.quantity?.value]),['verified',false,.3]);
    assert.equal((await backup()).events[0].quantity.value,.3);
    // A failed preflight or failed read-back must never mark a recovery copy verified.
    assert.deepEqual(await page.evaluate(()=>{
      save();
      const before=localStorage.getItem(STORE_KEY), old=Storage.prototype.setItem;
      const copy=localStorage.getItem(UPDATE_COPY_KEY);
      let error='';
      Storage.prototype.setItem=function(k,v){
        if (k===UPDATE_COPY_KEY) throw new DOMException('full','QuotaExceededError');
        return old.call(this,k,v);
      };
      try { prepareUpdateData(); } catch(e) { error=e.message; } finally { Storage.prototype.setItem=old; }
      return [error.includes('space'),localStorage.getItem(STORE_KEY)===before,localStorage.getItem(UPDATE_COPY_KEY)===copy,
        updateDataStatus()?.status==='prepared'];
    }),[true,true,true,false]);
    // Block a truncated primary even when it would be structurally valid.
    await page.evaluate(()=>prepareUpdateData());
    await simulateUpdate();
    const damaged=await page.evaluate(()=>{
      const data=JSON.parse(localStorage.getItem(STORE_KEY));
      data.events.pop();
      const raw=JSON.stringify(data);
      localStorage.setItem(STORE_KEY,raw);
      return raw;
    });
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>[updateDataStatus()?.status,storeRefused(),save(),localStorage.getItem(STORE_KEY)]),
      ['failed',true,false,damaged]);
    assert.equal((await backup()).events.length,4);
    // A valid older primary can be too large for a duplicate. Keep it
    // readable and exportable without permitting an unprotected write.
    await page.evaluate(raw=>{
      localStorage.removeItem(UPDATE_COPY_KEY);
      localStorage.setItem(STORE_KEY,JSON.stringify(raw));
    },legacy);
    await page.addInitScript(()=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if (k==='jabbity.pre-update.v1') throw new DOMException('full','QuotaExceededError');
        return original.call(this,k,v);
      };
    });
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>{
      state.events.pop();
      return [updateDataStatus()?.status,storeRefused(),save(),saveBlockedWhy().includes('Read-only'),JSON.parse(localStorage.getItem(STORE_KEY)).events.length];
    }),['failed',true,false,true,4]);
    const [dl]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>exportBackup())]);
    const fallback=JSON.parse(await fs.readFile(await dl.path(),'utf8'));
    assert.equal(fallback.store,13);assert.deepEqual(fallback.events,legacy.events);
    assert.equal('lock' in fallback.settings,false);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' schema 13 migration, optional quantities, conflicts, recovery and update validation');
  } finally {await browser.close();}
}
(async()=>{await run(chromium);await run(webkit);})().catch(e=>{console.error(e);process.exitCode=1;});
