// A local checklist per environment and source revision. Never stores credentials.
import { readFileSync,writeFileSync,existsSync,readdirSync } from 'node:fs';
import { createHash,randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const [op='status',env='stage',arg]=process.argv.slice(2);
assert(['stage','production','local'].includes(env),'Choose local, stage or production');
const prod=env==='production';
const read=f=>readFileSync(f,'utf8');
const database=prod?'jabbity-production':'jabbity-stage';
const api=prod?'jabbity-api.themaptable.com':'jabbity-stage-api.themaptable.com';
const origin=prod?'https://jabbity.themaptable.com':'https://jabbity-stage.themaptable.com';
const url=env==='local'?'http://127.0.0.1:8989':'https://'+api;
const release=JSON.parse(read('../package.json')).jabbityRelease.version;
const hash=createHash('sha256');
for(const f of ['worker.mjs','wrangler.example.toml','check.mjs','../sw.js',...readdirSync('migrations').sort().map(s=>'migrations/'+s)])hash.update(read(f));
const revision=hash.digest('hex').slice(0,12);
const file='checklist-'+env+'-'+release+'-'+revision+'.local.json';
const list=[
 'Checked account, zone, dedicated hostname, independent D1 and existing mail routes',
 'Reviewed source and migrations, ran app tests, local relay checks and deploy dry run',
 'Recorded previous deployment ID and D1 bookmark, or confirmed first deployment',
 'Verified remote D1 migrations and bindings for this environment',
 'Deployed the dedicated Worker and verified pilot secret, logging and rate limits',
 'Passed automated health, origin, authentication, delivery and backup smoke checks',
 'Tested two devices, offline duplicate, revocation and restore using synthetic data',
 'Confirmed unrelated Workers and domain mail still work and recorded the release decision'
];
const progress=existsSync(file)?JSON.parse(read(file)):{};
function save(n){progress[n]=new Date().toISOString();writeFileSync(file,JSON.stringify(progress,null,2)+'\n');}
function configure(uuid){
  return read('wrangler.example.toml').replace('REPLACE_D1_UUID',uuid).replace('jabbity-stage-api.themaptable.com',api)
    .replace('https://jabbity-stage.themaptable.com',origin).replace('jabbity-stage"',database+'"')
    .replace('jabbity-relay-stage"',prod?'jabbity-relay-production"':'jabbity-relay-stage"')
    .replace('ENVIRONMENT = "stage"','ENVIRONMENT = "'+(prod?'production':'stage')+'"');
}
const conf='wrangler.'+env+'.toml';
if(op==='config'){
  const uuid=env==='local'?'00000000-0000-4000-8000-000000000000':arg;
  assert(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(uuid),'Use the exact D1 UUID from the intended account');
  const other='wrangler.'+(prod?'stage':'production')+'.toml';
  if(env!=='local'&&existsSync(other))assert(!read(other).includes(uuid),'Never reuse the other database.');
  if(existsSync(conf))assert.equal(read(conf),configure(uuid),'Configuration differs. Review the existing file before replacing it.');
  else writeFileSync(conf,configure(uuid),{flag:'wx'});
  console.log('Prepared '+conf+' locally. No resources changed.');
}else if(op==='done'){
  const n=Number(arg);assert(Number.isInteger(n)&&n>=1&&n<=list.length&&n!==6,'Step 6 requires smoke');
  assert(n===1||progress[n-1],'Complete the preceding step first.');
  save(n);
}else if(op==='smoke'){
  const key=process.env.JABBITY_PILOT_KEY;
  assert(key?.length>=32,'Supply JABBITY_PILOT_KEY temporarily in the environment.');
  const gen=n=>randomBytes(n).toString('base64url');
  const secret=gen(32),s=gen(32),box=createHash('sha256').update('mail:'+secret).digest('base64url');
  const packet={id:gen(18),box,body:gen(100)};
  async function call(path,body,status=200,token=key,web=origin){
    const r=await fetch(url+'/v1/'+path,{method:body?'POST':'GET',headers:{Origin:web,...(body?{Authorization:'Bearer '+token,'Content-Type':'application/json'}:{})},
      body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
    assert.equal(r.status,status,path+' returned '+r.status);
    if(status===200)assert.equal(r.headers.get('access-control-allow-origin'),origin);
    return r.json();
  }
  const health=await call('health');
  assert.equal(health.protocol,1);
  assert.equal(health.environment,prod?'production':'stage');
  if(health.verification!==undefined)assert(['disabled','configured'].includes(health.verification));
  await call('pull',{secret},401,'invalid');
  await call('pull',{secret},403,key,'https://wrong.invalid');
  await call('send',packet);await call('send',packet);
  assert.equal((await call('pull',{secret:s})).packets.length,0);
  assert.deepEqual((await call('pull',{secret})).packets,[{id:packet.id,body:packet.body}]);
  await call('remove',{secret,id:packet.id});assert.equal((await call('pull',{secret})).packets.length,0);
  try {
    await call('backup',{secret:s,body:packet.body});
    assert.equal((await call('backup/get',{secret:s})).body,packet.body);
    await call('backup/get',{secret},404);
  }finally{await call('backup/delete',{secret:s});}
  await call('backup/get',{secret:s},404);
  console.log('PASS · synthetic checks on '+url);
  if(progress[5])save(6);else console.log('Test only. Repeat after step 5 to record sign-off.');
}else if(op!=='status')throw Error('Use status, config, done or smoke.');
console.log('Jabbity '+release+' / '+env+' / '+revision);
list.forEach((label,i)=>console.log((progress[i+1]?'DONE':'OPEN')+' '+(i+1)+'  '+label));
