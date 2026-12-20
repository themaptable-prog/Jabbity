'use strict';
// Use the production JS bridge. Only native package management and GitHub
// responses are emulated. The Java policy has its own Android workflow test.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {bridgeSource,phone}=require('./native.cjs');
const fs=require('node:fs'), path=require('node:path');
const dist=path.resolve(__dirname,'../dist');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
    const {receive}=phone(true);
    const calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5500);
    const release={version:'2027.02.03.10',bytes:5432100};
    let response='empty', preview=false, permission=false, badFile=false;
    await page.exposeFunction('mockPlugin',message=>{
      const {pluginId,methodName:key,options}=message;
      if (pluginId!=='JabbityUpdate') return receive(message);
      calls.push({key,options});
      if (key==='check' && response==='offline') return {error:{message:'Offline'}};
      if (key==='download' && badFile) return {error:{message:'APK mismatch'}};
      const status={check:response,download:'verified',install:permission?'installer':'permission',allowInstalls:'return',discard:'cleared'}[key];
      return {data:{...release,preview,status}};
    });
    await page.addInitScript({content:bridgeSource(true)});
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const f=path.resolve(dist,url.pathname.slice(1)||'index.html');
      if (url.origin!=='https://localhost' || !f.startsWith(dist+path.sep) || !fs.existsSync(f)) {
        errors.push('Unexpected URL '+url);return route.abort();
      }
      return route.fulfill({path:f});
    });
    const idle=()=>page.waitForFunction(()=>!window.updateDialogOpen());
    const tap=async(id)=>{await page.locator('#update-'+id).tap();await idle();};
    const status=()=>page.innerText('#update-result');
    const confirm=async yes=>{
      await page.locator('#update-install').tap();
      await page.locator('#confirm-'+(yes?'yes':'no')).tap();await idle();
    };
    const about=()=>page.evaluate(()=>{
      closeWalkthrough();showView('settings');showSetPage('About');
    });
    await page.goto('https://localhost/');
    await page.waitForFunction(()=>typeof openReminders==='function');
    await about();
    await page.evaluate(()=>{
      const g=state.groups[0];g.quantity={unit:'mL',value:0.25,missing:'exclude',mode:'default'};
      addEntry(35,45,{gid:g.gid});save();
    });
    assert.deepEqual(calls,[],'Opening the app, settings and logging are offline');
    await tap('check');assert.match(await status(),/No public release/);
    response='offline';await tap('check');assert.match(await status(),/Offline/);
    response='current';await tap('check');assert.match(await status(),/No newer/);
    response='available';await tap('check');assert.match(await status(),/v2027.02.03.10/);
    badFile=true;await tap('download');assert.match(await status(),/APK mismatch/);
    assert.equal(await page.isHidden('#update-install'),true);
    badFile=false;
    await page.evaluate(()=>{window.realPrepare=window.prepareUpdateData;window.prepareUpdateData=()=>{throw Error('Failed validation');};});
    await tap('download');assert.match(await status(),/Failed validation/);
    assert.equal(await page.isHidden('#update-install'),true);
    await page.evaluate(()=>{window.prepareUpdateData=window.realPrepare;});
    await tap('download');
    assert.match(await status(),/Verified/);
    assert.equal(await page.evaluate(()=>updateDataStatus().records),1);
    await confirm(false);
    assert.equal(calls.filter(c=>c.key==='install').length,0);
    await confirm(true);
    assert.match(await status(),/permission/);
    await tap('permission');permission=true;
    await confirm(true);
    assert.match(await status(),/Finish in/);
    await tap('discard');
    preview=true;
    await tap('check');
    await tap('download');
    assert.match(await status(),/empty log/);
    assert.equal(await page.isDisabled('#update-install'),true);
    await tap('save');
    assert.equal(await page.isEnabled('#update-install'),true);
    await page.evaluate(()=>{addEntry(55,37,{gid:state.groups[0].gid});save();});
    await tap('install');
    assert.match(await status(),/log changed/);
    assert.equal(await page.isDisabled('#update-install'),true);
    await tap('save');
    if (process.env.JABBITY_LAYOUT) await page.screenshot({path:process.env.JABBITY_LAYOUT});
    await confirm(true);
    assert.match(await status(),/signed app/);
    assert.equal(await page.evaluate(()=>readUpdateCopy().log.events.length),2);
    for (const {key,options} of calls) {
      const expected=key==='check'||key==='discard'?{}:{version:release.version,schema:15};
      assert.deepEqual(options,expected);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS offline startup, update check, digest and data failures, cancellation, permission, stale backups and preview transfer');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
