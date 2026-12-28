import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {createHash,randomBytes} from 'node:crypto';
export const root=fileURLToPath(new URL('../../',import.meta.url));
export const read=f=>fs.readFileSync(resolve(root,f),'utf8');
export const release=JSON.parse(read('package.json')).jabbityRelease.version;
export const digest=s=>createHash('sha256').update(s).digest('hex');
export const utc=()=>new Date().toISOString();
export const random=()=>randomBytes(32).toString('base64url');
export const uuid=s=>typeof s==='string'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(s);
export const hexId=s=>typeof s==='string'&&/^[a-f\d]{32}$/i.test(s);
export const files=fs.readdirSync(join(root,'cloud/migrations')).filter(n=>n.endsWith('.sql')).sort();
export const sql=Object.fromEntries(files.map(n=>[n,digest(read('cloud/migrations/'+n))]));
const tracked=dir=>fs.readdirSync(join(root,dir),{recursive:true,withFileTypes:true})
  .filter(d=>d.isFile()).map(d=>join(d.parentPath,d.name)).sort().map(path=>digest(fs.readFileSync(path)));
const inputs=['sw.js','app.js','app.css','index.html','package.json','package-lock.json','cloud/check.mjs','cloud/worker.mjs','cloud/wrangler.example.toml','Jabbity-Cloudflare.ps1',
 ...fs.readdirSync(join(root,'cloud/cli')).filter(f=>/\.(mjs|json)$/.test(f)).sort().map(f=>'cloud/cli/'+f)];
export const revision=digest(JSON.stringify([sql,...['app','lib','vendor','assets','css','mobile','tests','tools'].flatMap(tracked),...inputs.map(f=>digest(read(f)))])).slice(0,16);
export const zone='themaptable.com';
export function target(env){
  ensure(['stage','production'].includes(env),'TARGET');
  const sub=env==='stage'?'jabbity-stage':'jabbity';
  return {env,api:sub+'-api.'+zone,origin:'https://'+sub+'.'+zone,
    db:'jabbity-'+env,worker:'jabbity-relay-'+env};
}
export function config(t,id){
  ensure(uuid(id),'DATABASE');
  const template=read('cloud/wrangler.example.toml');
  const src=template.replace('REPLACE_D1_UUID',id).replace('jabbity-stage-api.themaptable.com',t.api)
    .replace('https://jabbity-stage.themaptable.com',t.origin).replace('jabbity-stage"',t.db+'"')
    .replace('jabbity-relay-stage"',t.worker+'"').replace('ENVIRONMENT = "stage"','ENVIRONMENT = "'+t.env+'"');
  ensure(read('app/exchange.js').includes('https://'+t.api)&&src.includes('name = "'+t.worker+'"')&&
    src.includes('routes = [{pattern="'+t.api+'", custom_domain=true}]')&&src.includes('database_id = "'+id+'"')&&
    src.includes('database_name = "'+t.db+'"')&&src.includes('WEB_ORIGIN = "'+t.origin+'"')&&
    src.includes('enabled = false')&&src.includes('workers_dev = false')&&src.includes('preview_urls = false')&&
    !/\[(build|assets)|^route\s*=|^account_id/m.test(src),'CONFIG');
  return src;
}
export const issues={
 OWNERSHIP:'An existing resource lacks a matching local ownership record. No automatic adoption. Verify the account, database and Worker owner.',
 STORAGE:'Could not protect or read a key under the current Windows account. Use the original Windows profile and check its saved key files.',
 DNSREAD:'DNS read access was denied. Use a zone-limited DNS Read token when prompted. Do not share it.',
 LOCK:'Another installer is active or its process cannot be identified. Close it before retrying.',
 ENGINE:'A test browser could not be installed or started. See the specific browser diagnostic.',
 GATE:'Automated staging verification did not match the current release and active service. Production was stopped.',

 LOGIN:'Browser login was not completed. Check the local callback port 8976, then retry with -Auth Refresh or use -Auth Token.',
 TIMEOUT:'The task exceeded its time limit. Check the last task below. Inspect the live service before retrying a remote change.',
 STOP:'Stopped at your request. Resume with the same option. Completed remote steps remain in place.',
 TARGET:'Select stage or production.',
 INPUT:'Run from an interactive PowerShell terminal. Keep credentials out of command arguments.',
 STATE:'The private record is unreadable or another run is active. Close other sessions and verify the record before continuing.',
 TOOLS:'Check Node 24+, npm, internet access and the two package lock files. Reinstall the pinned tools.',
 BUILD:'The web build failed or changed sw.js. Review the source, rebuild and run the local checks again.',
 CLI:'CLI safety tests failed. Choose option 8 to review the first failing test locally.',
 TEST:'Application tests failed. Run npm test from the project root and check the first failure locally.',
 BROWSERS:'Playwright could not install its browsers. Check available space, network access and OS support.',
 LOCAL:'Local Worker, D1 or dry-run verification failed. Check Wrangler and workerd support on this computer.',
 AUTH:'Cloudflare denied access. Verify the account and permissions, retry with -Auth Refresh or use -Auth Token. Never use your global API key.',
 NETWORK:'A Cloudflare request failed. Check connectivity and the HTTP status, then inspect the live resources again before retrying.',
 ZONE:'Expected one active zone on the intended account. Check domain ownership, account selection and access.',
 PAGES:'Cloudflare returned an incomplete resource list. Review pagination before proceeding.',
 HOST:'An existing DNS entry, domain, route or wildcard may intercept this hostname. Check its owner before changing anything.',
 WORKER:'A Worker name, binding, trigger or configuration does not match the isolated Jabbity service. Check ownership and environment.',
 DATABASE:'The database name, UUID, table layout or migration history differs. Verify the dedicated database before changing it.',
 CONFIG:'A local configuration or migration disagrees with this release. Review the differences. No automatic replacement is allowed.',
 BOOKMARK:'D1 did not return a recovery bookmark. Verify Time Travel support before applying migrations.',
 CONCURRENT:'The live configuration changed during the run. Inspect again before deploying.',
 CREATE:'Database creation was not confirmed. Inspect before retrying to avoid a second database.',
 MIGRATE:'Migration stopped or could not be verified. Check D1 migration history and the saved recovery point.',
 DEPLOY:'Worker deployment was not confirmed. Inspect the deployment and custom domain in Cloudflare, then retry.',
 KEY:'Pilot key validation failed. Verify the saved key for this environment. The CLI never rotates a deployed key automatically.',
 SECRET:'The secret update could not be confirmed. Check whether PILOT_KEY exists and retry with the same saved key.',
 HEALTH:'The expected HTTPS service is not ready. Verify the custom domain, certificate and environment before retrying Verify.',
 SMOKE:'Synthetic checks failed. Check access, origin restrictions, D1 and the deployed Worker. No device sign-off was recorded.',
 PENDING:'Manual checks remain. Complete them with disposable data, then choose Verify.',
 STAGE:'Complete staging and its device checks for this source revision before production. Review the production decision independently.',
 ROLLBACK:'No safe previous version is confirmed or the live version changed. Check the private recovery record. Do not rewind D1 automatically.',
 UNEXPECTED:'Unexpected result. Review the failed step locally before proceeding.'
};
export class Halt extends Error{
  constructor(code,status,cfCode){
    super(issues[code]||issues.UNEXPECTED);this.code=Object.hasOwn(issues,code)?code:'UNEXPECTED';
    if(Number.isInteger(status)&&status>=100&&status<600)this.status=status;
    if(Number.isInteger(cfCode)&&cfCode>0&&cfCode<10000000)this.cfCode=cfCode;
  }
}
export function ensure(value,code){if(!value)throw new Halt(code);}
export const stages=['Startup','Local checks','Cloudflare access','Resource inspection','Plan approval','Database setup','Recovery point','Migration','Worker deployment','Service verification','Device checks','Rollout decision','Rollback','Complete'];
export function safeReport(env,mode,step,result,err,writes=[]){
  // Allow-listed labels only. Never include an exception, API response, path, operator input or credentials.
  const code=err instanceof Halt?err.code:err?'UNEXPECTED':'';
  const lines=['Jabbity Cloudflare review','Release '+release+' / '+revision,'UTC '+utc(),
    'Target '+(env==='production'?'production':'stage'),
    'Task '+(['status','local','inspect','update','verify','rollback','test'].includes(mode)?mode:'unknown'),
    'Step '+(stages[step]||stages[0]),'Result '+(['PASSED','REVIEW','PAUSED','STOPPED','RUNNING'].includes(result)?result:'REVIEW')];
  if(code)lines.push('Reason '+code,issues[code]);
  if(err instanceof Halt&&err.status)lines.push('HTTP '+err.status);
  if(err instanceof Halt&&err.cfCode)lines.push('Cloudflare code '+err.cfCode);
  const attempted=writes.filter(x=>['create D1','apply migrations','deploy Worker','set pilot key','synthetic checks','rollback Worker'].includes(x));
  lines.push('Remote operations attempted this run: '+(attempted.join(', ')||'no writes'));
  if(result==='REVIEW')lines.push('Please review this step and advise what to verify before I resume.');
  return lines.join('\n')+'\n';
}
export const privateDir=()=>join(process.env.LOCALAPPDATA||process.env.XDG_STATE_HOME||join(homedir(),'.local','state'),'Jabbity','Cloudflare',zone);
export function saveFile(path,text){
  const tmp=path+'.'+random().slice(0,10)+'.tmp';
  fs.writeFileSync(tmp,text,{mode:0o600,flag:'wx'});fs.renameSync(tmp,path);
}
export function records(dir,env){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file=join(dir,env+'.private.json');
  let data={env,checkpoints:[],progress:{}};
  if(fs.existsSync(file)){
    try{data=JSON.parse(fs.readFileSync(file,'utf8'));}catch{throw new Halt('STATE');}
    ensure(data.env===env&&Array.isArray(data.checkpoints)&&data.progress,'STATE');
  }
  return {data,file,save(){saveFile(file,JSON.stringify(data,null,2)+'\n');}};
}
