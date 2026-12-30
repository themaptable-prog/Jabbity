import {stdin,stdout} from 'node:process';
import {Writable} from 'node:stream';
import {createInterface} from 'node:readline';
import fs from 'node:fs';
import {join} from 'node:path';
import {activity,observe,lastTask,names} from "./progress.mjs";
import {Cloud} from './provider.mjs';
import {browserCredential,safetyTests,appChecks,rehearse,dependencies} from './tools.mjs';
import {operate} from './operations.mjs';
import {root,zone,target,utc,release,revision,privateDir,records,safeReport,saveFile,random,ensure,Halt,stages} from './core.mjs';

const say=text=>console.log(text);
const channel=process.env.JB_INPUT_CHANNEL;
delete process.env.JB_INPUT_CHANNEL;
let responses,lines,tracking=false;
function progressPath(){return join(dir,env+'-running.txt');}
function progress(kind='',elapsed=0,max=0){
  if(!tracking)return;
  const status=kind&&Object.hasOwn(names,kind)?names[kind]:'Starting step';
  const suffix=max?' ('+elapsed+'s of '+max+'s)':'';
  try{saveFile(progressPath(),safeReport(env,mode,stepNo,'RUNNING',null,writes)+'Current task '+status+suffix+'\n');}catch{}
}
observe(progress);
async function pipeAnswer(text,hidden){
  if(!responses){
    responses=createInterface({input:stdin,terminal:false,crlfDelay:Infinity});
    lines=responses[Symbol.asyncIterator]();
  }
  // A separate awaited line per prompt prevents a second prompt consuming a stale menu key.
  stdout.write(channel+JSON.stringify({text,hidden})+'\n');
  const answer=await lines.next();
  ensure(!answer.done,'STOP');
  return answer.value.trim();
}
const dir=privateDir();
let [mode='menu',env='stage',auth='browser']=process.argv.slice(2);
let stepNo=0;
const writes=[];
function step(n){stepNo=n;progress();say('\n-- '+stages[n]+' --');}
function ask(prompt,hidden=false){
  progress('WAIT');
  if(channel)return pipeAnswer(prompt,hidden);
  ensure(stdin.isTTY&&stdout.isTTY,'INPUT');
  say('INPUT REQUIRED');
  return new Promise((resolve,reject)=>{
    const muted=new Writable({write(chunk,encoding,done){done();}});
    stdout.write(prompt+' > ');
    const term=createInterface({input:stdin,output:hidden?muted:stdout,terminal:true,historySize:0});
    let complete=false;
    term.on('SIGINT',()=>term.close());
    term.on('close',()=>{if(!complete)reject(new Halt('STOP'));});
    term.question('',answer=>{
      complete=true;term.close();if(hidden)say('');
      resolve(answer.trim());
    });
  });
}
async function confirm(text,phrase,code='STOP'){
  say(text);
  const answer=await ask('Type '+phrase+' to continue, or Enter to stop');
  ensure(answer===phrase,code);
}
async function pilot(t,fresh){
  say('Pilot key for '+t.env+' only. This is the shared access key used in the app. It is separate from your Cloudflare token and private account key.');
  if(fresh){
    say('Save this in a password manager as Jabbity / '+t.env+' / pilot key. You will need it for each device and future checks.');
    say('Use 43 random letters, digits, hyphens or underscores. Generate 32 random bytes in base64url format.');
    say('Option 1 uses a key you saved yourself. Option 2 shows a generated key once in this terminal. Avoid screen sharing and transcripts.');
    const choice=await ask('Type 1 or 2, or Enter to stop');
    ensure(['1','2'].includes(choice),'STOP');
    let key;
    if(choice==='2'){key=random();say('PRIVATE - save now: '+key);}
    else key=await ask('Paste the saved pilot key (hidden)',true);
    ensure(/^[A-Za-z0-9_-]{43}$/.test(key),'KEY');
    ensure(await ask('Paste it again from the password manager to confirm (hidden)',true)===key,'KEY');
    return key;
  }
  say('Retrieve the existing key from your password manager. A deployed secret cannot be read back. No key will be changed.');
  const value=await ask('Paste the current pilot key, 32 to 160 visible characters (hidden)',true);
  ensure(value,'STOP');ensure(/^[!-~]{32,160}$/.test(value),'KEY');return value;
}
const ui={say,confirm,pilot,mail:async t=>{
  say('Optional Jabbity email verification for '+t.env+'. Only enable after verifying the sender jabbity@themaptable.com with Resend. No mail is sent during setup.');
  say('Use a dedicated sending-only key. Keep the original in your password manager. Leave blank to defer email.');
  const value=await ask('Resend sending key starting with re_ (hidden), or Enter to skip',true);
  if(value)ensure(/^re_[A-Za-z0-9_-]{12,152}$/.test(value),'KEY');
  return value;
}};
async function tokenPrompt(){
  say('Sign in to the Cloudflare account that owns '+zone+'. Open the token page in your browser.');
  say('https://dash.cloudflare.com/profile/api-tokens');
  say('Use a scoped API token. To create one, choose Create Token > Create Custom Token.');
  say('Select only the intended account and zone. Give the token these permissions:');
  say('  Account: Workers Scripts - Edit, D1 - Edit, Account Settings - Read');
  say('  Zone: Zone - Read, DNS - Read, Workers Routes - Edit');
  say('For inspection only, read access may suffice. D1 schema queries can require Edit.');
  say('Use a short lifetime. If you need to reuse this token, save it privately now. This launcher does not save it.');
  say('Do not paste an email, password, global API key, recovery key or pilot key.');
  for(;;){
    const token=await ask('Paste the API token only, without Bearer (hidden). Enter cancels',true);
    ensure(token,'STOP');
    if(/^[a-zA-Z0-9._~-]{30,512}$/.test(token))return token;
    say('Expected a single API token of at least 30 characters without spaces. Check the copied value.');
  }
}
async function online(t,db){
  step(2);
  ensure(['browser','token','refresh'].includes(auth),'INPUT');
  if(auth==='token')return new Cloud(t,await tokenPrompt());
  await dependencies(ui,false);
  let cf;
  try{
    const token=await browserCredential(ui,auth==='refresh');
    cf=new Cloud(t,token);
    const info=await activity('CONNECT',60000,()=>cf.connect());
    ensure((!db.account||db.account===info.account)&&(!db.zone||db.zone===info.zone),'ZONE');
  }catch(err){
    if(!['AUTH','LOGIN','ZONE','TIMEOUT'].includes(err.code))throw err;
    say('Cloudflare sign-in could not verify the account for '+zone+'. No deployment was attempted. Restart with -Auth Refresh to switch accounts.');
    await confirm('Alternatively, use a scoped API token for this run.','TOKEN');
    return new Cloud(t,await tokenPrompt());
  }
  const records='/zones/'+cf.zone+'/dns_records';
  try{await activity('DNS',45000,()=>cf.api(records+'?per_page=5'));}
  catch(e){
    if(e.code!=='AUTH')throw e;
    say('Signed in, but Cloudflare did not grant DNS read access. This is required to check conflicts with your other services.');
    say('https://dash.cloudflare.com/profile/api-tokens');
    say('Create a short-lived custom token with Zone > DNS > Read, limited to themaptable.com. Jabbity uses this token only to read DNS for this run.');
    const key=await ask('Paste the DNS read token only (hidden). Enter stops before deployment',true);
    ensure(key,'STOP');ensure(/^[a-zA-Z0-9._~-]{30,512}$/.test(key),'AUTH');
    cf.dnsReader=new Cloud(t,key);
    await activity('DNS',45000,()=>cf.dnsReader.api(records+'?per_page=5'));
  }
  say('Cloudflare account and DNS access verified.');
  return cf;
}
async function menu(){
  say('1  Inspect account, hostname and existing resources (read only)');
  say('2  First setup or update, including tests and recovery point');
  say('3  Verify a deployment and finish device checks');
  say('4  Run local tests and Worker rehearsal only');
  say('5  Show recorded progress');
  say('6  Show the last safe report for chat');
  say('7  Roll back a Worker to its saved previous version');
  say('8  Run the CLI safety tests with simulated Cloudflare responses');
  const choice=await ask('Choose 1-8, or Enter to exit');
  if(!choice)return false;
  mode=['','inspect','update','verify','local','status','report','rollback','test'][Number(choice)];
  ensure(mode,'INPUT');
  if(mode!=='test'){
    const picked=await ask('Target: 1 staging (default), 2 production');
    ensure(['','1','2'].includes(picked),'TARGET');env=picked==='2'?'production':'stage';
  }
  return true;
}
function reportPath(){return join(dir,target(env).env+'-for-chat.txt');}
function finish(error){
  const result=!error?'PASSED':error.code==='STOP'?'STOPPED':error.code==='PENDING'?'PAUSED':'REVIEW';
  const task=lastTask();
  let text=safeReport(env,mode,stepNo,result,error,writes);
  if(error&&task)text+='Last task '+names[task.kind]+' ('+task.elapsed+'s of '+task.max+'s)\n';
  if(error&&result==='REVIEW')say('\nSTOP - review before retrying. Paste only this block into the Jabbity chat.');
  say('\n----- COPY FOR CHAT -----\n'+text+'----- END REPORT -----');
  try{
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    saveFile(reportPath(),text);say('Safe copy saved locally at '+reportPath());
  }catch{say('No file was written. Copy the report above.');}
  if(result==='PAUSED')say('Resume with -Mode Verify, when the manual checks are complete.');
  if(mode==='update'&&result==='PASSED')say('Pilot checks completed for '+env+'. The other environment was left unchanged.');
  if(error&&result==='REVIEW')say('Do not send logs, private state, keys or dashboard screenshots. This tool sends nothing to chat.');
  if(error)process.exitCode=result==='PAUSED'?3:result==='STOPPED'?2:1;
}
async function main(){
  say('\nJabbity Cloudflare   v'+release+'   /   '+revision+'\n');
  if(mode==='menu'&&!await menu())return;
  const t=target(env);
  if(['report','status'].includes(mode)&&fs.existsSync(progressPath())){
    say('Latest activity snapshot. Check the UTC time in case an earlier run stopped.');
    say(fs.readFileSync(progressPath(),'utf8'));
    if(mode==='report')return;
  }
  if(mode==='report'){
    say(fs.existsSync(reportPath())?fs.readFileSync(reportPath(),'utf8'):'No report has been saved for this target yet.');
    return;
  }
  if(mode==='test'){
    step(1);
    await safetyTests(true);say('PASS  CLI safety tests finished. No account was accessed.');return;
  }
  const record=records(dir,env),db=record.data;
  const other=records(dir,env==='stage'?'production':'stage').data;
  say('Target '+t.env+'   '+t.api+'   /   '+t.db);
  if(mode==='status'){
    say('Last recorded deployment for this revision: '+(db.release===revision?'yes':'no'));
    const labels=['Resource and account checks','Local tests and dry run','Private recovery point','D1 migrations','Worker deployment','Synthetic verification','Device checks','Rollout decision'];
    labels.forEach((v,i)=>say((db.revision===revision&&db.progress[i+1]?'DONE  ':'OPEN  ')+(i+1)+'  '+v));
    say('Recovery points: '+db.checkpoints.length+'   Private state: '+record.file);
    say('This is local history. Choose Inspect for live resources.');return;
  }
  ensure(['local','inspect','update','verify','rollback'].includes(mode),'INPUT');
  const lock=join(dir,'operation.lock');
  if(fs.existsSync(lock)){
    const old=fs.readFileSync(lock,'utf8');
    let inactive=false;
    if(/^[1-9]\d*$/.test(old)){
      try{process.kill(Number(old),0);}catch(e){inactive=e.code==='ESRCH';}
    }
    if(!inactive){
      say('Another manager may be running. Use option 5 to see its progress. No process was stopped.');
      throw new Halt('STATE');
    }
    await confirm('The previous manager stopped without closing. Clear its old run marker? This leaves records and cloud resources intact.','RETRY');
    ensure(fs.readFileSync(lock,'utf8')===old,'STATE');
    fs.unlinkSync(lock);
  }
  try{fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});}
  catch{throw new Halt('STATE');}
  tracking=true;progress();
  say('Progress is saved while you work. In a second PowerShell window run this installer with -Mode Status -Target '+env);
  const unlock=()=>{
    tracking=false;
    try{if(fs.readFileSync(lock,'utf8')===String(process.pid)){
      fs.rmSync(progressPath(),{force:true});fs.unlinkSync(lock);
    }}catch{}
  };
  process.once('exit',unlock);
  try{
    if(mode==='update'||mode==='local'){
      step(1);
      await safetyTests();
      say('PASS  CLI safety tests.');
      say('No Cloudflare credentials are needed for the local checks.');
      if(mode==='update'&&env==='stage')say('Staging runs the relay checks. Use Local for the complete app suite. Production requires the full suite.');
      else if(mode==='local'||db.preflight!==revision)await appChecks(ui);
      else say('App tests previously passed for this source. Choose Local to repeat all tests.');
      await rehearse(t,ui);
      if(mode==='local'||env==='production')db.preflight=revision;
      if(db.revision!==revision){db.progress={};db.revision=revision;}
      db.progress[2]=utc();record.save();
      if(mode==='local'){step(13);finish();return;}
    }
    if(mode==='rollback')await dependencies(ui,false);
    const cf=await online(t,db);
    const tasks={connect:['CONNECT',60000],inventory:['INSPECT',180000],create:['CREATE',40000],
      bookmark:['BOOKMARK',40000],migrate:['MIGRATE',310000],deploy:['DEPLOY',310000],key:['SECRET',310000],
      rollback:['ROLLBACK',310000],ready:['HEALTH',210000],checkKey:['KEY',30000],verify:['SMOKE',300000]};
    for(const [method,[label,limit]] of Object.entries(tasks)){
      const call=cf[method].bind(cf);
      cf[method]=(...args)=>activity(label,limit,()=>call(...args));
    }
    await operate({mode,t,ui,cf,record,other,step,writes});
    step(13);finish();
  }finally{process.off('exit',unlock);unlock();}
}
main().catch(error=>finish(error instanceof Halt?error:new Halt('UNEXPECTED'))).finally(()=>{
  responses?.close();
  if(channel)stdin.destroy();
  // A misbehaving simulator must not hold the console open after the result is written.
  setTimeout(()=>process.exit(process.exitCode||0),3000).unref();
});
