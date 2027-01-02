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
    const {receive,state:os}=phone(true);
    const calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5500);
    const release={version:'2027.02.03.10',bytes:5432100};
    let advisory={};
    let response='empty', preview=false, permission=false, badFile=false;
    await page.exposeFunction('mockPlugin',message=>{
      const {pluginId,methodName:key,options}=message;
      if (pluginId!=='JabbityUpdate') return receive(message);
      calls.push({key,options});
      if (key==='check' && response==='offline') return {error:{message:'Offline'}};
      if (key==='download' && badFile) return {error:{message:'APK mismatch'}};
      const status={check:response,download:'verified',install:permission?'installer':'permission',allowInstalls:'return',discard:'cleared'}[key];
      return {data:{...release,...advisory,preview,status}};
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
    const confirm=async (yes,label)=>{
      await page.locator('#update-install').tap();
      if (label) assert.match(await page.innerText('#confirm-yes'),label);
      await page.locator('#confirm-'+(yes?'yes':'no')).tap();await idle();
    };
    const about=()=>page.evaluate(()=>{
      closeWalkthrough();showView('settings');showSetPage('About');
    });
    await page.goto('https://localhost/?layout=classic');
    await page.waitForFunction(()=>typeof openReminders==='function');
    await about();
    await page.evaluate(()=>{
      const g=state.groups[0];g.quantity={unit:'mL',value:0.25,missing:'exclude',mode:'default'};
      const anno=ruleById('r-newest').anno;
      Object.assign(anno,{next:'date',nextScope:'groupAny',nextBasis:'future'});
      addEntry(35,45,{gid:g.gid});save();
    });
    assert.deepEqual(calls,[],'Opening the app, settings and logging are offline');
    await tap('check');assert.match(await status(),/No public release/);
    response='offline';await tap('check');assert.match(await status(),/Offline/);
    response='current';await tap('check');assert.match(await status(),/No newer/);
    advisory={installedVersion:'2026.12.30.4',publishedVersion:'2026.12.30.4',sourceVersion:'2027.01.02.1'};
    await tap('check');
    assert.match(await status(),/Latest GitHub release · v2026.12.30.4/);
    assert.match(await status(),/main is v2027.01.02.1/);
    assert.match(await status(),/Jabbity Android release workflow/);
    assert.ok(await page.isHidden('#update-download'));
    response='empty';await tap('check');assert.match(await status(),/No public release/);
    assert.ok(await page.isHidden('#update-download'));
    advisory={sourceVersion:'not a version'};response='current';await tap('check');
    assert.doesNotMatch(await status(),/not a version|main is/);
    advisory={};
    response='available';await tap('check');assert.match(await status(),/v2027.02.03.10/);
    badFile=true;await tap('download');assert.match(await status(),/APK mismatch/);
    assert.equal(await page.isHidden('#update-install'),true);
    badFile=false;
    await page.evaluate(()=>{window.realPrepare=window.prepareUpdateData;window.prepareUpdateData=()=>{throw Error('Failed validation');};});
    await tap('download');assert.match(await status(),/Failed validation/);
    assert.match(await status(),/APK verified/);
    assert.equal(await page.innerText('#update-install'),'Continue without backup');
    assert.equal(await page.isEnabled('#update-install'),true);
    await confirm(false,/Continue without backup/);
    assert.equal(calls.filter(c=>c.key==='install').length,0);
    // A normal portable backup export is still offered when the local copy
    // cannot be prepared; saving it is not a prerequisite for installing.
    await tap('save');
    assert.match(await status(),/File export requested/);
    assert.equal(os.shared.length,1);
    await confirm(true,/Continue without backup/);
    assert.match(await status(),/permission/);
    await tap('permission');permission=true;
    await confirm(true,/Continue without backup/);
    assert.match(await status(),/Finish in/);
    assert.equal(await page.evaluate(()=>state.events.length),1);
    await tap('discard');
    await page.evaluate(()=>{window.prepareUpdateData=window.realPrepare;});
    await tap('check');await tap('download');
    assert.match(await status(),/local safety copy is ready/);
    assert.equal(await page.evaluate(()=>updateDataStatus().records),1);
    assert.deepEqual(await page.evaluate(()=>{const a=readUpdateCopy().log.rules.find(r=>r.rid==='r-newest').anno;return [a.next,a.nextScope,a.nextBasis];}),['date','groupAny','future']);
    // A change during the confirmation does not strand the updater.
    await page.locator('#update-install').tap();
    assert.equal(await page.innerText('#confirm-yes'),'Continue');
    await page.evaluate(()=>{addEntry(52,36,{gid:state.groups[0].gid});save();});
    await page.locator('#confirm-yes').tap();
    await page.waitForFunction(()=>!document.getElementById('confirm-overlay').hidden &&
      document.getElementById('confirm-yes').textContent==='Continue without backup');
    assert.match(await page.innerText('#confirm-text'),/records changed/);
    await page.locator('#confirm-yes').tap();await idle();
    assert.match(await status(),/Finish in/);
    await tap('discard');
    preview=true;
    await tap('check');
    await tap('download');
    assert.match(await status(),/empty log/);
    assert.equal(await page.isEnabled('#update-install'),true);
    await page.locator('#update-install').tap();
    assert.match(await page.innerText('#confirm-text'),/will not transfer automatically/);
    await page.locator('#confirm-no').tap();await idle();
    await tap('save');
    assert.equal(await page.isEnabled('#update-install'),true);
    await page.evaluate(()=>{addEntry(55,37,{gid:state.groups[0].gid});save();});
    await confirm(false,/Continue without backup/);
    await tap('save');
    if (process.env.JABBITY_LAYOUT) await page.screenshot({path:process.env.JABBITY_LAYOUT});
    await confirm(true,/I have the backup/);
    assert.match(await status(),/signed app/);
    assert.equal(await page.evaluate(()=>readUpdateCopy().log.events.length),3);
    // Exercise the real write/read-back failure, not just a mocked prepare.
    await tap('discard');preview=false;
    const logBefore=await page.evaluate(()=>{
      window.originalSetItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key===UPDATE_COPY_KEY) throw new DOMException('full','QuotaExceededError');
        return window.originalSetItem.call(this,key,value);
      };
      return localStorage.getItem(STORE_KEY);
    });
    await tap('check');await tap('download');
    assert.match(await status(),/not be verified/);
    assert.equal(await page.isEnabled('#update-install'),true);
    await confirm(true,/Continue without backup/);
    assert.match(await status(),/Finish in/);
    await page.evaluate(()=>{Storage.prototype.setItem=window.originalSetItem;});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(STORE_KEY)).events.length),
      JSON.parse(logBefore).events.length);
    // A damaged optional recovery copy must not hide a valid primary log
    // at startup or stop the user recording after an in-place update.
    const beforeBadCopy=await page.evaluate(()=>state.events.length);
    for (const corrupt of ['{broken JSON','{"info":{"savedAt":"old"},"log":{"schema":999}}']) {
      await page.evaluate(raw=>localStorage.setItem(UPDATE_COPY_KEY,raw),corrupt);
      await page.reload();
      await page.waitForFunction(()=>typeof openReminders==='function');
      assert.deepEqual(await page.evaluate(()=>[updateDataStatus()?.status,storeRefused(),state.events.length]),['failed',false,beforeBadCopy]);
      assert.match(await page.evaluate(()=>updateDataStatus().message),/Primary log validated/);
      assert.equal(await page.evaluate(()=>save({transactional:true})),true);
      assert.equal(await page.evaluate(()=>localStorage.getItem(UPDATE_COPY_KEY)),corrupt);
    }
    assert.equal(await page.evaluate(()=>prepareUpdateData().status),'prepared');
    assert.equal(await page.evaluate(()=>readUpdateCopy().log.events.length),beforeBadCopy);
    for (const {key,options} of calls) {
      const expected=key==='check'||key==='discard'?{}:{version:release.version,schema:16};
      assert.deepEqual(options,expected);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS offline startup, APK integrity, optional backups, export fallback, cancellation, permission, stale backups and preview transfer');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
