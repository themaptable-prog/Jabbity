'use strict';
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),errors=[];
 try{
   async function phone(name){
     const p=await browser.newPage({viewport:{width:350,height:740},isMobile:true,hasTouch:true,serviceWorkers:'block'});
     p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5200);
     await p.route('https://**',r=>r.abort());
     await p.goto(process.env.TEST_URL);
     const key=await p.evaluate(name=>{
       const d=Vault.fresh(name),key=Vault.random();
       d.online=true;d.pilot='only-for-testing'.repeat(3);Vault.create(key,d);return key;
     },name);
     await Promise.all([p.waitForEvent('load'),p.evaluate(k=>Vault.enter(k),key)]);
     const panel=p.locator('#people-panel');
     const button=name=>panel.getByRole('button',{name,exact:true});
     const tap=name=>button(name).tap();
     const open=async()=>{await p.locator('.care-nav').getByText('More',{exact:true}).tap();await p.locator('#view-care').getByText('People and sharing',{exact:true}).tap();};
     const layout=async()=>{
       assert.equal(await panel.evaluate(s=>s.scrollWidth<=s.clientWidth+1),true);
       assert.doesNotMatch(await panel.innerText(),/fingerprint|public device code|explicit grant|trusted contact|relay|\bgroups?\b/i);
     };
     await open();await tap('Share with a device');await tap('Show my code');
     await layout();
     const safety=await panel.locator('.check-code').textContent();
     const card=await panel.evaluate(s=>PairCodes.decode(s.querySelector('canvas')));
     assert.equal(card,await p.evaluate(()=>Exchange.card()));
     await panel.getByText('Show text to copy',{exact:true}).tap();
     assert.equal(await panel.getByLabel('My connection code').inputValue(),card);
     await tap('Done');return {p,panel,tap,open,layout,button,safety,card};
   }
   const sam=await phone('Sam'),alex=await phone('Alex');
   const {p,panel,tap,button,layout}=sam;
   await tap('Add a device');
   await panel.getByLabel('Name for this device').fill('Alex phone');
   const input=panel.getByLabel('Paste their connection code');
   for(const [bad,pattern] of [[sam.card,/own code/],['J2.stage.'+'x'.repeat(43),/invitation/],['J1.x.y.z',/full connection/]]){
     await input.fill(bad);await tap('Check their code');assert.match(await panel.getByRole('alert').innerText(),pattern);
   }
   await input.fill(alex.card);await tap('Check their code');
   assert.equal(await panel.locator('.check-code').textContent(),alex.safety);
   await tap('Codes differ · Cancel');assert.equal(await p.evaluate(()=>Vault.db.peers.length),0);
   await tap('Add a device');
   await input.fill(alex.card);await tap('Check their code');await tap('Codes match · Connect');
   assert.deepEqual(await p.evaluate(()=>[Vault.db.peers[0].verified,Vault.db.grants.length]),[true,0]);
   assert.equal(await p.evaluate(()=>Vault.db.peers[0].label),'Device 1');
   await panel.getByText('Rename this device',{exact:true}).tap();
   await panel.getByLabel('Device name').fill('Alex phone');await tap('Save device name');
   await alex.tap('Back');await alex.tap('Join a family');
   await alex.panel.getByLabel('Paste their connection code').fill(sam.card);
   await alex.panel.getByLabel('Family name (optional)').fill('Home');
   await alex.tap('Check their code');
   assert.equal(await alex.panel.locator('.check-code').textContent(),sam.safety);
   await alex.tap('Codes match · Join family');
   assert.deepEqual(await alex.p.evaluate(()=>[Vault.db.families[0].name,Vault.db.peers[0].verified,Vault.db.grants.length]),['Home',true,0]);
   await tap('Share from Sam');await tap('Add a medication');
   const form=p.locator('#view-care form');
   await form.getByLabel('Name',{exact:true}).fill('Private label');
   await form.getByText('Save',{exact:true}).tap();
   await panel.getByText('Review before sharing',{exact:true}).waitFor();
   assert.equal(await panel.getByRole('combobox',{name:'Medication',exact:true}).evaluate(s=>s.selectedOptions[0].textContent),'Private label');
   await panel.locator('button').filter({hasText:/^Time/}).tap();
   await tap('Review before sharing');
   assert.match(await panel.innerText(),/Shown to them as “Medication 1”/);
   await tap('Cancel');assert.equal(await p.evaluate(()=>Vault.db.grants.length),0);
   await p.evaluate(()=>{
     const g=newGroup('series','Example',{sid:'sample',startAt:new Date(Date.now()+3600000).toISOString(),repeats:[{every:1,unit:'days'}]});
     g.notes='Secret notes';setActiveGroup(g.gid);addEntry(23,44);save();
   });
   await tap('Share from Sam');await layout();
   await panel.getByRole('combobox',{name:'Medication',exact:true}).selectOption({label:'Example'});
   await panel.getByLabel('Name they will see').fill('Morning');
   await tap('Review before sharing');assert.match(await panel.getByRole('alert').innerText(),/one detail/);
   const reply=panel.locator('button').filter({hasText:'Allow reminder replies'});
   await reply.tap();
   const time=panel.locator('button').filter({hasText:/^Time/});
   assert.equal(await time.getAttribute('aria-pressed'),'true');assert.ok(await time.isDisabled());
   await panel.getByRole('combobox',{name:'Records',exact:true}).selectOption({index:1});
   assert.ok(await reply.isDisabled());assert.equal(await reply.getAttribute('aria-pressed'),'false');
   await panel.getByRole('combobox',{name:'Records',exact:true}).selectOption({index:0});
   await reply.tap();await tap('Review before sharing');await layout();
   assert.match(await panel.innerText(),/They can reply/);
   await tap('Change details');assert.equal(await panel.getByLabel('Name they will see').inputValue(),'Morning');
   assert.equal(await reply.getAttribute('aria-pressed'),'true');
   await tap('Review before sharing');
   assert.equal(await p.evaluate(()=>Vault.db.grants.length),0);
   await tap('Share with Alex phone');
   assert.deepEqual(await p.evaluate(()=>{const g=Vault.db.grants[0],data=Exchange.project(g);return [g.alias,g.respond,g.fields,JSON.stringify(data).includes('Secret notes')];}),['Morning',true,['time','amount'],false]);
   await tap('Stop sharing Morning');await tap('Stop sharing');
   assert.ok(await p.evaluate(()=>Vault.db.grants[0].revoked));
   assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'pairing and family screens, rejection, safety codes, sharing preview and withdrawal');
 }finally{await browser.close();}
}
(async()=>{for(const engine of [chromium,webkit])await run(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
