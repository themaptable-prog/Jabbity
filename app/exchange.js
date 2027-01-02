/* Foreground, opt-in relay. Each disclosure is rebuilt from an allow list.
   A relay acceptance, a device receipt and a recorded action are distinct. */
'use strict';
const Exchange=(()=>{
  const V=Vault,{db,who,un,b64,bytes,random,fingerprint,commit}=V;
  const now=()=>new Date().toISOString(),id=()=>random(18);
  const valid=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{24}$/.test(s);
  const hosts={stage:'https://jabbity-stage-api.themaptable.com',production:'https://jabbity-api.themaptable.com'};
  async function call(path,data,cfg=db){
    if(!hosts[cfg.environment]||!cfg.pilot)throw Error('Configure access first.');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
    try{
      const r=await fetch(hosts[cfg.environment]+'/v1/'+path,{method:'POST',body:JSON.stringify(data),
        signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'Authorization':'Bearer '+cfg.pilot,'Content-Type':'application/json'}});
      if(!r.ok){
        if(path==='email/start'){
          const problem=await r.json().catch(()=>({})),reasons={
            address:'Check the email address.',mail_disabled:'Email is not configured on this service. Ask the owner to enable verification.',
            sender_rejected:'The email service declined the message. Check the sender and sending permission.',
            sender_busy:'The email provider is busy. Please try later.',
            sender_timeout:'The provider did not confirm the send. Check your inbox before retrying.',
            wait:'Request limit reached. Wait before asking again.'
          };
          const err=Error(reasons[problem.reason]||({429:reasons.wait,403:'This app origin is not enabled for verification.',404:'The service needs the verification update.'})[r.status]||'Email verification is unavailable. Check the service setup.');
          err.retryAfter=Number(problem.retryAfter)||0;throw err;
        }
        if(path==='invite/redeem')throw Error('The code is expired, used or invalid. Request a new code.');
        throw Error('Relay returned '+r.status+'. Check pilot access and the environment.');
      }
      return await r.json();
    }finally{clearTimeout(timer);}
  }
  if(!db)return {call};
  const signing=nacl.sign.keyPair.fromSeed(un(db.sign,32)),box=nacl.box.keyPair.fromSecretKey(un(db.box,32));
  const me=b64(signing.publicKey);
  const peer=key=>db.peers.find(p=>p.sign===key);
  async function card(){
    const address=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes('mail:'+db.read))));
    return 'J1.'+[me,b64(box.publicKey),address].join('.');
  }
  function parseDevice(label,code){
    const [v,sign,pub,address,...rest]=code.trim().split('.');
    if(!label||v!=='J1'||rest.length||sign===me||peer(sign))throw Error('Use a new device code and a local label.');
    for(const s of [sign,pub,address])un(s,32);
    return {label,sign,pub,address,verified:false};
  }
  function add(label,code){
    const next=parseDevice(label,code);
    commit(d=>d.peers.push(next));
  }
  function confirmDevice(label,code,familyName){
    if(who.child||!db.online)throw Error('Open a connected adult profile to add a device.');
    const sign=code.split('.')[1],known=peer(sign);
    if(known&&code!==['J1',known.sign,known.pub,known.address].join('.'))throw Error('Check this device again.');
    const next=known||parseDevice(label,code);
    commit(d=>{
      if(!known)d.peers.push(next);
      next.verified=true;
      if(familyName)d.families.push({id:random(18),name:familyName,organiser:sign,roles:{[who.id]:'Member'}});
    });
  }
  function encode(p,key,body){
    const statement=bytes(JSON.stringify({version:1,key,from:me,to:p.sign,at:now(),body}));
    const message=nacl.sign(statement,signing.secretKey);
    const ephemeral=nacl.box.keyPair(),nonce=nacl.randomBytes(24);
    const sealed=nacl.box(new Uint8Array([...signing.publicKey,...message]),nonce,un(p.pub,32),ephemeral.secretKey);
    return b64(new Uint8Array([...ephemeral.publicKey,...nonce,...sealed]));
  }
  function decode(packet){
    if(!valid(packet.id)||packet.body.length>200000)throw Error('Invalid packet.');
    const a=un(packet.body),plain=nacl.box.open(a.slice(56),a.slice(32,56),a.slice(0,32),box.secretKey);
    const p=plain&&peer(b64(plain.slice(0,32)));
    if(!p?.verified)throw Error('Unknown device.');
    const signed=plain.slice(32);
    const data=signed&&nacl.sign.open(signed,un(p.sign,32));
    if(!data)throw Error('Signature rejected.');
    const x=JSON.parse(V.dec.decode(data));
    if(x.version!==1||x.from!==p.sign||x.to!==me||x.key!==packet.id||!Number.isFinite(Date.parse(x.at)))throw Error('Wrong destination.');
    return x;
  }
  function queue(p,body){
    if(!p?.verified||!db.peers.includes(p))throw Error('Verify this device first.');
    const key=id(),text=encode(p,key,body);
    if(text.length>200000)throw Error('This update is too large. Share a shorter date range.');
    db.out.push({key,to:p.sign,kind:body.kind,grant:body.grant,rev:body.rev,text,status:'Queued',at:now(),person:who.id});
    return key;
  }
  const scope=(g,at)=>(!g.start||at>=g.start)&&(!g.end||at<g.end);
  const occurrence=(s,a)=>JSON.stringify([s.gid,s.rid||null,s.sid||s.schedule?.sid||null,a]);
  const slot=(grant,key)=>fingerprint(grant.id+key);
  // Bound each side separately so an unresolved earlier time cannot starve the next alert.
  function sharedTimes(source,grant){
    const time=now(),base=grant.start&&grant.start>time?new Date(Date.parse(grant.start)-1).toISOString():time;
    const times=collectReminderTimes(source,base,16,32);
    const allowed=t=>!t.blocked&&scope(grant,t.at)&&scope(grant,t.when);
    return [...times.due.filter(allowed).slice(-6),...times.upcoming.filter(allowed).slice(0,6)];
  }
  function project(grant){
    const group=groupById(grant.gid);
    if(!group||grant.revoked)return {closed:true};
    const f=grant.fields;
    const rows=state.events.filter(e=>e.gid===group.gid&&(!grant.event||grant.event===e.eid)&&scope(grant,e.at));
    const records=rows.map(e=>{
      const r={};
      if(f.includes('time'))r.time=e.at;
      if(f.includes('amount'))r.amount=e.quantity?quantityText(e.quantity):e.unit?e.amount+' '+e.unit:null;
      if(f.includes('site'))r.site=e.mid&&byId(e.mid)?markerName(byId(e.mid)):e.deadCopy?.name||null;
      return r;
    });
    const view={name:grant.alias,records,fields:f};
    if(grant.respond&&!grant.event){
      view.turns=[];
      for(const source of reminderSources([group])){
        if(!isActivityReminder(source)||scheduleStopped(source))continue;
        for(const row of sharedTimes(source,grant)){
        const key=occurrence(source,row.at),target=activityTarget(source,row.at);
        const q=quantityOf(group,target.mid&&byId(target.mid));
        const amount=group.type==='tally'?target.amount===null?null:target.amount+' '+target.unit:q?quantityText(q):null;
        const needsInput=group.type==='tally'?(!target.mid||target.amount===null):needsQuantityPrompt(group,target.mid&&byId(target.mid));
        const delay=nextSnooze(source,row.at);
        const token=slot(grant,key),stamp=fingerprint(JSON.stringify([key,row.when,target,amount,needsInput,delay]));
        const choice=!needsInput && missedMedication({...row,g:source});
        const onTime=choice && choice.action==='Taken' && scope(grant,choice.at) ? choice.at : null;
        view.turns.push({token,stamp,when:row.when,amount,needsInput,delay,...(onTime?{onTime}:{})});
        }
      }
      view.decisions=db.review.filter(r=>r.person===who.id&&r.gid===group.gid&&scope(grant,r.at)).map(r=>({token:slot(grant,r.address),status:r.status}));
    }
    return view;
  }
  function publish(g,force=false){
    const view=project(g),stamp=fingerprint(JSON.stringify(view));
    if(!force&&g.stamp===stamp)return;
    // Outdated unsent snapshots carry no additional event history.
    for(const o of db.out)if(o.kind==='view'&&o.grant===g.id&&o.text){delete o.text;o.status='Superseded';}
    queue(peer(g.to),{kind:'view',grant:g.id,rev:++g.rev,view});
    g.stamp=stamp;
  }
  function grant(config){
    if(!groupById(config.gid)||!config.alias||!config.fields.length||config.start&&config.end&&config.start>=config.end||
        config.respond&&(config.event||!config.fields.includes('time')||!config.fields.includes('amount')))throw Error('Check medication, dates and fields. Action access requires time and amount for the medication.');
    commit(d=>{
      const g={...config,id:id(),person:who.id,rev:0};d.grants.push(g);publish(g);
    });
  }
  function refresh(){
    if(storeRefused()||storageWarned||!storeCurrent())throw Error('Check local saving first.');
    const changed=db.grants.filter(g=>!g.revoked&&g.person===who.id&&g.stamp!==fingerprint(JSON.stringify(project(g))));
    if(changed.length)commit(()=>changed.forEach(g=>publish(g)));
  }
  function revoke(g){
    commit(()=>{g.revoked=true;publish(g,true);});
  }
  function report(item,t,action,onTime=false){
    if(!db.inbox.includes(item)||db.reports.some(r=>r.sentTo===item.from&&r.grant===item.grant&&r.stamp===t.stamp)||!item.view.turns?.includes(t)||!['given','observed','skip','snooze'].includes(action))throw Error('Refresh the shared item.');
    if(t.needsInput&&['given','observed'].includes(action))throw Error('The owner must enter the amount.');
    if(onTime && (action!=='given'||!scheduleISO(t.onTime)||Date.parse(t.onTime)>Date.now()))throw Error('Review this reminder again.');
    commit(d=>{
      const body={kind:'answer',grant:item.grant,token:t.token,stamp:t.stamp,action,
        at:onTime?t.onTime:now(),...(onTime?{onTime:true}:{})};
      const key=queue(peer(item.from),body);
      d.reports.push({...body,from:me,key,person:who.id,sentTo:item.from,when:t.when,...(onTime?{reportedAt:now()}:{})});
    });
    changed();
  }
  function receive(x){
    const b=x.body||{},p=peer(x.from);
    if(b.kind==='ack'){
      const row=db.out.find(o=>o.key===b.ref&&o.to===x.from);
      if(row){row.status=b.ok?'Received':'Rejected';row.received=now();delete row.text;}
      p.last=x.at;return;
    }
    const seen=db.seen.find(s=>s.key===x.key&&s.from===x.from);
    let ok=seen?.ok??true;
    if(!seen){
      if(b.kind==='outcome'&&valid(b.ref,24)&&['Applied','Needs review','Already answered'].includes(b.result)){
        const report=db.reports.find(r=>r.key===b.ref&&r.sentTo===x.from);
        if(report){report.result=b.result;const delivery=db.out.find(o=>o.key===b.ref&&o.to===x.from);if(delivery)delivery.result=b.result;}
      }else if(b.kind==='view'&&valid(b.grant)&&Number.isSafeInteger(b.rev)&&b.rev>0){
        let row=db.inbox.find(i=>i.grant===b.grant&&i.from===x.from);
        const view=b.view;
        if(!view||(!view.closed&&(typeof view.name!=='string'||!Array.isArray(view.records)||
          view.records.some(r=>!r||typeof r!=='object')||!Array.isArray(view.fields)||view.fields.some(f=>!['time','amount','site'].includes(f))||
          (view.turns!==undefined&&(!Array.isArray(view.turns)||view.turns.some(t=>!valid(t?.token)||!valid(t.stamp)||!scheduleISO(t.when)))))))ok=false;
        else if(!row||row.rev<b.rev){
          if(!row){row={from:x.from,grant:b.grant};db.inbox.push(row);}
          if(view.closed)for(const o of db.out.filter(o=>o.to===x.from&&o.grant===b.grant&&o.kind==='answer'&&o.text)){delete o.text;o.status='Access withdrawn';}
          Object.assign(row,{view,rev:b.rev,at:now()});
        }
      }else if(b.kind==='answer'){
        const g=db.grants.find(g=>g.id===b.grant&&g.to===x.from&&!g.revoked&&g.respond);
        if(!g||!valid(b.token)||!valid(b.stamp)||!['given','observed','skip','snooze'].includes(b.action)||!scheduleISO(b.at))ok=false;
        else db.reports.push({key:x.key,from:x.from,person:g.person,grant:g.id,token:b.token,stamp:b.stamp,action:b.action,at:b.at,...(b.onTime===true?{onTime:true,reportedAt:x.at}:{})});
      }else if(b.kind==='request'){
        for(const g of db.grants)if(g.to===x.from&&!g.revoked)g.stamp=null;
      }else if(b.kind!=='ping')ok=false;
      db.seen.push({key:x.key,from:x.from,ok,at:now()});
    }
    p.last=x.at;
    queue(p,{kind:'ack',ref:x.key,ok});
  }
  function reconcile(){
    if(storeRefused()||storageWarned||!storeCurrent()||appLocked)return;
    const incoming=db.reports.filter(r=>r.from!==me&&r.person===who.id&&!r.processed);
    for(const r of incoming){
      const g=db.grants.find(g=>g.id===r.grant&&g.to===r.from&&g.respond&&!g.revoked);
      const reject=reason=>commit(()=>{r.issue=reason;r.processed=now();});
      if(!g){reject('Access ended');continue;}
      const existing=state.responses.find(a=>a.gid===g.gid&&slot(g,occurrence(a,a.at))===r.token&&['actioned','ignored'].includes(a.kind));
      if(existing){
        commit(()=>{r.address=occurrence(existing,existing.at);r.processed=now();r.issue=existing.kind==='ignored'?'Conflicts with skip':'Already answered';});continue;
      }
      const turn=project(g).turns?.find(t=>t.token===r.token&&t.stamp===r.stamp);
      if(!turn||Date.parse(r.at)>Date.now()||(r.onTime&&(r.action!=='given'||turn.onTime!==r.at))||turn.needsInput&&['given','observed'].includes(r.action)){
        reject('Time, amount or turn changed. Check the original record.');continue;
      }
      const source=reminderSources().filter(s=>s.gid===g.gid).find(src=>{
        return sharedTimes(src,g).some(row=>slot(g,occurrence(src,row.at))===r.token);
      });
      if(!source){reject('No matching source');continue;}
      const times=reminderInstances(source,now(),8);
      const row=sharedTimes(source,g).find(row=>slot(g,occurrence(source,row.at))===r.token);
      const action=r.action==='skip'?'ignored':r.action==='snooze'?'snoozed':'actioned';
      if(action==='snoozed'&&!turn.delay){reject('A custom delay is required.');continue;}
      const to=action==='snoozed'?new Date(Date.parse(r.at)+turn.delay*60000).toISOString():null;
      if(to&&times.upcoming.some(t=>t.at!==row.at&&t.when<=to)){reject('Another turn comes first.');continue;}
      if(to&&Date.parse(to)<=Date.now()){reject('Snooze has elapsed');continue;}
      const address=occurrence(source,row.at);
      const okay=answerReminder(source,row.at,action,to,{when:row.when,activityAt:r.at,recordedBy:peer(r.from)?.label||'Shared device'});
      commit(()=>{
        r.processed=now();r.address=address;
        if(okay)r.applied=state.responses.at(-1).id;
        else r.issue='Could not apply. Check the record.';
      });
    }
    for(const report of db.reports.filter(r=>r.from!==me&&r.person===who.id&&r.processed&&!r.receipt&&peer(r.from)?.verified)){
      commit(()=>{report.receipt=queue(peer(report.from),{kind:'outcome',ref:report.key,result:report.applied?'Applied':report.issue==='Already answered'?'Already answered':'Needs review'});});
    }
    const updates=[];
    for(const a of state.responses.filter(a=>a.kind==='actioned')){
      const address=occurrence(a,a.at);
      const reports=db.reports.filter(r=>r.person===who.id&&r.address===address);
      const given=reports.filter(r=>r.action==='given').length+Number(!reports.some(r=>r.applied===a.id));
      if(given<2)continue;
      const previous=db.review.find(i=>i.person===who.id&&i.address===address);
      if(previous?.count===given)continue;
      updates.push({address,gid:a.gid,at:a.at,person:who.id,count:given,status:'Possible multiple doses',changed:now()});
    }
    if(updates.length)commit(d=>{
      for(const u of updates){
        const old=d.review.find(i=>i.address===u.address&&i.person===who.id);
        if(old)Object.assign(old,u);else d.review.push(u);
      }
    });
  }
  const changed=()=>window.dispatchEvent(new Event('jabbity:exchange'));
  let running=false,lastError='',lastSync=null,again=false;
  async function sync(manual=false){
    if(appLocked||window.JabbityNative?.job&&!V.background())return;
    if(running){again=true;return;}
    running=true;
    try{
      reconcile();refresh();if(!db.online){lastError='';return;}
      V.current();
      const packets=(await call('pull',{secret:db.read})).packets;
      const changes=[];
      let rejected=0,received=0,failures=0;
      for(const packet of packets){
        let x;
        try{x=decode(packet);}catch{rejected++;}
        if(x){
          const b=x.body||{},fresh=!db.seen.some(s=>s.key===x.key&&s.from===x.from);
          const prior=b.kind==='view'&&db.inbox.find(i=>i.grant===b.grant&&i.from===x.from);
          const last=prior?.rev;
          const result=b.kind==='outcome'&&db.reports.find(r=>r.key===b.ref&&r.sentTo===x.from);
          const before=result?.result;
          commit(()=>receive(x));
          if(fresh){
            if(b.kind==='view'){
              const item=db.inbox.find(i=>i.grant===b.grant&&i.from===x.from);
              if(item&&item.rev!==last&&item.rev===b.rev)changes.push({from:x.from,item,fresh:!prior});
            }else if(b.kind==='answer'){
              const report=db.reports.find(r=>r.from===x.from&&r.key===x.key);
              if(report)changes.push({from:x.from,report});
            }else if(result&&result.result!==before)changes.push({from:x.from,report:result});
          }
          received=changes.length;
        }
        await call('remove',{secret:db.read,id:packet.id});
      }
      reconcile();refresh();
      if(manual)commit(()=>{for(const p of db.peers)if(p.verified)queue(p,{kind:'ping'});});
      for(const row of db.out.filter(o=>o.text&&(manual||!o.tried||Date.now()-Date.parse(o.tried)>120000))){
        const p=peer(row.to);if(!db.online)break;
        if(!row.text||!db.out.includes(row))continue;
        if(!p?.verified)continue;
        try{
          await call('send',{id:row.key,box:p.address,body:row.text});
          commit(()=>{row.tried=now();row.status='Awaiting device';if(row.kind==='ack')delete row.text;});
        }catch{failures++;commit(()=>{row.status='Failed';row.tried=now();});}
      }
      if(db.out.some(o=>o.kind==='ack'&&!o.text)||db.out.length>150)commit(d=>{
        d.out=d.out.filter((o,i,all)=>o.text||(o.kind!=='ack'&&i>=all.length-150));
        d.seen=d.seen.filter(s=>Date.now()-Date.parse(s.at)<30*86400000);
      });
      lastError=[rejected?rejected+' unverified packets discarded. Pair both devices before sending.':'',failures?failures+' sends failed. Retry.':''].filter(Boolean).join(' ');
      lastSync=now();
      if(db.alerts&&(received||lastError||manual))toast(lastError|| (received?'Shared data received':'Relay checked'));
      if(received&&(db.changeNotice||db.reportAlerts!==false))window.notifyExchange?.(changes).catch(()=>toast('Check sharing alerts.'));
    }catch(err){lastError=err.message||'Could not sync.';if(db.alerts)toast('Sync incomplete. Open People.');}
    finally{running=false;changed();if(again){again=false;schedule();}}
  }
  let timer;
  const schedule=()=>{if(window.JabbityNative?.job)return;clearTimeout(timer);timer=setTimeout(()=>sync(),650);};
  addEventListener('jabbity:saved',schedule);
  addEventListener('online',schedule);
  addEventListener('jabbity:unlocked',schedule);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  setInterval(()=>{if(!window.JabbityNative?.job&&db.online&&!document.hidden)sync();},60000);
  schedule();
  return {call,card,add,confirmDevice,grant,project,report,revoke,sync,refresh,peer,me,reconcile,
    request:p=>commit(()=>queue(p,{kind:'request'})),info:()=>({running,lastSync,lastError})};
})();
