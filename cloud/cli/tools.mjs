import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {activity} from './progress.mjs';
import {root,read,config,files,random,ensure,Halt} from './core.mjs';
const cli=join(root,'cloud','cli');
const wrangler=join(cli,'node_modules','wrangler','bin','wrangler.js');
const cleanEnv=()=>Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^((CLOUDFLARE|CF|WRANGLER|JABBITY)_|NODE_OPTIONS$)/i.test(k)));
function stopChild(child){
  if(!child?.pid||child.exitCode!==null)return;
  if(process.platform==='win32'){
    try{
      const task=spawn(join(process.env.SystemRoot,'System32','taskkill.exe'),['/T','/F','/PID',String(child.pid)],{stdio:'ignore',windowsHide:true});
      task.on('error',()=>child.kill('SIGKILL'));
    }catch{child.kill('SIGKILL');}
  }else{
    try{process.kill(-child.pid,'SIGKILL');}catch{child.kill('SIGKILL');}
  }
  child.stdout?.destroy();child.stderr?.destroy();child.unref();
}
function run(command,args,cwd,code,{secret,auth,inherit=false,timeout=300000}={}){
  const env={...cleanEnv(),WRANGLER_WRITE_LOGS:'false',WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true',WRANGLER_LOG:'error',WRANGLER_LOG_SANITIZE:'true',CI:'true',NO_COLOR:'1'};
  let child;
  if(auth){env.CLOUDFLARE_ACCOUNT_ID=auth.account;env.CLOUDFLARE_API_TOKEN=auth.token;}
  if(code==='TEST')env.JABBITY_CLI_TESTS='1';
  const task=code==='LOCAL'?(args.includes('--dry-run')?'BUNDLE':'LOCALSQL'):code;
  const execute=()=>new Promise((resolve,reject)=>{
    child=spawn(command,args,{cwd,env,windowsHide:true,detached:process.platform!=='win32',stdio:[secret?'pipe':'ignore',inherit?'inherit':'pipe',inherit?'inherit':'pipe']});
    let tail='';
    const append=chunk=>{tail=(tail+chunk.toString()).slice(-16384);};
    child.stdout?.on('data',append);child.stderr?.on('data',append);
    child.on('error',()=>reject(new Halt(code)));
    child.on('close',exit=>{
      if(exit===0){resolve();return;}
      const numeric=tail.match(/\[code:\s*(\d+)\]/i)?.[1];
      const failure=new Halt(code,undefined,Number(numeric));
      if(code==='TEST'){
        const test=tail.match(/FAILED \[([0-9]{1,3}\/[0-9]{1,3})\] tests\/([a-z0-9-]+\.cjs) after/);
        if(test&&fs.readdirSync(join(root,'tests')).includes(test[2]))failure.failedSuite=test[1]+' '+test[2];
      }
      reject(failure);
    });
    if(secret){child.stdin.on('error',()=>{});child.stdin.end(secret+'\n');}
  });
  // Live commands already have a progress display in the operator flow.
  if(auth)return executeWithTimeout(execute,timeout,()=>stopChild(child));
  return activity(task,timeout,execute,{onTimeout:()=>stopChild(child)});
}
async function executeWithTimeout(work,ms,stop){
  let id;
  try{return await Promise.race([work(),new Promise((_,reject)=>{
    id=setTimeout(()=>{reject(new Halt('TIMEOUT'));stop();},ms);
  })]);}finally{clearTimeout(id);}
}
export function safetyTests(verbose=false){
  return run(process.execPath,['--test','cloud/cli/manager.test.mjs'],root,'CLI',{inherit:verbose,timeout:45000});
}
async function install(cwd){
  const args=['ci','--ignore-scripts','--no-fund','--no-audit'];
  if(process.platform==='win32'){
    // Only fixed arguments are sent through cmd. Paths and user input never enter a command string.
    return run(process.env.ComSpec||'cmd.exe',['/d','/c','npm.cmd',...args],cwd,'TOOLS');
  }
  return run('npm',args,cwd,'TOOLS');
}
export async function dependencies(ui,app){
  const need=app?[cli,root]:[cli];
  for(const cwd of need){
    const lock=JSON.parse(fs.readFileSync(join(cwd,'package-lock.json'),'utf8'));
    const list={...lock.packages[''].dependencies,...lock.packages[''].devDependencies};
    const missing=Object.keys(list).some(name=>{
      try{return JSON.parse(fs.readFileSync(join(cwd,'node_modules',name,'package.json'),'utf8')).version!==lock.packages['node_modules/'+name].version;}catch{return true;}
    });
    ui.say('  '+(cwd===cli?'Cloudflare tools':'App dependencies')+(missing?' need installation.':' are installed.'));
    if(missing){
      await ui.confirm('Install locked '+(cwd===cli?'Cloudflare':'app')+' dependencies from npm? This recreates the corresponding node_modules folder.','INSTALL');
      ui.say('Installing pinned packages. This can take a few minutes.');
      await install(cwd);
    }
  }
}
export async function appChecks(ui){
  await dependencies(ui,true);
  ui.say('Building the web and mobile assets and checking the offline cache.');
  const before=read('sw.js');
  await run(process.execPath,['tools/build.mjs'],root,'BUILD',{inherit:!ui.quiet});
  ensure(before===read('sw.js'),'BUILD');
  const {chromium,webkit}=await import('playwright');
  ui.say('Checking Chromium and WebKit browser installations...');
  if(!fs.existsSync(process.env.CHROMIUM_PATH||chromium.executablePath())||!fs.existsSync(webkit.executablePath())){
    if(ui.quiet)throw new Halt('ENGINE');
    await ui.confirm('Download missing Chromium and WebKit engines for the app tests? Allow disk space and network access.','INSTALL');
    await run(process.execPath,['node_modules/playwright/cli.js','install','chromium','webkit'],root,'BROWSERS',{timeout:600000,inherit:true});
  }
  ui.say('Running the app test suite. Browser tests can take several minutes.');
  await run(process.execPath,['tools/tests.mjs'],root,'TEST',{timeout:1800000,inherit:!ui.quiet});
}
export function workspace(t,id){
  const folder=fs.mkdtempSync(join(tmpdir(),'jabbity-cf-'));
  fs.mkdirSync(join(folder,'migrations'));
  fs.writeFileSync(join(folder,'wrangler.toml'),config(t,id));
  for(const f of ['worker.mjs',...files.map(f=>'migrations/'+f)])fs.copyFileSync(join(root,'cloud',f),join(folder,f));
  return {folder,close:()=>fs.rmSync(folder,{force:true,recursive:true,maxRetries:4,retryDelay:200}),
    wr:(args,code,auth,secret)=>run(process.execPath,[wrangler,...args,'--config','wrangler.toml'],folder,code,{auth,secret})};
}
export async function smoke(request,t,key){
  const gen=n=>randomBytes(n).toString('base64url');
  const secret=random(),other=random(),box=createHash('sha256').update('mail:'+secret).digest('base64url');
  const packet={id:gen(18),box,body:gen(100)};
  let number=0;
  async function call(path,body,expected=200,k=key,origin=t.origin){
    const index=++number;
    let r;
    for(let attempt=0;attempt<3;attempt++){
      try{r=await request(path,body,k,origin);}catch{r=null;}
      if(r&&![408,429,500,502,503,504,520,522,524].includes(r.status))break;
      if(attempt<2)await new Promise(done=>setTimeout(done,1500*(attempt+1)));
    }
    // Record only the fixed route, sequence number and statuses. No request or response data.
    try{
      ensure(r,'SMOKE');
      if(r.status!==expected)throw new Halt(r.status===401&&expected===200?'KEY':'SMOKE',r.status);
      if(expected===200)ensure(r.headers.get('access-control-allow-origin')===origin,'SMOKE');
      return await r.json();
    }catch(err){
      const failure=err instanceof Halt?err:new Halt('SMOKE',r?.status);
      const build=r?.headers?.get('x-jabbity-build')==='2026.12.31.4'?'current':'unconfirmed';
      failure.probe='Check '+index+' /v1/'+path+' expected '+expected+', received '+(r?.status||'no response')+', Worker build '+build+'.';
      throw failure;
    }
  }
  const status=await call('health',undefined,200,null);
  ensure(status.environment===t.env&&status.protocol===1,'HEALTH');
  await call('pull',{secret},401,'invalid');
  await call('pull',{secret},403,'invalid','https://wrong.invalid');
  await call('pull',{secret});
  try{
    await call('send',packet);await call('send',packet);
    ensure((await call('pull',{secret:other})).packets.length===0,'SMOKE');
    const sent=(await call('pull',{secret})).packets;
    ensure(sent.length===1&&sent[0].id===packet.id&&sent[0].body===packet.body,'SMOKE');
  }finally{await call('remove',{secret,id:packet.id});}
  ensure((await call('pull',{secret})).packets.length===0,'SMOKE');
  try {
    await call('backup',{secret:other,body:packet.body});
    ensure((await call('backup/get',{secret:other})).body===packet.body,'SMOKE');
    await call('backup/get',{secret},404);
    await call('backup',{secret:other,body:gen(105),keep:2});
    const versions=(await call('backup/list',{secret:other})).versions;
    ensure(versions.length===2&&(await call('backup/get',{secret:other,written:versions[1]})).body===packet.body,'SMOKE');
  }finally{await call('backup/delete',{secret:other});}
  await call('backup/get',{secret:other},404);
  ensure(!(await call('backup/list',{secret:other})).versions.length,'SMOKE');
  const code=random(),handle=random(),credential='JD1.'+random();
  try{
    await call('invite/create',{code,handle});
    await call('invite/redeem',{credential},200,code);
    await call('invite/redeem',{credential:'JD1.'+random()},401,code);
    await call('pull',{secret},200,credential);
    await call('invite/create',{code,handle},403,credential);
  }finally{await call('invite/revoke',{handle});}
  await call('pull',{secret},401,credential);
}
export const requestFor=(base,send=fetch)=>(path,body,key,origin)=>send(base+'/v1/'+path,{
  method:body?'POST':'GET',headers:{Origin:origin,...(body?{'Content-Type':'application/json',Authorization:'Bearer '+key}:{})},
  redirect:'error',signal:AbortSignal.timeout(20000),body:JSON.stringify(body)
});
export async function rehearse(t,ui){
  await dependencies(ui,false);
  const id='00000000-0000-4000-8000-000000000000';
  const work=workspace(t,id);
  let runtime;
  try {
    ui.say('Applying migrations to disposable local D1 and checking the Worker bundle.');
    await work.wr(['d1','migrations','apply','DB','--local','--force'],'LOCAL');
    await work.wr(['deploy','--dry-run'],'LOCAL');
    await activity('SIM',90000,async()=>{
    const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
    const pilot=random();
    // Exercise fetch in the actual local Workers runtime without any external mail.
    const attempts=[];
    const outboundService=async request=>{
      const body=await request.json();
      attempts.push(request.method==='POST'&&request.url==='https://api.resend.com/emails'&&
        request.headers.get('authorization')==='Bearer local-only'&&body.to?.[0]?.endsWith('@example.test')&&
        body.text?.includes('J2.'+t.env+'.'));
      return attempts.length===1?Response.json({id:'synthetic'}):
         new Response(null,{status:302,headers:{location:'https://invalid.invalid/blocked'}});
    };
    runtime=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,workers:[{
      name:'jabbity-test',script:read('cloud/worker.mjs'),modules:true,compatibilityDate:'2026-01-01',
      d1Databases:{DB:id},outboundService,bindings:{RESEND_API_KEY:'local-only',PILOT_KEY:pilot,ENVIRONMENT:t.env,WEB_ORIGIN:t.origin}
    }]}));
    const db=await runtime.getD1Database('DB');
    const {DatabaseSync}=await import('node:sqlite');
    const staging=new DatabaseSync(':memory:');
    try{
      for(const f of files)staging.exec(read('cloud/migrations/'+f));
      for(const row of staging.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all())await db.prepare(row.sql).run();
    }finally{staging.close();}
    const request=requestFor('http://127.0.0.1',(url,opts)=>runtime.dispatchFetch(url,opts));
    await smoke(request,t,pilot);
    const sample=name=>request('email/start',{email:name+'@example.test'},'email',t.origin);
    const accepted=await sample('one');
    ensure(accepted.status===200&&(await accepted.json()).sent===true&&attempts.length===1&&attempts[0],'LOCAL');
    const redirected=await sample('two');
    ensure(redirected.status===503&&(await redirected.json()).reason==='sender_redirect'&&attempts.length===2&&attempts[1],'LOCAL');
    ui.say('PASS  Local Worker reached a mock sender and refused a redirect. No real email sent.');
    });
    ui.say('PASS  Local D1, Worker dry run, permissions, message delivery, backup and cleanup.');
  }catch(e){throw e instanceof Halt?e:new Halt('LOCAL');}
  finally{try{if(runtime)await executeWithTimeout(()=>runtime.dispose(),10000,()=>{});}finally{work.close();}}
}

// A dedicated profile keeps this browser session separate from other apps.
// Token JSON is captured in memory and is never copied to the console or report.
const profile='jabbity-themaptable';
export function parseLogin(raw){
  let response;
  try{response=JSON.parse(raw);}catch{throw new Halt('LOGIN');}
  ensure(response.type==='oauth'&&typeof response.token==='string'&&/^[!-~]{20,4096}$/.test(response.token),'LOGIN');
  return response.token;
}
export function loginUrl(text){
  const match=text.match(/https:\/\/dash\.cloudflare\.com\/oauth2\/auth\?[^\s\x1b]+/);
  if(!match)return null;
  try{
    const u=new URL(match[0]);
    if(u.searchParams.get('response_type')==='code'&&u.searchParams.has('state')&&
      u.searchParams.get('redirect_uri')==='http://localhost:8976/oauth/callback'&&
      u.searchParams.has('code_challenge')&&!u.searchParams.has('access_token'))return u.href;
  }catch{}
  return null;
}
export async function browserCredential(ui,refresh=false){
  const tmp=fs.mkdtempSync(join(tmpdir(),'jabbity-oauth-'));
  const exec=login=>{
    let child,raw='',shown=false;
    const args=login?['auth','create',profile,'--browser','--scopes','account:read','zone:read','workers_scripts:write','workers_routes:write','d1:write']:
      ['auth','token','--profile',profile,'--json'];
    return activity(login?'LOGIN':'PROFILE',login?165000:35000,()=>new Promise((resolve,reject)=>{
      const env={...cleanEnv(),NO_COLOR:'1',WRANGLER_WRITE_LOGS:'false',WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true',WRANGLER_LOG_SANITIZE:'true'};
      delete env.CI;
      child=spawn(process.execPath,[wrangler,...args],{cwd:tmp,env,windowsHide:true,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']});
      child.on('error',()=>reject(new Halt('LOGIN')));
      child.stderr.resume();
      child.stdout.setEncoding('utf8');
      child.stdout.on('data',chunk=>{
        raw=(raw+chunk).slice(-32768);
        if(login&&!shown&&raw.includes('\n')){
          const link=loginUrl(raw.slice(0,raw.lastIndexOf('\n')));
          if(link){shown=true;ui.say('If your browser did not open, copy this one-time address into your own browser on this computer. Keep it private.');ui.say(link);}
        }
      });
      child.on('close',code=>{
        if(code!==0){resolve(null);return;}
        if(login){resolve(true);return;}
        try{resolve(parseLogin(raw));}catch(e){reject(e);}
      });
    }),{onTimeout:()=>stopChild(child)});
  };
  try{
    ui.say('Using the dedicated Wrangler profile '+profile+'. Your other profiles stay separate.');
    if(!refresh){
      const token=await exec(false);
      if(token){ui.say('Found a saved Cloudflare sign-in. Checking the zone next.');return token;}
    }
    ui.say('Sign in in the browser with the Cloudflare account that owns themaptable.com. Complete any security challenge and approve the requested access.');
    ui.say('Wrangler saves this profile on this computer. Use a trusted computer. Never paste your password or verification code here.');
    ensure(await exec(true),'LOGIN');
    const token=await exec(false);ensure(token,'LOGIN');return token;
  }finally{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});}
}
