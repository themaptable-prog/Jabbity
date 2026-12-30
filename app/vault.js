/* Local vaults have independent random keys. Device keys never leave the
   encrypted registry. Each person's store uses the existing schema decoder. */
'use strict';
const Vault=(()=>{
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const bytes=s=>enc.encode(s);
  function b64(a){
    let raw='';
    for(let i=0;i<a.length;i+=8192)raw+=String.fromCharCode(...a.subarray(i,i+8192));
    return btoa(raw).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  }
  function un(s,len){
    if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('Invalid code.');
    const a=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
    if((len&&a.length!==len)||b64(a)!==s)throw Error('Check the complete code.');
    return a;
  }
  const random=(n=32)=>b64(nacl.randomBytes(n));
  const fingerprint=s=>b64(nacl.hash(bytes(s)).slice(0,18));
  const accountId=k=>'jb.space.'+fingerprint('local-'+k);
  function seal(key,tag,data){
    const nonce=nacl.randomBytes(24);
    const ct=nacl.secretbox(bytes(JSON.stringify([tag,data])),nonce,un(key,32));
    const result=new Uint8Array(24+ct.length);result.set(nonce);result.set(ct,24);return b64(result);
  }
  function open(key,tag,text){
    const a=un(text),raw=nacl.secretbox.open(a.slice(24),a.slice(0,24),un(key,32));
    if(!raw)throw Error('Wrong key or damaged copy. Nothing was restored.');
    const [domain,data]=JSON.parse(dec.decode(raw));
    if(domain!==tag)throw Error('Wrong type of encrypted copy.');
    return data;
  }
  function person(name,child=false){return {id:random(18),name,child};}
  function fresh(name){
    const owner=person(name);
    return {schema:1,owner:owner.id,people:[owner],families:[],read:random(),sign:random(),box:random(),
      peers:[],grants:[],inbox:[],out:[],reports:[],review:[],seen:[],backup:random(),online:false,alerts:false,environment:'stage'};
  }
  let key=null,db=null,who=null,baseline,account,failed=false;
  function read(k){
    const raw=localStorage.getItem(accountId(k));
    if(!raw)throw Error('No matching account on this device. Restore an encrypted copy to a new account.');
    const value=open(k,accountId(k),raw);
    if(value.schema!==1)throw Error('This account needs a newer version.');
    return {raw,value};
  }
  // A one-use same-tab handoff during a reload. The wrapping key and the
  // sealed handoff live in separate browser stores and are consumed at boot.
  const tag='jabbity.switch.v1';
  const session=window.JabbityNative?.session;
  let resume=window.JabbityResume,remembered=false,background=false;
  delete window.JabbityResume;
  if(window.name.startsWith(tag)){
    const ticket=window.name.slice(tag.length);window.name='';
    try{
      const once=sessionStorage.getItem(tag);sessionStorage.removeItem(tag);
      const data=open(once,tag,ticket);
      if(Math.abs(Date.now()-data.at)>30000)throw Error();
      const {value,raw}=read(data.key);
      const p=value.people.find(x=>x.id===data.id);
      if(!p)throw Error();
      key=data.key;account=accountId(key);db=value;baseline=raw;who=p;
      document.documentElement.dataset.space='private';
    }catch{failed=true;}
  }
  else if(resume?.key){
    try{
      const {value,raw}=read(resume.key);
      const p=value.people.find(x=>x.id===resume.id);
      if(!p)throw Error();
      key=resume.key;account=accountId(key);db=value;baseline=raw;who=p;
      document.documentElement.dataset.space='private';
    }catch{failed=true;}
  }else if(resume?.failed)failed=true;
  remembered=!!db&&key===resume?.key&&who.id===resume.id;
  background=remembered&&resume.background===true;
  resume=null;
  if(window.JabbityNative?.job&&!remembered)throw Error('No trusted profile');
  async function trust(enable,bg=false){
    if(!db||!session)throw Error('Device storage unavailable');
    current();
    if(enable)await session.save({key,id:who.id,background:!!bg&&db.online});
    else await session.clear();
    remembered=enable;background=enable&&!!bg&&db.online;
  }
  async function lock(){
    if(session)await session.clear();
    location.reload();
  }
  async function enter(k,id,adult=false){
    if(who?.child&&!adult)throw Error('Unlock the adult account to change profiles.');
    const {value}=read(k);
    if(typeof storeRefused==='function'&&(storageWarned||storeRefused()||!storeCurrent()))throw Error('Check local saving before switching accounts.');
    if(session&&remembered){
      if(key===k)await session.save({key:k,id:id||value.owner,background});
      else await session.clear();
    }else if(session&&failed)await session.clear();
    const once=random();
    sessionStorage.setItem(tag,once);
    window.name=tag+seal(once,tag,{key:k,id:id||value.owner,at:Date.now()});
    location.reload();
  }
  function current(){
    if(!db||localStorage.getItem(account)!==baseline)throw Error('The account changed in another tab. Lock and reopen it.');
  }
  function commit(fn){
    current();
    const before=JSON.stringify(db);
    try {
      const result=fn(db);
      const text=seal(key,account,db);
      localStorage.setItem(account,text);baseline=text;
      return result;
    }catch(e){const copy=JSON.parse(before);
      for(const k of Object.keys(db))if(!(k in copy))delete db[k];
      Object.assign(db,copy);
      const index=db.people.findIndex(p=>p.id===who.id);
      Object.assign(who,db.people[index]);db.people[index]=who;
      throw e;}
  }
  const path=(k,id,name)=>accountId(k)+'.'+id+'.'+name;
  function create(k,data,logs={}){
    const a=accountId(k);
    if(localStorage.getItem(a)!==null)throw Error('Choose a new key.');
    const touched=[];
    try {
      for(const p of data.people){
        const raw=logs[p.id];if(!raw)continue;
        const log=JSON.parse(raw);
        if(log.schema!==SCHEMA)throw Error('Use a backup made with a compatible version.');
        checkUpgradeRecords(log,decodeStore(log));
        const n=path(k,p.id,STORE_KEY);
        localStorage.setItem(n,seal(k,n,raw));touched.push(n);
      }
      localStorage.setItem(a,seal(k,a,data));touched.push(a);
      read(k);
    }catch(e){for(const n of touched)localStorage.removeItem(n);throw e;}
  }
  function copyAlertSettings(k,id){
    const pref='jabbity.alerts.v1',value=localStorage.getItem(pref);
    if(!value)return;
    const dest=path(k,id,pref);
    localStorage.setItem(dest,seal(k,dest,value));
  }
  function writeProfile(id,name,value){
    current();
    if(!db.people.some(p=>p.id===id))throw Error('Unknown person');
    const dest=path(key,id,name);
    localStorage.setItem(dest,seal(key,dest,value));
  }
  function stored(id,name){
    const n=path(key,id,name),text=localStorage.getItem(n);
    return text===null?null:open(key,n,text);
  }
  const storage={
    getItem:n=>db?stored(who.id,n):localStorage.getItem(n),
    setItem(n,value){
      if(!db)return localStorage.setItem(n,value);
      current();const dest=path(key,who.id,n);
      localStorage.setItem(dest,seal(key,dest,value));
    },
    removeItem(n){
      if(!db)return localStorage.removeItem(n);
      current();localStorage.removeItem(path(key,who.id,n));
    }
  };
  function archive(individual=false,k=key){
    current();
    if(who.child&&(!individual||k===key))throw Error('Only a personal export with a new key is available here.');
    if(storeRefused()||storageWarned||!storeCurrent())throw Error('Resolve the save warning first.');
    const people=individual?[{...who,child:false}]:db.people,logs={};
    for(const p of people){
      const raw=stored(p.id,STORE_KEY);
      if(raw) {
        const parsed=JSON.parse(raw);
        checkUpgradeRecords(parsed,decodeStore(parsed));
        logs[p.id]=raw;
      }
    }
    return seal(k,'copy-v1',{date:new Date().toISOString(),owner:individual?who.id:db.owner,
      people,families:individual?[]:db.families,logs,
      review:individual?[]:db.review,history:individual?[]:[...(db.history||[]),...db.reports.map(r=>({
        at:r.at,action:r.action,person:r.person,result:r.issue||(r.applied?'Applied':'Check original device'),when:r.when
      }))]});
  }
  function restore(k,text){
    const a=open(k,'copy-v1',text);
    if(!a.people.some(p=>p.id===a.owner)||a.people.some(p=>!/^[A-Za-z0-9_-]{24}$/.test(p.id)))throw Error('Invalid people.');
    const data={...fresh(''),owner:a.owner,people:a.people,families:a.families,review:a.review||[],history:a.history||[]};
    for(const raw of Object.values(a.logs)){
      const src=JSON.parse(raw);checkUpgradeRecords(src,decodeStore(src));
    }
    data.recovered=true;
    data.reconnect=data.families.filter(f=>f.organiser).map(f=>f.name);
    return {data,logs:a.logs,date:a.date};
  }
  return {db,who,storage,stored,writeProfile,copyAlertSettings,random,b64,un,bytes,dec,person,fresh,create,commit,restore,archive,failed,fingerprint,
    current,enter,switchTo:id=>enter(key,id),
    returnToOwner:async entered=>{
      if(!who?.child||entered!==key)throw Error('Check the saved adult account key.');
      return enter(key,db.owner,true);
    },lock,trust,remembered:()=>remembered,background:()=>background,
    storeKey:db?path(key,who.id,'jabbity.v1'):'jabbity.v1'};
})();
