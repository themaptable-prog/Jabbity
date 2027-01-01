// Blind store-and-forward pilot. No access tokens or device IDs in URLs.
const encoder=new TextEncoder();
const serviceBuild='2026.12.31.4';
export async function digest(s) {
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s)))))
    .replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
const valid=(s,n=43)=>typeof s==='string' && s.length===n && /^[A-Za-z0-9_-]+$/.test(s);
const opaque=(s,n)=>typeof s==='string' && s.length>=60 && s.length<=n && /^[A-Za-z0-9_-]+$/.test(s);
async function receive(request,max) {
  if (+request.headers.get('Content-Length')>max || !request.body) return null;
  const reader=request.body.getReader(), decoder=new TextDecoder();
  let length=0,text='';
  for (;;) {
    const {done,value}=await reader.read();
    if(done) break;
    if((length+=value.length)>max){ await reader.cancel();return null; }
    text+=decoder.decode(value,{stream:true});
  }
  try {return JSON.parse(text+decoder.decode());} catch {return null;}
}
export default {
  async scheduled(_,env) {
    await env.DB.prepare('DELETE FROM relay_access WHERE expires<=?').bind(Date.now()).run();
    await env.DB.prepare('DELETE FROM packets WHERE expires<=?').bind(Date.now()).run();
  },
  async fetch(request,env) {
    const origin=request.headers.get('Origin');
    const headers={'X-Jabbity-Build':serviceBuild,'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin',
      'X-Content-Type-Options':'nosniff','Access-Control-Allow-Methods':'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers':'Authorization, Content-Type'};
    const respond=(data={},status=200)=>new Response(JSON.stringify(data),{headers,status});
    if (origin) {
      if(![env.WEB_ORIGIN,'https://localhost','capacitor://localhost'].includes(origin)) return respond({},403);
      headers['Access-Control-Allow-Origin']=origin;
    }
    if(request.method==='OPTIONS') return respond();
    const path=new URL(request.url).pathname;
    if(path==='/v1/health' && request.method==='GET') return respond({protocol:1,serviceBuild,environment:env.ENVIRONMENT,verification:env.PILOT_KEY?.length>=32&&env.RESEND_API_KEY?'configured':'disabled'});
    const supplied=request.headers.get('Authorization')||'';
    if (!env.PILOT_KEY || env.PILOT_KEY.length<32 || supplied.length>180) return respond({},401);
    const admin=await digest(supplied)===await digest('Bearer '+env.PILOT_KEY);
    const db=env.DB, now=Date.now();
    try {
      // The verification email contains only a random single-use capability.
      // Keep no directory or delivery history. Existing expiry jobs clear the
      // short-lived counters and unredeemed codes. Disabled until configured.
      if(path==='/v1/email/start'){
        if(!env.RESEND_API_KEY||request.method!=='POST')return respond({reason:'mail_disabled'},503);
        const payload=await receive(request,512);
        const email=typeof payload?.email==='string'?payload.email.trim():'';
        if(!/^[A-Za-z0-9_.+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(email)||email.length>254)return respond({reason:'address'},400);
        const ip=request.headers.get('CF-Connecting-IP')||'local';
        const key=await crypto.subtle.importKey('raw',encoder.encode(env.PILOT_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
        const bucket=async (name,ms,limit)=>{
          const period=Math.floor(now/ms);
          const mac=await crypto.subtle.sign('HMAC',key,encoder.encode('mail:'+period+':'+name));
          const address=btoa(String.fromCharCode(...new Uint8Array(mac)));
          for(let i=0;i<limit;i++){
            const r=await db.prepare('INSERT OR IGNORE INTO relay_access(handle,expires) VALUES(?,?)')
              .bind('limit:'+address+':'+i,(period+1)*ms).run();
            if(r.meta.changes===1)return true;
          }
          return false;
        };
        for(const [name,ms,limit] of [['ip:'+ip,600000,5],['to:'+email.toLowerCase(),120000,1],['day',86400000,Number(env.EMAIL_DAILY_LIMIT)||50]]){
          if(!await bucket(name,ms,limit))return respond({reason:'wait',retryAfter:Math.ceil((ms-now%ms)/1000)},429);
        }
        const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
          .replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
        const token=random(),handle=random(),expires=now+600000;
        await db.prepare('INSERT INTO relay_access(handle,invitation,expires) VALUES(?,?,?)')
          .bind(handle,await digest('invitation:'+token),expires).run();
        // Manual mode works with the pinned compatibility date. Never follow
        // provider redirects or forward credentials to another host.
        let mail,signal;
        try{
          signal=AbortSignal.timeout(12000);
          mail=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'manual',signal,
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.RESEND_API_KEY},
          body:JSON.stringify({from:env.EMAIL_FROM||'Jabbity <jabbity@themaptable.com>',to:[email],
            subject:'Your Jabbity verification code',text:'Paste this code in Jabbity within ten minutes. Do not share it. If you did not request it, ignore this email.\n\nJ2.'+env.ENVIRONMENT+'.'+token})});
        }catch{mail=null;}
        if(!mail?.ok){
          await db.prepare('DELETE FROM relay_access WHERE handle=?').bind(handle).run();
          const reason=!mail?(signal?.aborted?'sender_timeout':'sender_unreachable'):
            mail.status>=300&&mail.status<400?'sender_redirect':
            mail.status===429||mail.status>=500?'sender_busy':'sender_rejected';
          return respond({reason},503);
        }
        return respond({sent:true,retryAfter:Math.ceil((120000-now%120000)/1000)});
      }
      const redeem=path==='/v1/invite/redeem';
      if(!admin&&!redeem){
        if(!/^Bearer JD1\.[a-zA-Z0-9_-]{43}$/.test(supplied))return respond({},401);
        const auth=await digest('device:'+supplied.slice(7));
        if(!await db.prepare('SELECT 1 FROM relay_access WHERE credential=?').bind(auth).first())return respond({},401);
      }
      if(request.method!=='POST') return respond({},405);
      const b=await receive(request,path==='/v1/backup'?1500200:200300);
      if(!b || typeof b!=='object') return respond({},400);
      if(redeem){
        if(typeof b.credential!=='string'||!/^Bearer [a-zA-Z0-9_-]{43}$/.test(supplied)||!/^JD1\.[a-zA-Z0-9_-]{43}$/.test(b.credential))return respond({},400);
        const invitation=await digest('invitation:'+supplied.slice(7)),cred=await digest('device:'+b.credential);
        const used=await db.prepare('UPDATE relay_access SET credential=?, invitation=NULL, expires=NULL WHERE invitation=? AND expires>? AND credential IS NULL')
          .bind(cred,invitation,now).run();
        return used.meta.changes===1 ? respond({connected:true}):respond({},401);
      }
      if(path.startsWith('/v1/invite/')){
        if(!admin)return respond({},403);
        if(!valid(b.handle))return respond({},400);
        const handle=await digest('handle:'+b.handle);
        if(path==='/v1/invite/revoke'){
          await db.prepare('DELETE FROM relay_access WHERE handle=?').bind(handle).run();
          return respond({removed:true});
        }
        if(path==='/v1/invite/create'&&valid(b.code)){
          const expires=now+600000;
          await db.prepare('INSERT INTO relay_access(handle,invitation,expires) VALUES(?,?,?)').bind(handle,await digest('invitation:'+b.code),expires).run();
          return respond({expires});
        }
        return respond({},400);
      }
      if(path==='/v1/send' && valid(b.box) && valid(b.id,24) && opaque(b.body,200000)){
        const res=await db.prepare('INSERT OR IGNORE INTO packets(box,id,body,expires) VALUES(?,?,?,?)')
          .bind(b.box,b.id,b.body,now+7*86400000).run();
        if(!res.meta.changes){
          const row=await db.prepare('SELECT body FROM packets WHERE box=? AND id=?').bind(b.box,b.id).first();
          if(row?.body!==b.body)return respond({},409);
        }
        return respond({accepted:true});
      }
      if(!valid(b.secret)) return respond({},400);
      const slot=await digest((path.startsWith('/v1/backup')?'snapshot:':'mail:')+b.secret);
      if(path==='/v1/pull') {
        const {results}=await db.prepare('SELECT id,body FROM packets WHERE box=? AND expires>? ORDER BY rowid LIMIT 12').bind(slot,now).all();
        return respond({packets:results});
      }
      if(path==='/v1/remove' && valid(b.id,24)) {
        await db.prepare('DELETE FROM packets WHERE box=? AND id=?').bind(slot,b.id).run();
        return respond();
      }
      if(path==='/v1/backup' && opaque(b.body,1500000)) {
        const keep=b.keep??1;
        if(!Number.isInteger(keep)||keep<1||keep>5)return respond({},400);
        const latest=db.prepare('INSERT INTO snapshots(slot,body,written) VALUES(?,?,?) ON CONFLICT(slot) DO UPDATE SET body=excluded.body,written=MAX(snapshots.written+1,excluded.written)').bind(slot,b.body,now);
        const changes=[
          db.prepare('INSERT OR IGNORE INTO snapshot_history(slot,body,written) SELECT slot,body,written FROM snapshots WHERE slot=?').bind(slot),
          latest,
          db.prepare('DELETE FROM snapshot_history WHERE slot=? AND written NOT IN (SELECT written FROM snapshot_history WHERE slot=? ORDER BY written DESC LIMIT ?)').bind(slot,slot,keep-1)
        ];
        await db.batch(changes);
        return respond(await db.prepare('SELECT written FROM snapshots WHERE slot=?').bind(slot).first());
      }
      if(path==='/v1/backup/list'){
        const {results}=await db.prepare('SELECT written FROM snapshots WHERE slot=? UNION ALL SELECT written FROM snapshot_history WHERE slot=? ORDER BY written DESC LIMIT 5').bind(slot,slot).all();
        return respond({versions:results.map(x=>x.written)});
      }
      if(path==='/v1/backup/get') {
        const found=Number.isSafeInteger(b.written)
          ? await db.prepare('SELECT body,written FROM snapshots WHERE slot=? AND written=? UNION ALL SELECT body,written FROM snapshot_history WHERE slot=? AND written=? LIMIT 1').bind(slot,b.written,slot,b.written).first()
          : await db.prepare('SELECT body,written FROM snapshots WHERE slot=?').bind(slot).first();
        return found?respond(found):respond({},404);
      }
      if(path==='/v1/backup/delete') {
        await db.batch(['snapshots','snapshot_history'].map(t=>db.prepare('DELETE FROM '+t+' WHERE slot=?').bind(slot)));
        return respond();
      }
      return respond({},400);
    } catch {return respond({},503);}
  }
};
