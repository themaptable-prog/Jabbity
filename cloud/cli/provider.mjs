import {zone,files,uuid,hexId,digest,Halt,ensure} from './core.mjs';
import {workspace,smoke,requestFor} from './tools.mjs';
const base='https://api.cloudflare.com/client/v4';
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const sortedHash=values=>digest(JSON.stringify(values.map(v=>JSON.stringify(v)).sort()));
function intersects(pattern,host){
  const name=pattern.toLowerCase().replace(/^https?:\/\//,'').split('/')[0];
  const re=name.split('*').map(s=>s.replaceAll('.','\\.')).join('.*');
  return new RegExp('^'+re+'$').test(host);
}
export function inspectResources(t,{dns,routes,domains,scripts,databases}){
  const worker=scripts.some(s=>s.id===t.worker);
  const owned=domains.filter(d=>d.hostname===t.api);
  ensure(owned.length<2&&owned.every(d=>worker&&d.service===t.worker&&(!d.environment||d.environment==='production')),'HOST');
  ensure(!domains.some(d=>d.service===t.worker&&d.hostname!==t.api),'WORKER');
  ensure(!routes.some(r=>r.script===t.worker||intersects(r.pattern,t.api)),'HOST');
  const found=dns.filter(d=>d.name===t.api);
  ensure(!found.length||(owned.length&&found.every(d=>d.proxied&&['AAAA','A','CNAME'].includes(d.type))),'HOST');
  ensure(!dns.some(d=>d.name==='*.'+zone&&['A','AAAA','CNAME'].includes(d.type))||owned.length,'HOST');
  const dbs=databases.filter(d=>d.name===t.db);
  ensure(dbs.length<=1&&(!dbs.length||uuid(dbs[0].uuid)),'DATABASE');
  const db=dbs[0]?.uuid||null;
  ensure(!worker||db,'DATABASE');
  const baseline=sortedHash([
    ...dns.filter(d=>d.name!==t.api).map(d=>[d.type,d.name,d.content,d.priority,d.proxied]),
    ...domains.filter(d=>d.hostname!==t.api).map(d=>[d.hostname,d.service]),
    ...routes.map(r=>[r.pattern,r.script]),...scripts.filter(s=>s.id!==t.worker).map(s=>[s.id,s.modified_on])
  ]);
  return {worker,db,routed:!!owned.length,baseline};
}
export class Cloud {
  constructor(t,token,send=fetch){this.t=t;this.token=token;this.send=send;}
  async api(path,body,code='NETWORK'){
    let response,json;
    try{
      response=await this.send(base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json'},
        body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000),redirect:'error'});
      json=await response.json();
    }catch{throw new Halt(code,response?.status);}
    if(!response.ok||json.success!==true){
      const problem=json.errors?.[0]?.code;
      const auth=[401,403].includes(response.status)||[6003,6111,9103,9109,10000].includes(problem);
      throw new Halt(auth?'AUTH':code,response.status,problem);
    }
    return json;
  }
  async all(path){
    const result=[];
    for(let page=1;page<=100;page++){
      const res=await this.api(path+(path.includes('?')?'&':'?')+'page='+page+'&per_page=50');
      const info=res.result_info;
      ensure(Array.isArray(res.result),'PAGES');result.push(...res.result);
      if(!info)return result;
      if(info.total_pages&&info.total_pages<=page||info.total_count===result.length||
        (!info.total_pages&&res.result.length<(info.per_page||50))){
        ensure(!info.total_count||result.length>=info.total_count,'PAGES');
        return result;
      }
      ensure(!info.page||Number(info.page)===page,'PAGES');
    }
    throw new Halt('PAGES');
  }
  async connect(){
    const zones=await this.all('/zones?name='+zone);
    const z=zones.filter(item=>item.name===zone&&item.status==='active');
    ensure(z.length===1&&hexId(z[0].id)&&hexId(z[0].account?.id),'ZONE');
    this.account=z[0].account.id;this.zone=z[0].id;
    this.ac='/accounts/'+this.account;this.script=this.ac+'/workers/scripts/'+this.t.worker;
    return {account:this.account,zone:this.zone};
  }
  async query(id,sql){
    ensure(uuid(id),'DATABASE');
    const res=(await this.api(this.ac+'/d1/database/'+id+'/query',{sql},'DATABASE')).result?.[0];
    ensure(res?.success&&Array.isArray(res.results),'DATABASE');return res.results;
  }
  async schema(id){
    const tables=(await this.query(id,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'")).map(x=>x.name);
    ensure(tables.every(n=>['d1_migrations','packets','snapshots','relay_access','snapshot_history'].includes(n)),'DATABASE');
    const applied=tables.includes('d1_migrations')?(await this.query(id,'SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name):[];
    ensure(applied.every((n,i)=>n===files[i]),'DATABASE');
    for(const [table,names] of [['relay_access','handle,invitation,expires,credential'],['snapshot_history','slot,written,body']]){
      ensure(tables.includes(table)===(applied.length>=2),'DATABASE');
      if(tables.includes(table))ensure((await this.query(id,'PRAGMA table_info('+table+')')).map(c=>c.name).join(',')===names,'DATABASE');
    }
    if(!applied.length)ensure(!tables.includes('packets')&&!tables.includes('snapshots'),'DATABASE');
    else for(const [table,names] of [['packets','box,id,body,expires'],['snapshots','slot,body,written']]){
      ensure(tables.includes(table),'DATABASE');
      const cols=await this.query(id,'PRAGMA table_info('+table+')');
      ensure(cols.map(c=>c.name).join(',')===names,'DATABASE');
    }
    return applied;
  }
  async inventory(){
    const t=this.t;
    const dns=await (this.dnsReader||this).all('/zones/'+this.zone+'/dns_records');
    const routes=await this.all('/zones/'+this.zone+'/workers/routes');
    const domains=await this.all(this.ac+'/workers/domains');
    const scripts=await this.all(this.ac+'/workers/scripts');
    const databases=await this.all(this.ac+'/d1/database?name='+t.db);
    const s=inspectResources(t,{dns,routes,domains,scripts,databases});
    s.applied=s.db?await this.schema(s.db):[];
    if(s.worker){
      const settings=(await this.api(this.script+'/settings',null,'WORKER')).result;
      const b=settings.bindings;
      ensure(Array.isArray(b)&&b.every(x=>(['DB','PILOT_KEY','WEB_ORIGIN','ENVIRONMENT'].includes(x.name)||(x.name==='RESEND_API_KEY'&&x.type==='secret_text'))),'WORKER');
      const db=b.find(x=>x.name==='DB');
      ensure(db?.type==='d1'&&(db.id||db.database_id)===s.db,'DATABASE');
      for(const [k,v] of [['WEB_ORIGIN',t.origin],['ENVIRONMENT',t.env]])ensure(b.some(x=>x.name===k&&x.type==='plain_text'&&x.text===v),'WORKER');
      s.mail=b.some(x=>x.name==='RESEND_API_KEY'&&x.type==='secret_text');
      s.hasKey=b.some(x=>x.name==='PILOT_KEY'&&x.type==='secret_text');
      const dep=(await this.api(this.script+'/deployments',null,'WORKER')).result.deployments[0];
      ensure(dep?.versions?.length===1&&dep.versions[0].percentage===100&&uuid(dep.versions[0].version_id),'WORKER');
      s.version=dep.versions[0].version_id;
      const cron=(await this.api(this.script+'/schedules',null,'WORKER')).result.schedules;
      ensure(Array.isArray(cron)&&cron.every(c=>c.cron==='17 * * * *'),'WORKER');
      const sub=(await this.api(this.script+'/subdomain',null,'WORKER')).result;
      s.configured=cron.length===1&&!sub.enabled&&!sub.previews_enabled&&!settings.observability?.enabled&&
        !settings.observability?.logs?.enabled&&!settings.observability?.traces?.enabled&&!settings.logpush&&!settings.tail_consumers?.length;
    }
    return s;
  }
  async create(){
    const r=(await this.api(this.ac+'/d1/database',{name:this.t.db},'CREATE')).result;
    ensure(r.name===this.t.db&&uuid(r.uuid),'CREATE');return r.uuid;
  }
  async bookmark(id){
    ensure(uuid(id),'DATABASE');
    const r=(await this.api(this.ac+'/d1/database/'+id+'/time_travel/bookmark',null,'BOOKMARK')).result;
    ensure(r?.bookmark&&typeof r.bookmark==='string','BOOKMARK');return r.bookmark;
  }
  async wr(id,args,code,secret){
    const w=workspace(this.t,id);
    try{await w.wr(args,code,{token:this.token,account:this.account},secret);}
    finally{w.close();}
  }
  migrate(id){return this.wr(id,['d1','migrations','apply','DB','--remote','--force'],'MIGRATE');}
  deploy(id){return this.wr(id,['deploy','--keep-vars'],'DEPLOY');}
  mailKey(id,value){return this.wr(id,['secret','put','RESEND_API_KEY'],'SECRET',value);}
  key(id,value){return this.wr(id,['secret','put','PILOT_KEY'],'SECRET',value);}
  rollback(id,version){
    ensure(uuid(version),'ROLLBACK');return this.wr(id,['rollback',version,'--yes','--message','Jabbity operator rollback'],'ROLLBACK');
  }
  async ready(){
    const get=requestFor('https://'+this.t.api,this.send);
    for(let i=0;i<8;i++){
      if(i)await wait(5000);
      try{
        const r=await get('health',undefined,null,this.t.origin);
        const h=await r.json();
        if(r.ok&&h.protocol===1&&h.environment===this.t.env)return;
      }catch{}
    }
    throw new Halt('HEALTH');
  }
  async checkKey(key){
    const req=requestFor('https://'+this.t.api,this.send);
    const {random}=await import('./core.mjs');
    let r;try{r=await req('pull',{secret:random()},key,this.t.origin);}catch{throw new Halt('NETWORK');}
    if(r.status!==200)throw new Halt('KEY',r.status);
    ensure(Array.isArray((await r.json()).packets),'HEALTH');
  }
  async verify(key){
    try{await smoke(requestFor('https://'+this.t.api,this.send),this.t,key);}
    catch(e){throw e instanceof Halt?e:new Halt('SMOKE');}
  }
}
