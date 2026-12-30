const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
   const p=await browser.newPage({viewport:{width:360,height:760},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   const errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
   await p.route('https://jabbity-api.themaptable.com/**',route=>{
     const path=new URL(route.request().url()).pathname;
     if(route.request().method()==='POST')requests.push([path,Object.keys(route.request().postDataJSON())]);
     return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':new URL(process.env.TEST_URL).origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'},json:{sent:true,connected:true,packets:[]}});
   });
   await p.goto(process.env.TEST_URL);
   await p.evaluate(()=>{addEntry(41,44);save();renderAll();});
   await p.locator('.care-person').tap();
   const ui=p.locator('#people-panel'),tap=s=>ui.getByRole('button',{name:s,exact:true}).tap();
   assert.equal(requests.length,0);await tap('Create a family');
   await ui.getByLabel('Email address').fill('synthetic@example.test');await tap('Email a code');
   await p.waitForFunction(()=>$('people-panel').textContent.includes('Check your email'));
   await ui.getByLabel('Code from email').fill('J2.production.'+'a'.repeat(43));await tap('Continue');
   const key=await ui.getByLabel('New private key').inputValue();
   await ui.getByLabel('Paste the saved key').fill(key);await Promise.all([p.waitForEvent('load'),tap('Continue')]);
   await ui.getByLabel('New family name').fill('Home');await tap('Create family');
   await ui.getByLabel('Display name').fill('Test Child');await tap('Managed child · Off');await tap('Add person');await tap('Close');
   await p.locator('#view-care').getByText('Family',{exact:true}).tap();
   assert.match(await p.locator('#view-care').innerText(),/Test Child/);
   assert.deepEqual(await p.evaluate(()=>[Vault.db.online,Vault.who.name,state.events.length,Vault.db.people[1].child]),[true,'Me',1,true]);
   assert.deepEqual(requests.slice(0,2),[['/v1/email/start',['email']],['/v1/invite/redeem',['credential']]]);
   assert.deepEqual(errors,[]);console.log('PASS',engine.name(),'optional online enrolment, unnamed owner, copying records, profile and family access');
 }finally{await browser.close();}
}
(async()=>{for(const e of [chromium,webkit])await run(e);})().catch(e=>{console.error(e);process.exitCode=1;});
