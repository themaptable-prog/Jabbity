const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
(async()=>{
 const worker=(await import('../cloud/worker.mjs')).default;
 const db=new DatabaseSync(':memory:');
 for(const f of fs.readdirSync('cloud/migrations').sort())db.exec(fs.readFileSync('cloud/migrations/'+f,'utf8'));
 const env={ENVIRONMENT:'production',WEB_ORIGIN:'https://example.test',PILOT_KEY:'test-only-'.repeat(4),DB:{prepare(sql){
   const q=db.prepare(sql);return {bind(...args){return {run:()=>({meta:q.run(...args)}),first:()=>q.get(...args),all:()=>({results:q.all(...args)})};}};
 }}};
 const send=(route,body,auth='email')=>worker.fetch(new Request('https://api.example.test/v1/'+route,{method:'POST',headers:{Origin:env.WEB_ORIGIN,Authorization:'Bearer '+auth},body:JSON.stringify(body)}),env);
 let sent;
 global.fetch=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');sent=JSON.parse(options.body);return new Response('{}');};
 const email='synthetic@example.test';
 assert.equal((await send('email/start',{email})).status,503);
 env.RESEND_API_KEY='dummy';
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
 console.log('PASS email disabled, validation, simulated delivery, rate limit, one-use verification, relay access and database privacy');
})().catch(e=>{console.error(e);process.exitCode=1;});
