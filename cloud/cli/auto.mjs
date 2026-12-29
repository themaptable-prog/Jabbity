import fs from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {privateDir,target,Halt,ensure,records,saveFile,digest,safeReport} from './core.mjs';
import {activity,names,observe} from './progress.mjs';
import {Cloud} from './provider.mjs';
import {operate,owned,verifyState} from './operations.mjs';
import {dependencies,rehearse,browserCredential,safetyTests} from './tools.mjs';

const environments=process.argv.includes('stage-only')?['stage']:['stage','production'];
const channel=process.env.JB_AUTO_CHANNEL;
delete process.env.JB_AUTO_CHANNEL;
const dir=privateDir(),lock=join(dir,'operation.lock');
const testing=process.argv[2]==='test',local=process.argv[2]==='local';
const emit=(kind,value)=>process.stdout.write(channel+JSON.stringify({kind,value})+'\n');
const writes={stage:[],production:[]};
let env='stage',step=0,phase='Starting',current='Setup',lines,answers,hasLock=false;
const reportFile=join(dir,'installer-review.txt');
const summary=()=>['stage','production'].map(e=>e+' operations: '+(writes[e].join(', ')||'none')).join('\n');
function status(label){
 current=label;
 emit('status',phase+' / '+label);
}
function progress(n){step=n;}
const limits={connect:['CONNECT',60000],inventory:['INSPECT',180000],create:['CREATE',40000],
 bookmark:['BOOKMARK',40000],migrate:['MIGRATE',310000],deploy:['DEPLOY',310000],key:['SECRET',310000],
 ready:['HEALTH',210000],checkKey:['KEY',30000],verify:['SMOKE',300000]};
function supervised(cf){
 for(const [method,[name,limit]] of Object.entries(limits)){
   const original=cf[method].bind(cf);
   cf[method]=(...args)=>activity(name,limit,()=>original(...args));
 }
 return cf;
}
function acquire(){
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 if(fs.existsSync(lock)){
  const pid=fs.readFileSync(lock,'utf8');
  ensure(/^[1-9]\d{0,9}$/.test(pid),'LOCK');
  let stale=false;
  try{process.kill(Number(pid),0);}catch(e){stale=e.code==='ESRCH';}
  ensure(stale&&fs.readFileSync(lock,'utf8')===pid,'LOCK');
  fs.unlinkSync(lock);
 }
 try{fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});hasLock=true;}
 catch{throw new Halt('LOCK');}
}
function unlock(){
 if(!hasLock)return;
 try{if(fs.readFileSync(lock,'utf8')===String(process.pid))fs.unlinkSync(lock);}catch{}
 hasLock=false;
}
async function secret(request){
 if(!lines){lines=createInterface({input:process.stdin,terminal:false,crlfDelay:Infinity});answers=lines[Symbol.asyncIterator]();}
 emit('secret',request);
 const value=await answers.next();
 ensure(!value.done&&value.value.trim(),'STORAGE');
 return value.value.trim();
}
const ui={
 quiet:true,
 say:msg=>{if(msg.startsWith('https://dash.cloudflare.com/oauth2/auth?'))emit('browser',msg);},
 confirm:async(text,code)=>{ensure(code==='INSTALL'&&step===1,'UNEXPECTED');}
};
async function session(){
 step=2;phase='Cloudflare';
 const token=await browserCredential(ui,process.argv.includes('refresh'));
 const cloud={};
 for(const e of ['stage','production'])cloud[e]=supervised(new Cloud(target(e),token));
 const info=await cloud.stage.connect();
 const path='/zones/'+info.zone+'/dns_records?per_page=5';
 const probe=client=>activity('DNS',45000,()=>client.api(path));
 try{await probe(cloud.stage);}
 catch(err){
  if(err.code!=='AUTH')throw err;
  let reader;
  for(const req of ['dns','renew']){
   const key=await secret(req);
   ensure(/^[a-zA-Z0-9._~-]{30,512}$/.test(key),'DNSREAD');
   reader=new Cloud(target('stage'),key);
   try{await probe(reader);break;}catch(e){
    if(e.code!=='AUTH')throw e;
    if(req==='renew')throw new Halt('DNSREAD');
   }
  }
  cloud.stage.dnsReader=cloud.production.dnsReader=reader;
 }
 return {cloud,info};
}
async function main(){
 ensure(channel&&/^[a-z0-9_]{20,90}$/i.test(channel),'INPUT');
 console.log=()=>{};
 observe((name,sec)=>status(names[name]+' ('+sec+'s)'));
 if(testing){phase='Self-test';step=1;await safetyTests();return;}
 acquire();
 process.once('exit',unlock);
 const state={stage:records(dir,'stage'),production:records(dir,'production')};
 step=1;phase='Local checks';
 await safetyTests();
 // The install target is the relay. The signed app workflow owns the UI suite.
 // Never install the app dependency tree or contact a Playwright download server here.
 await dependencies(ui,false);
 for(const e of environments){
  env=e;phase='Local '+e;await rehearse(target(e),ui);
 }
 if(local)return;
 env='stage';
 const {cloud,info}=await session();
 const keys={};
 // Read and validate both resource sets and their local ownership before the first write.
 for(const e of environments){
  env=e;phase='Inspect '+e;step=3;
  const cf=cloud[e],db=state[e].data,other=state[e==='stage'?'production':'stage'].data;
  const actual=await cf.connect();
  ensure(actual.account===info.account&&actual.zone===info.zone&&(!db.account||db.account===info.account)&&(!db.zone||db.zone===info.zone),'ZONE');
  const s=await cf.inventory();
  verifyState(target(e),s,db,other);owned(db,s);
  status('Checking protected key storage');
  keys[e]=await secret(e+(s.hasKey||db.keyHash?'-existing':'-new'));
  ensure(/^[A-Za-z0-9_-]{43}$/.test(keys[e])&&keys[e]!==cf.token&&keys[e]!==cf.dnsReader?.token,'KEY');
  ensure(!db.keyHash||db.keyHash===digest('Jabbity pilot '+keys[e]),'KEY');
  if(s.hasKey){await cf.ready();await cf.checkKey(keys[e]);}
 }
 ensure(keys.stage!==keys.production,'KEY');
 let staging;
 for(const e of environments){
  env=e;phase='Install '+e;step=3;
  if(e==='production'){
   const currentStage=await cloud.stage.inventory();
   ensure(currentStage.version===staging?.version&&currentStage.hasKey&&currentStage.routed&&currentStage.configured&&
    currentStage.db===state.stage.data.id,'GATE');
  }
  const proof=await operate({mode:'update',t:target(e),ui:{...ui,pilot:async()=>keys[e]},
   cf:cloud[e],record:state[e],other:state[e==='stage'?'production':'stage'].data,
   step:progress,writes:writes[e],automation:{staging}});
  if(e==='stage')staging=proof;
 }
 step=13;
}
main().then(()=>{
 if(!testing&&!local)try{fs.rmSync(reportFile,{force:true});}catch{}
 emit('done',testing?'Installer checks passed.':local?'Local checks passed. No deployment requested.':environments.length===1?'Staging verified. Production unchanged.':'Staging and production are deployed and verified.');
}).catch(err=>{
 const failure=err instanceof Halt?err:new Halt('UNEXPECTED');
 const msg=['Installer 2026.12.29.1',safeReport(env,testing?'test':local?'local':'update',step,'REVIEW',failure,[])
 .replace('retry with -Auth Refresh or use -Auth Token','run the installer with -RefreshLogin')
 .replace('then retry with -Auth Refresh or use -Auth Token','then run the installer with -RefreshLogin')
 .replace('Choose option 8','Use -Test')
 .replace('and the two package lock files','and cloud/cli/package-lock.json')
 .split('\n').filter(line=>!line.startsWith('Remote operations attempted')).join('\n').trim(),
 
 'Phase '+phase+' / '+current,summary()].filter(Boolean).join('\n');
 if(hasLock)try{saveFile(reportFile,msg+'\n');}catch{}
 emit('review',msg);process.exitCode=1;
}).finally(()=>{
 unlock();lines?.close();process.stdin.destroy();
 setTimeout(()=>process.exit(process.exitCode||0),3000).unref();
});
