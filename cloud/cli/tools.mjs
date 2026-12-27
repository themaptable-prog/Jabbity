import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {root,read,config,files,random,ensure,Halt} from './core.mjs';
const cli=join(root,'cloud','cli');
const wrangler=join(cli,'node_modules','wrangler','bin','wrangler.js');
const cleanEnv=()=>Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^((CLOUDFLARE|CF|WRANGLER|JABBITY)_|NODE_OPTIONS$)/i.test(k)));
function run(command,args,cwd,code,{secret,auth,inherit=false,timeout=300000}={}){
  return new Promise((resolve,reject)=>{
    const env={...cleanEnv(),WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true',WRANGLER_LOG:'error',WRANGLER_LOG_SANITIZE:'true',CI:'true',NO_COLOR:'1'};
    if(auth){env.CLOUDFLARE_ACCOUNT_ID=auth.account;env.CLOUDFLARE_API_TOKEN=auth.token;}
    const child=spawn(command,args,{cwd,env,windowsHide:true,timeout,stdio:[secret?'pipe':'ignore',inherit?'inherit':'pipe',inherit?'inherit':'pipe']});
    let tail='';
    const append=chunk=>{tail=(tail+chunk.toString()).slice(-16384);};
    child.stdout?.on('data',append);child.stderr?.on('data',append);
    child.on('error',()=>reject(new Halt(code)));
    child.on('close',exit=>{
      if(exit===0){resolve();return;}
      const numeric=tail.match(/\[code:\s*(\d+)\]/i)?.[1];
      reject(new Halt(code,undefined,Number(numeric)));
    });
    if(secret){child.stdin.on('error',()=>{});child.stdin.end(secret+'\n');}
  });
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
  await run(process.execPath,['tools/build.mjs'],root,'BUILD',{inherit:true});
  ensure(before===read('sw.js'),'BUILD');
  const {chromium,webkit}=await import('playwright');
  if(!fs.existsSync(process.env.CHROMIUM_PATH||chromium.executablePath())||!fs.existsSync(webkit.executablePath())){
    await ui.confirm('Download missing Chromium and WebKit engines for the app tests? Allow disk space and network access.','INSTALL');
    await run(process.execPath,['node_modules/playwright/cli.js','install','chromium','webkit'],root,'BROWSERS',{timeout:900000,inherit:true});
  }
  ui.say('Running the app test suite. Browser tests can take several minutes.');
  await run(process.execPath,['tools/tests.mjs'],root,'TEST',{timeout:2700000,inherit:true});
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
  async function call(path,body,expected=200,k=key,origin=t.origin){
    const r=await request(path,body,k,origin);
    if(r.status!==expected)throw new Halt(r.status===401&&expected===200?'KEY':'SMOKE',r.status);
    if(expected===200)ensure(r.headers.get('access-control-allow-origin')===origin,'SMOKE');
    return r.json();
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
  }finally{await call('backup/delete',{secret:other});}
  await call('backup/get',{secret:other},404);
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
    const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
    const pilot=random();
    runtime=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,workers:[{
      name:'jabbity-test',script:read('cloud/worker.mjs'),modules:true,compatibilityDate:'2026-01-01',
      d1Databases:{DB:id},bindings:{PILOT_KEY:pilot,ENVIRONMENT:t.env,WEB_ORIGIN:t.origin}
    }]}));
    const db=await runtime.getD1Database('DB');
    const {DatabaseSync}=await import('node:sqlite');
    const staging=new DatabaseSync(':memory:');
    try{
      for(const f of files)staging.exec(read('cloud/migrations/'+f));
      for(const row of staging.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all())await db.prepare(row.sql).run();
    }finally{staging.close();}
    await smoke(requestFor('http://127.0.0.1',(url,opts)=>runtime.dispatchFetch(url,opts)),t,pilot);
    ui.say('PASS  Local D1, Worker dry run, permissions, message delivery, backup and cleanup.');
  }catch(e){throw e instanceof Halt?e:new Halt('LOCAL');}
  finally{try{await runtime?.dispose().catch(()=>{});}finally{work.close();}}
}
