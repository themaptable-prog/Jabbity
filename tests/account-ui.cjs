const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),errors=[];
  try{
    const p=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:740},isMobile:true,hasTouch:true});
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7000);
    const origin=new URL(process.env.TEST_URL).origin;
    p.on('request',r=>{if(!r.url().startsWith(origin)&&r.url().startsWith('http'))errors.push('unexpected network');});
    await p.goto(process.env.TEST_URL);
    await p.locator('#wt-skip').tap();
    await p.evaluate(()=>{setActiveGroup(state.groups[0].gid);addEntry(47,43);save();renderAll();});
    const count=await p.evaluate(()=>state.events.length);assert.ok(count);
    await p.locator('#tab-settings').tap();
    if(await p.locator('#set-category').isVisible())await p.locator('#set-category').selectOption('Data');
    else await p.locator('#set-chips button').filter({hasText:'Data'}).tap();
    await p.locator('#people-data').tap();
    const root=p.locator('#people-panel'),tap=label=>root.getByRole('button',{name:label,exact:true}).tap();
    await tap('Create private account');
    await root.getByLabel('Your display name').fill('Test Local Operator');
    await tap('Copy this local log · Off');
    await tap('Prepare private key');
    const key=await root.getByLabel('New private key').inputValue();
    await root.getByLabel('Paste the saved key').fill('wrong');
    await tap('Continue');assert.match(await root.getByRole('alert').innerText(),/match/);
    await root.getByLabel('Paste the saved key').fill(key);
    await Promise.all([p.waitForEvent('load'),tap('Continue')]);
    await p.locator('#active-profile').tap();
    assert.equal(await p.evaluate(()=>state.events.length),count);
    await tap('People & families');
    await root.getByLabel('Display name').fill('Test dependent');await tap('Managed child · Off');await tap('Add person');
    await root.getByLabel('New family name').fill('Test household');await tap('Create family');
    await root.getByLabel('Test dependent').selectOption('Member');await tap('Save roles');
    assert.equal(await p.evaluate(()=>Vault.db.families[0].roles[Vault.db.people[1].id]),'Member');
    assert.equal(await root.evaluate(n=>n.scrollWidth<=n.clientWidth),true);
    await tap('Back');await tap('Encrypted backups');await tap('Export only Test Local Operator');
    const other=await root.getByLabel('New private key').inputValue();assert.notEqual(key,other);
    await root.getByLabel('Paste the saved key').fill(other);
    const [file]=await Promise.all([p.waitForEvent('download'),tap('Continue')]);
    const text=require('node:fs').readFileSync(await file.path(),'utf8');
    assert.doesNotMatch(text,/Test dependent|Test Local Operator|Test household/);
    assert.deepEqual(await p.evaluate(([k,t])=>{
      const r=Vault.restore(k,t);return [r.data.people.length,r.data.families.length,Object.keys(r.logs).length];
    },[other,text]),[1,0,1]);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'local-only account creation, original copy, family controls and independent encrypted export');
  }finally{await browser.close();}
}
(async()=>{for(const e of [chromium,webkit])await run(e);})().catch(e=>{console.error(e);process.exitCode=1;});
