const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
(async()=>{
 const worker=(await import('../cloud/worker.mjs')).default;
 const db=new DatabaseSync(':memory:');
 for(const f of fs.readdirSync('cloud/migrations').sort())db.exec(fs.readFileSync('cloud/migrations/'+f,'utf8'));
 const env={ENVIRONMENT:'production',WEB_ORIGIN:'https://example.test',PILOT_KEY:'test-only-'.repeat(4),DB:{batch:async rows=>rows.map(q=>q.run()),prepare(sql){
   const q=db.prepare(sql);return {bind(...args){return {run:()=>({meta:q.run(...args)}),first:()=>q.get(...args),all:()=>({results:q.all(...args)})};}};
 }}};
 const send=(route,body,auth='email')=>worker.fetch(new Request('https://api.example.test/v1/'+route,{method:'POST',headers:{Origin:env.WEB_ORIGIN,Authorization:'Bearer '+auth},body:JSON.stringify(body)}),env);
 let sent;
 global.fetch=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');assert.equal(options.redirect,'manual');sent=JSON.parse(options.body);return new Response('{}');};
 const email='synthetic@example.test';
 const health=async()=>await (await worker.fetch(new Request('https://api.example.test/v1/health'),env)).json();
 assert.equal((await health()).verification,'disabled');assert.equal((await health()).serviceBuild,'2026.12.31.4');
 assert.deepEqual(await (await send('email/start',{email})).json(),{reason:'mail_disabled'});
 env.RESEND_API_KEY='dummy';assert.equal((await health()).verification,'configured');
 assert.equal((await send('email/start',{email:'invalid'})).status,400);
 assert.equal((await send('email/start',{email})).status,200);
 assert.equal((await send('email/start',{email})).status,429);
 const actual=sent.text.split('J2.production.')[1];assert.equal(actual.length,43);
 assert.equal(sent.to[0],email);
 const credential='JD1.'+'A'.repeat(43);
 assert.equal((await send('invite/redeem',{credential},actual)).status,200);
 assert.equal((await send('invite/redeem',{credential},actual)).status,401);
 const rows=JSON.stringify(db.prepare('select * from relay_access').all());
 for(const secret of [credential,actual,email])assert.ok(!rows.includes(secret));
 assert.equal((await send('pull',{secret:'b'.repeat(43)},credential)).status,200);
 for(const [reason,status] of [['sender_rejected',403],['sender_busy',429],['sender_unreachable',0]]){
   global.fetch=async()=>{if(!status)throw Error('private');return new Response('private',{status});};
   const result=await send('email/start',{email:reason+'@example.test'});
   assert.equal(result.status,503);assert.deepEqual(await result.json(),{reason});
   assert.equal(db.prepare('select count(*) as n from relay_access where invitation is not null').get().n,0);
 }
 const {smoke,requestFor}=await import('../cloud/cli/tools.mjs');
 const call=requestFor('https://api.example.test',(url,options)=>worker.fetch(new Request(url,options),env));
 await smoke(call,{env:env.ENVIRONMENT,origin:env.WEB_ORIGIN},env.PILOT_KEY);
 console.log('PASS deployment smoke checks against in-memory D1');
 console.log('PASS email disabled, validation, simulated delivery, rate limit, one-use verification, relay access and database privacy');
})().catch(e=>{console.error(e);process.exitCode=1;});
