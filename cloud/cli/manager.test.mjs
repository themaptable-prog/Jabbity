import {activity,observe,lastTask} from './progress.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {config,target,safeReport,random,files,revision,Halt,zone,sql,digest} from './core.mjs';
import {Cloud,inspectResources} from './provider.mjs';
import {operate} from './operations.mjs';

const a='1'.repeat(32),z='2'.repeat(32);
const stage=target('stage'),prod=target('production');
const blank=()=>({dns:[],routes:[],domains:[],scripts:[],databases:[]});
const code=expected=>e=>e instanceof Halt&&e.code===expected;
function fixture(t=stage){
  const state={worker:false,routed:false,db:null,applied:[],baseline:'stable'};
  const token=random(),key=random();
  const calls=[],writes=[],say=[],questions=[];
  const record={data:{env:t.env,progress:{},checkpoints:[]},file:'private',save(){}};
  const cf={
    async connect(){return {account:a,zone:z};},
    async inventory(){return structuredClone(state);},
    async create(){calls.push('create');return state.db=randomUUID();},
    async bookmark(id){assert.equal(id,state.db);calls.push('bookmark');return 'private-bookmark';},
    async migrate(){calls.push('migrate');state.applied=[...files];},
    async deploy(){calls.push('deploy');Object.assign(state,{worker:true,routed:true,configured:true,version:randomUUID()});},
    async key(id,v){calls.push('key');assert.equal(key,v);state.version=randomUUID();state.hasKey=true;},
    async checkKey(v){assert.equal(key,v);},
    async ready(){},async verify(){calls.push('verify');},async rollback(id,v){state.version=v;calls.push('rollback');}
  };
  const ui={say:m=>say.push(m),confirm:async(m,phrase)=>{questions.push(phrase);},pilot:async()=>key};
  const args={t,ui,cf,record,other:{},step(){},writes,configRoot:new URL('./fixtures',import.meta.url).pathname};
  return {args,record,cf,ui,state,calls,writes,key,token,questions,run:mode=>operate({...args,mode})};
}
test('separate environment configs with explicit custom domains and logging off',()=>{
  const x=config(stage,randomUUID()),y=config(prod,randomUUID());
  assert.match(x,/jabbity-stage-api/);assert.doesNotMatch(y,/stage/);
  assert.match(y,/jabbity-api/);assert.match(y,/enabled = false/);
  assert.throws(()=>config(prod,'not-an-id'),code('DATABASE'));
});
test('no remote writes in inspection',async()=>{
  const x=fixture();x.ui.pilot=()=>assert.fail();await x.run('inspect');assert.deepEqual(x.calls,[]);
});
test('first deployment, rerun without second D1 or key, update and rollback',async()=>{
  const x=fixture();await x.run('update');
  const v=x.state.version;
  assert.deepEqual(x.calls,['create','bookmark','migrate','deploy','key','verify']);
  assert.equal(x.record.data.signoff.revision,revision);
  assert.ok(!JSON.stringify(x.record.data).includes(x.key));
  x.calls.length=0;await x.run('update');assert.deepEqual(x.calls,['verify']);
  x.record.data.release='prior';x.calls.length=0;await x.run('update');
  assert.deepEqual(x.calls,['bookmark','deploy','verify']);assert.notEqual(x.state.version,v);
  await x.run('rollback');assert.equal(x.state.version,v);assert.ok(!x.record.data.signoff);
});
test('early cancellation exits without creating resources',async()=>{
  const x=fixture();x.ui.confirm=async()=>{throw new Halt('STOP');};
  await assert.rejects(x.run('update'),code('STOP'));assert.deepEqual(x.calls,[]);
});
test('production requires completed matching stage and a different pilot key',async()=>{
  const x=fixture(prod);await assert.rejects(x.run('update'),code('STAGE'));
  x.args.other={account:a,zone:z,active:'healthy',signoff:{version:'healthy',revision},keyHash:digest('Jabbity pilot '+x.key)};
  await assert.rejects(x.run('update'),code('KEY'));assert.deepEqual(x.calls,[]);
  delete x.args.other.keyHash;await x.run('update');assert.ok(x.questions.includes('APPROVED'));
});
test('wrong key does not deploy, migrate or rotate',async()=>{
  const x=fixture();await x.run('update');x.calls.length=0;x.record.data.release='prior';
  x.cf.checkKey=async()=>{throw new Halt('KEY',401);};
  await assert.rejects(x.run('update'),code('KEY'));assert.deepEqual(x.calls,[]);
});
test('failures preserve bookmark and resume without repeating successful creation',async()=>{
  const x=fixture();const fn=x.cf.migrate;x.cf.migrate=async()=>{throw new Halt('MIGRATE');};
  await assert.rejects(x.run('update'),code('MIGRATE'));
  assert.equal(x.record.data.checkpoints[0].bookmark,'private-bookmark');assert.equal(x.state.worker,false);
  x.cf.migrate=fn;await x.run('update');
  assert.equal(x.calls.filter(k=>k==='create').length,1);
});
test('paused manual verification resumes without re-deploying',async()=>{
  const x=fixture(),confirm=x.ui.confirm;
  x.ui.confirm=async(m,p)=>{if(p==='DEVICES PASS')throw new Halt('PENDING');};
  await assert.rejects(x.run('update'),code('PENDING'));assert.ok(!x.record.data.signoff);
  x.ui.confirm=confirm;x.calls.length=0;await x.run('verify');assert.deepEqual(x.calls,['verify']);assert.ok(x.record.data.signoff);
});
test('unknown or unrelated resources block changes',()=>{
  for(const alternative of [
    {dns:[{name:stage.api,type:'CNAME'}]},
    {domains:[{hostname:stage.api,service:'other'}]},
    {routes:[{pattern:'https://*.'+zone+'/*',script:'other'}]},
    {routes:[{pattern:stage.api+'/sub/*',script:'other'}]},
    {dns:[{name:'*.'+zone,type:'A'}]}
  ])assert.throws(()=>inspectResources(stage,{...blank(),...alternative}),code('HOST'));
  const d=blank();d.dns.push({name:zone,type:'MX',content:'mail.example'});
  const sig=inspectResources(stage,d).baseline;d.dns[0].content='changed.example';assert.notEqual(inspectResources(stage,d).baseline,sig);
});
test('concurrent change after confirmation fails closed',async()=>{
  const x=fixture();x.ui.confirm=async()=>{x.state.baseline='new';};
  await assert.rejects(x.run('update'),code('CONCURRENT'));assert.deepEqual(x.calls,[]);
});
test('cannot overwrite changed migration or foreign DB',async()=>{
  const x=fixture();x.record.data.sql={[files[0]]:'modified'};await assert.rejects(x.run('update'),code('CONFIG'));
  x.record.data.sql=sql;x.record.data.id=randomUUID();await assert.rejects(x.run('update'),code('DATABASE'));
});
test('safe report never copies arbitrary provider or command errors',()=>{
  const privateText=random()+' test@example.org '+randomUUID();
  const r=safeReport('stage','update',7,'REVIEW',new Error(privateText),['deploy Worker',privateText]);
  assert.ok(!r.includes(privateText));assert.match(r,/deploy Worker/);
  const h=safeReport('stage','update',7,'REVIEW',new Halt('AUTH',403,10000));
  assert.match(h,/HTTP 403/);assert.match(h,/Cloudflare code 10000/);
});
test('provider checks denied tokens without recording Cloudflare response body',async()=>{
  const c=new Cloud(stage,random(),async()=>Response.json({success:false,errors:[{message:random(),code:10000}]},{status:403}));
  await assert.rejects(c.connect(),code('AUTH'));
});
test('provider sees only approved zone and checks remote bindings, chronology and migrations',async()=>{
  const version=randomUUID(),id=randomUUID(),requests=[];
  const cloud=new Cloud(stage,random(),async(url,opts)=>{
    requests.push(url);const path=new URL(url).pathname;
    let r;
    if(path.endsWith('/zones'))r=[{id:z,account:{id:a},name:zone,status:'active'}];
    else if(path.endsWith('/domains'))r=[{hostname:stage.api,service:stage.worker}];
    else if(path.endsWith('/scripts'))r=[{id:stage.worker}];
    else if(path.endsWith('/database'))r=[{name:stage.db,uuid:id}];
    else if(path.endsWith('/query')){
      const q=JSON.parse(opts.body).sql;
      const results=q.includes('sqlite_master')?['packets','snapshots','d1_migrations']:q.includes('ORDER BY id')?files:
        q.includes('packets')?['box','id','body','expires']:['slot','body','written'];
      r=[{success:true,results:results.map(name=>({name}))}];
    }else if(path.endsWith('/settings'))r={bindings:[{name:'DB',type:'d1',id},{name:'ENVIRONMENT',type:'plain_text',text:'stage'},
      {name:'WEB_ORIGIN',type:'plain_text',text:stage.origin},{name:'PILOT_KEY',type:'secret_text'}]};
    else if(path.endsWith('/deployments'))r={deployments:[{versions:[{percentage:100,version_id:version}]}]};
    else if(path.endsWith('/schedules'))r={schedules:[{cron:'17 * * * *'}]};
    else if(path.endsWith('/subdomain'))r={enabled:false,previews_enabled:false};
    else r=[];
    return Response.json({success:true,result:r});
  });
  await cloud.connect();const s=await cloud.inventory();assert.equal(s.db,id);assert.equal(s.version,version);
  assert.ok(s.hasKey&&s.configured&&s.routed);
  assert.ok(requests.every(u=>u.startsWith('https://api.cloudflare.com/client/v4/')));
});
test('invalid Cloudflare auth headers produce AUTH with no credential or provider text',async()=>{
  const marker=random();
  const c=new Cloud(stage,marker,async()=>Response.json({success:false,errors:[{code:6003,message:marker}]},{status:400}));
  await assert.rejects(c.connect(),e=>{
    const r=safeReport('stage','inspect',2,'REVIEW',e);
    return e.code==='AUTH'&&r.includes('6003')&&!r.includes(marker);
  });
});
test('an incomplete API listing cannot be mistaken for a free hostname',async()=>{
  const c=new Cloud(stage,random(),async()=>Response.json({success:true,result:[],result_info:{total_count:5,total_pages:1}}));
  await assert.rejects(c.connect(),code('PAGES'));
});

test('a Cloudflare credential cannot also be used as a pilot key',async()=>{
  const x=fixture();x.cf.token=x.key;
  await assert.rejects(x.run('update'),code('KEY'));assert.deepEqual(x.calls,[]);
});
test('no rollback is allowed after the first installation',async()=>{
  const x=fixture();await x.run('update');x.calls.length=0;
  await assert.rejects(x.run('rollback'),code('ROLLBACK'));assert.deepEqual(x.calls,[]);
});

test('quiet task reports immediately, repeats, then stops on completion',async()=>{
  const pulses=[];
  observe((...args)=>pulses.push(args));
  try{
    const pending=activity('CLI',5000,()=>new Promise(r=>setTimeout(()=>r(42),80)),{interval:10,log:()=>{}});
    assert.deepEqual(pulses,[['CLI',0,5]]);
    assert.equal(await pending,42);
    assert.ok(pulses.length>=2);
    const count=pulses.length;
    await new Promise(r=>setTimeout(r,30));
    assert.equal(pulses.length,count);
  }finally{observe(()=>{});}
});
test('hung task is cancelled once and reports only its safe label and timing',async()=>{
  let stopped=0;
  await assert.rejects(activity('LOCALSQL',50,()=>new Promise(()=>{}),
    {interval:10,onTimeout:()=>{stopped++},log:()=>{}}),code('TIMEOUT'));
  assert.equal(stopped,1);
  assert.equal(lastTask().kind,'LOCALSQL');
  assert.deepEqual(Object.keys(lastTask()),['kind','elapsed','max']);
});
test('unrecognised task names are rejected before printing or starting work',async()=>{
  let called=false;
  const mark=()=>{called=true;};
  await assert.rejects(activity('private token',50,mark,{log:mark}),code('UNEXPECTED'));
  assert.equal(called,false);
});
