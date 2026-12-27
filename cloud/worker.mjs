// Blind store-and-forward pilot. No access tokens or device IDs in URLs.
const encoder=new TextEncoder();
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
    await env.DB.prepare('DELETE FROM packets WHERE expires<=?').bind(Date.now()).run();
  },
  async fetch(request,env) {
    const origin=request.headers.get('Origin');
    const headers={'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin',
      'X-Content-Type-Options':'nosniff','Access-Control-Allow-Methods':'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers':'Authorization, Content-Type'};
    const respond=(data={},status=200)=>new Response(JSON.stringify(data),{headers,status});
    if (origin) {
      if(![env.WEB_ORIGIN,'https://localhost','capacitor://localhost'].includes(origin)) return respond({},403);
      headers['Access-Control-Allow-Origin']=origin;
    }
    if(request.method==='OPTIONS') return respond();
    const path=new URL(request.url).pathname;
    if(path==='/v1/health' && request.method==='GET') return respond({protocol:1,environment:env.ENVIRONMENT});
    const supplied=request.headers.get('Authorization')||'';
    if (!env.PILOT_KEY || env.PILOT_KEY.length<32 || supplied.length>180 ||
        await digest(supplied)!==await digest('Bearer '+env.PILOT_KEY)) return respond({},401);
    if (request.method!=='POST') return respond({},405);
    try {
      const b=await receive(request,path==='/v1/backup'?1500200:200300);
      if(!b || typeof b!=='object') return respond({},400);
      const db=env.DB,now=Date.now();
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
        await db.prepare('INSERT INTO snapshots(slot,body,written) VALUES(?,?,?) ON CONFLICT(slot) DO UPDATE SET body=excluded.body,written=excluded.written').bind(slot,b.body,now).run();
        return respond({written:now});
      }
      if(path==='/v1/backup/get') {
        const found=await db.prepare('SELECT body,written FROM snapshots WHERE slot=?').bind(slot).first();
        return found?respond(found):respond({},404);
      }
      if(path==='/v1/backup/delete') {
        await db.prepare('DELETE FROM snapshots WHERE slot=?').bind(slot).run();
        return respond();
      }
      return respond({},400);
    } catch {return respond({},503);}
  }
};
