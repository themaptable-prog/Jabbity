/* The foreground client and the optional, device-bound Android job use the same
   checked message handling. A transport receipt never completes an activity. */
'use strict';
const Continuity=(()=>{
 const {db,commit,archive,random}=Vault;
 const job=!!window.JabbityNative?.job;
 const intervals=[6,12,24,72,168];
 let backupTask=null,paused=false;
 const invitePattern=/^J2\.(stage|production)\.([A-Za-z0-9_-]{43})$/;
 async function redeem(text){
   const match=invitePattern.exec(text.trim());
   if(!match)throw Error('Use a Jabbity invitation beginning with J2.');
   const [,environment,pilot]=match,credential='JD1.'+random();
   const r=await Exchange.call('invite/redeem',{credential},{environment,pilot});
   if(!r.connected)throw Error('Request a fresh invitation.');
   return {environment,pilot:credential,online:true};
 }
 async function issue(label){
   if(!db.online||db.pilot.startsWith('JD1.'))throw Error('Connect with the service owner account first.');
   const code=random(),handle=random();
   commit(d=>(d.invitations??=[]).push({handle,label,issued:Date.now()}));
   const r=await Exchange.call('invite/create',{handle,code});
   return {code:'J2.'+db.environment+'.'+code,expires:r.expires};
 }
 async function revoke(item){
   await Exchange.call('invite/revoke',{handle:item.handle});
   commit(d=>{d.invitations=d.invitations.filter(i=>i.handle!==item.handle);});
 }
 function upload(){
   if(backupTask)return backupTask;
   if(!db?.online||appLocked||paused)throw Error('Connect and unlock before uploading.');
   backupTask=(async()=>{
     const body=archive(),secret=db.backup,keep=db.retention||1;
     if(body.length>1500000)throw Error('Backup too large. Save an encrypted file.');
     if(keep>1){
       const result=await Exchange.call('backup/list',{secret});
       if(!Array.isArray(result.versions))throw Error('Update the relay to enable version history.');
     }
     const r=await Exchange.call('backup',{secret,body,keep});
     const copy=await Exchange.call('backup/get',{secret,written:r.written});
     if(!Number.isSafeInteger(r.written)||body!==copy.body)throw Error('Backup could not be verified.');
     commit(d=>{d.lastBackup=Date.now();delete d.backupFailure;});
     return r.written;
   })().catch(e=>{commit(d=>{d.backupFailure=Date.now();});throw e;}).finally(()=>{backupTask=null;});
   return backupTask;
 }
 async function remove(){
   if(!db.online)throw Error('Connect before deleting cloud backups.');
   paused=true;
   try{
     commit(d=>{d.backupHours=0;});
     await backupTask?.catch(()=>{});
     await Exchange.call('backup/delete',{secret:db.backup});
     if((await Exchange.call('backup/list',{secret:db.backup})).versions.length)throw Error('Removal could not be confirmed.');
     commit(d=>{delete d.lastBackup;delete d.backupFailure;});
   }finally{paused=false;}
 }
 async function due(){
   if(!db?.online||appLocked||paused||!intervals.includes(db.backupHours))return;
   if(Date.now()-(db.lastBackup||0)<db.backupHours*3600000||Date.now()-(db.backupFailure||0)<900000)return;
   try{await upload();}catch{if(!job)toast('Automatic backup failed. Check Encrypted backups.');}
 }
 if(db&&!job){
   setTimeout(due,3500);
   setInterval(()=>{if(!document.hidden)due();},300000);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)due();});
   window.addEventListener('online',due);
 }
 async function background(){
   if(!db?.online||!Vault.background()||appLocked||storeRefused()||storageWarned)return {skip:true};
   if(Exchange.info().running)return {busy:true};
   await Exchange.sync();
   await due();
   const success=!Exchange.info().lastError&&!!Exchange.info().lastSync;
   if(job)commit(d=>{d.lastJob={time:Date.now(),success};});
   if(!success)return {error:true};
   return {ok:true};
 }
 return {redeem,issue,revoke,upload,remove,due,background,intervals};
})();
