const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
async function run(engine){
 const platform=engine===chromium?'android':'ios';
 const b=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const p=await b.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6500);
  await p.addInitScript(platform=>{
    const hooks=window.hooks={};
    localStorage.setItem('jabbity.widgets.enabled','1');
    window.JabbityNative={platform,widgets:{
      publish:async({snapshot})=>{window.snap=JSON.parse(snapshot);},
      consumeRoute:async()=>({}),addListener:async(n,f)=>{hooks[n]=f;}
    },app:{addListener:async()=>{},getLaunchUrl:async()=>({})}};
  },platform);
  await p.goto(process.env.TEST_URL);await p.locator('.care-body').tap();
  await p.evaluate(()=>{setSide('back');state.groups[0].notes='Not for widget';addEntry(52,37);save();renderAll();});
  await p.waitForFunction(()=>window.snap?.viewSide==='back'&&snap.capture);
  const before=await p.evaluate(()=>snap.capture);
  await p.evaluate(()=>{viewOf(side).s=2;applyView();});
  await p.waitForFunction(prev=>snap.capture!==prev,before);
  await p.locator('.care-nav button').first().tap();
  const data=await p.evaluate(()=>window.snap);assert.ok(data.capture.startsWith('iVBOR'));
  assert.ok(!JSON.stringify(data).includes('Not for widget'));
  await p.evaluate(()=>hooks.widgetOpened({route:'body:back'}));assert.deepEqual(await p.evaluate(()=>[side,state.events.length,views.body.hidden]),['back',1,false]);
  assert.deepEqual(errors,[]);console.log('PASS',platform,'last body viewport, zoom, side, notes exclusion and read-only opening');
 }finally{await b.close();}
}
(async()=>{for(const e of [chromium,webkit])await run(e);})().catch(e=>{console.error(e);process.exitCode=1;});
