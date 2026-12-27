import {stdin,stdout} from 'node:process';
import {Writable} from 'node:stream';
import {createInterface} from 'node:readline';
import fs from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {Cloud} from './provider.mjs';
import {appChecks,rehearse,dependencies} from './tools.mjs';
import {operate} from './operations.mjs';
import {root,zone,target,utc,release,revision,privateDir,records,safeReport,saveFile,random,ensure,Halt,stages} from './core.mjs';

const say=text=>console.log(text);
const dir=privateDir();
let [mode='menu',env='stage']=process.argv.slice(2);
let stepNo=0;
const writes=[];
function step(n){stepNo=n;say('\n-- '+stages[n]+' --');}
function ask(prompt,hidden=false){
  ensure(stdin.isTTY&&stdout.isTTY,'INPUT');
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
const ui={say,confirm,pilot};
async function credential(){
  step(2);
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
  const text=safeReport(env,mode,stepNo,result,error,writes);
  if(error&&result==='REVIEW')say('\nSTOP - review before retrying. Paste only this block into the Jabbity chat.');
  say('\n----- COPY FOR CHAT -----\n'+text+'----- END REPORT -----');
  try{
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    saveFile(reportPath(),text);say('Safe copy saved locally at '+reportPath());
  }catch{say('No file was written. Copy the report above.');}
  if(result==='PAUSED')say('Resume with option 3, Verify, when the manual checks are complete.');
  if(mode==='update'&&result==='PASSED')say('Pilot checks completed for '+env+'. The other environment was left unchanged.');
  if(error&&result==='REVIEW')say('Do not send logs, private state, keys or dashboard screenshots. This tool sends nothing to chat.');
  if(error)process.exitCode=result==='PAUSED'?3:result==='STOPPED'?2:1;
}
async function main(){
  say('\nJabbity Cloudflare   v'+release+'   /   '+revision+'\n');
  if(mode==='menu'&&!await menu())return;
  const t=target(env);
  if(mode==='report'){
    say(fs.existsSync(reportPath())?fs.readFileSync(reportPath(),'utf8'):'No report has been saved for this target yet.');
    return;
  }
  if(mode==='test'){
    step(1);
    const result=spawnSync(process.execPath,['--test','cloud/cli/manager.test.mjs'],{cwd:root,stdio:'inherit'});
    ensure(result.status===0,'CLI');return;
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
  try{fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});}
  catch{say('Only one run at a time. If a previous run crashed, verify it has ended before removing '+lock);throw new Halt('STATE');}
  const unlock=()=>{try{fs.unlinkSync(lock);}catch{}};
  process.once('exit',unlock);
  try{
    if(mode==='update'||mode==='local'){
      step(1);
      const result=spawnSync(process.execPath,['--test','cloud/cli/manager.test.mjs'],{cwd:root,stdio:'pipe'});
      ensure(result.status===0,'CLI');
      say('PASS  CLI safety tests.');
      say('No Cloudflare credentials are needed for the local checks.');
      if(mode==='local'||db.preflight!==revision)await appChecks(ui);
      else say('App tests previously passed for this source. Choose Local to repeat all tests.');
      await rehearse(t,ui);
      db.preflight=revision;
      if(db.revision!==revision){db.progress={};db.revision=revision;}
      db.progress[2]=utc();record.save();
      if(mode==='local'){step(13);finish();return;}
    }
    if(mode==='rollback')await dependencies(ui,false);
    const token=await credential();
    const cf=new Cloud(t,token);
    await operate({mode,t,ui,cf,record,other,step,writes});
    step(13);finish();
  }finally{process.off('exit',unlock);unlock();}
}
main().catch(error=>finish(error instanceof Halt?error:new Halt('UNEXPECTED')));
