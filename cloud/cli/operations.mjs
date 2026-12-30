import fs from 'node:fs';
import {join} from 'node:path';
import {config,ensure,files,Halt,read,release,revision,root,sql,utc,zone,digest} from './core.mjs';
const complete=s=>s.worker&&s.hasKey&&s.configured&&s.routed&&s.applied.length===files.length;
const identity=s=>JSON.stringify([s.db,s.worker,s.version,s.hasKey,s.mail,s.routed,s.configured,s.applied,s.baseline]);
export function verifyState(t,s,db,other,configRoot=root){
  ensure(!db.id||db.id===s.db,'DATABASE');
  ensure(!s.db||s.db!==other.id,'DATABASE');
  ensure(!db.active||s.worker,'WORKER');
  for(const [name,hash] of Object.entries(db.sql||{}))ensure(sql[name]===hash,'CONFIG');
  const path=join(configRoot,'cloud','wrangler.'+t.env+'.toml');
  if(fs.existsSync(path))ensure(s.db&&read(path).replaceAll('\r','').trim()===config(t,s.db).trim(),'CONFIG');
}
export function owned(db,s){
  ensure(!s.db||(db.id===s.db&&db.account&&db.zone),'OWNERSHIP');
  ensure(!s.worker||(db.active&&db.active===s.version&&db.keyHash&&s.hasKey&&s.routed),'OWNERSHIP');
  ensure(!db.active||s.worker,'WORKER');
}
export async function operate({mode,t,ui,cf,record,other,step,writes,configRoot=root,automation=null}){
  if(automation)ensure(mode==='update','INPUT');
  const db=record.data,save=()=>record.save();
  const action=async(name,f)=>{writes.push(name);return f();};
  const mark=n=>{db.progress[n]=utc();save();};
  const {account,zone:zoneId}=await cf.connect();
  ensure((!db.account||db.account===account)&&(!db.zone||db.zone===zoneId),'ZONE');
  if(mode==='update'&&t.env==='production'){
    const proof=automation?automation.staging:other.signoff;
    ensure(other.account===account&&other.zone===zoneId&&proof?.revision===revision&&
      proof?.version===other.active&&other.active&&(!automation||proof===other.automatedCheck),automation?'GATE':'STAGE');
  }
  ui.say('Active zone '+zone+'  /  account ending '+account.slice(-6)+'. Compare this suffix with the account in Cloudflare.');
  step(3);
  const scan=async()=>{
    const s=await cf.inventory();
    verifyState(t,s,db,other,configRoot);
    return s;
  };
  let s=await scan();
  if(automation)owned(db,s);
  const initial=s.baseline;
  ui.say('Worker '+t.worker+'  '+(s.worker?'found':'new')+'  /  '+t.api+'  '+(s.routed?'linked':'unlinked'));
  ui.say('Database '+t.db+'  '+(s.db?'found, ending '+s.db.slice(-6):'new')+'  /  '+s.applied.length+' of '+files.length+' migrations present.');
  ui.say('Pilot key '+(s.hasKey?'already configured. It will be preserved.':'missing. Setup will ask for a new key.'));
  if(db.active&&db.active!==s.version)ui.say('The live Worker version differs from the last local record.');
  ui.say('Email verification for '+t.env+' · '+(s.mail?'key present. Test delivery separately.':'key missing. Supply the verified sender key during Update.'));
  if(mode==='inspect'){ui.say('Read-only inspection complete. No Cloudflare resources changed.');return;}
  step(4);
  const caughtUp=db.active===s.version&&db.release===revision&&complete(s);
  const mail=mode==='update'&&!s.mail&&ui.mail?await ui.mail(t):'';
  const change=mode==='update'&&(!caughtUp||!!mail);
  if(mode==='verify')ensure(complete(s),'WORKER');
  if(change&&!s.worker&&db.keyHash)ui.say('Resume setup using the original saved pilot key if one was already generated.');
  const checkpoint=[...db.checkpoints].reverse().find(c=>c.after===s.version&&c.version&&c.version!==s.version&&c.db===s.db);
  if(mode==='rollback'){
    ensure(checkpoint&&s.version===db.active&&complete(s),'ROLLBACK');
    ui.say('Recovery point '+checkpoint.time+' · previous version ending '+checkpoint.version.slice(-6)+'. D1 stays at its present schema.');
    ui.say('Review the previous release for compatibility with current database tables before continuing.');
  }
  if(change){
    ui.say('Plan for '+t.env+' at '+t.api);
    ui.say('  '+(s.db?'Use the dedicated D1 database.':'Create the dedicated D1 database.')+' Record its Time Travel bookmark.');
    ui.say('  Pending SQL files: '+(files.slice(s.applied.length).join(', ')||'none'));
    ui.say('  Publish the Worker, custom domain and hourly cleanup trigger. Run disposable delivery and restore tests.');
    ui.say('  The CLI will check the D1 binding and compare unrelated Workers, routes and DNS before and after.');
    ui.say('  Keep your existing reminder method during testing. This does not install the app. Existing sender credentials are preserved.');
    if(!db.id&&s.db){
      ui.say('This computer has no prior record for the existing database. Check the name and UUID suffix above in the dashboard.');
      await ui.confirm('Confirm the existing resource is dedicated to this Jabbity environment.','ADOPT '+t.env);
    }
    if(db.active&&s.version!==db.active){
      const prior=db.checkpoints.at(-1);
      ensure(prior?.pending&&prior.revision===revision&&prior.db===s.db,'CONCURRENT');
      await ui.confirm('A previous deployment stopped midway. Check the current version in Cloudflare before resuming.','RESUME '+t.env);
    }
    if(!automation&&t.env==='production')await ui.confirm('Confirm independent security review, staging device tests and production approval.','APPROVED');
  }else if(mode!=='rollback'){
    ui.say(caughtUp?'Same release already deployed. No deployment or migration will run.':'Verify the existing service without deploying.');
    ui.say('Verification sends random test data and deletes it again.');
  }
  if(mode==='verify'&&db.active&&s.version!==db.active)throw new Halt('CONCURRENT');
  if(!change&&mode!=='rollback'&&!db.active)await ui.confirm('Check the existing Jabbity domain and service owner in the dashboard.','VERIFY '+t.env);
  const key=await ui.pilot(t,!s.hasKey);
  ensure(key!==cf.token&&key!==cf.dnsReader?.token,'KEY');
  const keyHash=digest('Jabbity pilot '+key);
  ensure(keyHash!==other.keyHash,'KEY');
  if(automation)ensure(!db.keyHash||keyHash===db.keyHash,'KEY');
  if(s.hasKey){
    ensure(s.routed,'HOST');
    await cf.ready();await cf.checkKey(key);
  }
  if(!automation)await ui.confirm('Confirm the account suffix, target and plan above. Empty input stops safely.',
    (mode==='rollback'?'ROLLBACK':change?'DEPLOY':'TEST')+' '+t.env);
  ensure(identity(await scan())===identity(s),'CONCURRENT');
  if(db.revision!==revision){db.progress={};db.revision=revision;}
  Object.assign(db,{account,zone:zoneId,keyHash});mark(1);
  if(mode==='update')mark(2);
  if(change||mode==='rollback'){delete db.signoff;delete db.automatedCheck;for(const n of [3,4,5,6,7,8])delete db.progress[n];save();}
  if(change&&!s.db){
    step(5);
    db.id=await action('create D1',()=>cf.create());save();
    s=await scan();ensure(s.db===db.id&&!s.applied.length&&!s.worker&&s.baseline===initial,'CREATE');
  }
  db.id=s.db;save();
  let point;
  if(change||mode==='rollback'){
    step(6);
    const bookmark=await cf.bookmark(s.db);
    point={time:utc(),revision,release,db:s.db,bookmark,version:s.version||null,pending:true,mode};
    db.checkpoints.push(point);mark(3);
    ui.say('Recovery point saved privately at '+record.file);
    ui.say('Keep that file for rollback. Never paste it in chat or add it to Git.');
    ensure(identity(await scan())===identity(s),'CONCURRENT');
  }
  if(change){
    step(7);
    if(s.applied.length<files.length)await action('apply migrations',()=>cf.migrate(s.db));
    const migrated=await scan();
    ensure(migrated.applied.length===files.length,'MIGRATE');
    ensure(identity({...migrated,applied:s.applied})===identity(s),'CONCURRENT');
    db.sql=sql;mark(4);
    step(8);
    await action('deploy Worker',()=>cf.deploy(s.db));
    if(!s.hasKey)await action('set pilot key',()=>cf.key(s.db,key));
    if(mail)await action('enable email verification',()=>cf.mailKey(s.db,mail));
  }
  if(mode==='rollback'){
    step(12);
    await action('rollback Worker',()=>cf.rollback(s.db,checkpoint.version));
  }
  step(9);
  const live=await scan();
  ensure(initial===live.baseline,'CONCURRENT');
  ensure(complete(live)&&(!(mail||s.mail)||live.mail||mode==='rollback'),'DEPLOY');
  if(mode==='rollback')ensure(live.version===checkpoint.version,'ROLLBACK');
  if(!point)ensure(live.version===s.version,'CONCURRENT');
  if(point){point.after=live.version;point.pending=false;}
  db.active=live.version;
  if(change)db.release=revision;
  if(mode==='rollback')db.release=null;
  mark(5);
  await cf.ready();
  await action('synthetic checks',()=>cf.verify(key));
  mark(6);
  ui.say('PASS  HTTPS, environment, origin restrictions, authentication, duplicate delivery, mailbox isolation and snapshot cleanup.');
  ui.say('PASS  No unexpected DNS, route or unrelated Worker changes detected during this run.');
  if(mode==='rollback'){ui.say('Worker rollback verified. Recheck devices and any pending activity.');return;}
  if(automation){
    ensure(db.release===revision&&identity(await scan())===identity(live),'CONCURRENT');
    // This is a service check only. Manual phone and policy sign-offs stay separate.
    db.automatedCheck={revision,version:live.version,time:utc()};
    save();
    return db.automatedCheck;
  }
  step(10);
  if(db.release!==revision){
    ui.say('This remote Worker was not deployed from this local revision. Update it before release sign-off.');
    throw new Halt('PENDING');
  }
  if(db.signoff?.version===live.version&&db.signoff?.revision===revision){ui.say('Device sign-off already recorded for this release.');return;}
  ui.say('API verified at https://'+t.api+'/v1/health');
  ui.say('In the updated app open More > People and sharing > Advanced setup > Configure service access. Choose '+t.env+' and enter the pilot key. For an existing account use Connection settings. Use sample data.');
  ui.say('The API is ready for device tests. This does not install a phone update. Run the standalone installer with -Mode Export for the updated app source.');
  ui.say('Read the device checklist in STAGES.md in the printed source folder. Press Enter to pause here and use -Mode Verify later.');
  ui.say('Verify two devices, offline duplicate handling, stale alarms, revocation, encrypted restore and a cold start.');
  await ui.confirm('After the phone tests pass, record the result. Enter stops here. Resume later with Verify.','DEVICES PASS','PENDING');
  mark(7);
  step(11);
  ui.say('Check the exact API hostname rate limit, disabled request logging and tracing, no Logpush, unrelated apps and domain email.');
  await ui.confirm('Confirm these checks and approve this environment for the intended pilot.','CHECKS PASS','PENDING');
  ensure(identity(await scan())===identity(live),'CONCURRENT');
  db.signoff={revision,version:live.version,time:utc()};mark(8);
}
