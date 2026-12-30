'use strict';
// Use the same schedule engine for a read-only view of each unlocked log.
// No yield, UI, writes or long-lived state references inside a projection.
const Profiles=(()=>{
 const {db,who}=Vault;
 function read(p,project){
   if(!p||who.id===p.id)return project();
   Vault.current();
   const raw=Vault.stored(p.id,STORE_KEY);
   const log=raw?JSON.parse(raw):defaultState();
   if(raw && log.schema!==SCHEMA)throw Error('Open this person to update their records.');
   const previous=state;
   try {
     state=log;invalidateSlots();
     const result=project();
     if(result?.then)throw Error('Asynchronous projection');
     return result;
   }finally{state=previous;invalidateSlots();}
 }
 function alerts(p){
   const prefs=JSON.parse(Vault.stored(p.id,'jabbity.alerts.v1')||'{}');
   return prefs.enabled===true;
 }
 const watching=()=>db?.people.filter(p=>p!==who&&p.id!==who.id&&alerts(p))||[];
 function status(){
   if(!db?.online)return '';
   const i=Exchange.info();
   if(i.lastError||db.out.some(r=>r.status==='Failed'&&r.text))return 'Retry sync';
   if(db.reports.some(r=>r.from!==Exchange.me&&(!r.processed||r.issue&&r.issue!=='Already answered'&&!r.reviewed))||db.review.some(r=>['Possible multiple doses','Still uncertain'].includes(r.status)))return 'Needs review';
   if(i.running)return 'Syncing';
   if(db.out.some(r=>r.kind==='answer'&&r.status==='Received'&&!r.result))return 'Awaiting confirmation';
   if(db.out.some(r=>r.status==='Rejected'||r.result==='Needs review'))return 'Check delivery';
   if(db.out.some(r=>r.text&&r.kind!=='ack'))return 'Pending';
   if(!navigator.onLine||!i.lastSync||Date.now()-Date.parse(i.lastSync)>180000)return 'Check sync';
   if(db.grants.some(g=>!g.revoked&&g.respond&&(!Exchange.peer(g.to)?.last||Date.now()-Date.parse(Exchange.peer(g.to).last)>180000)))return 'Device unconfirmed';
   return 'Synced';
 }
 return {read,watching,alerts,status};
})();
