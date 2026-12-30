// Only bundled into the native webview. No remote URLs or web server are needed.
import { Capacitor, SystemBars, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';

const key = 'jabbity.v1';
const eraseFlag = 'jabbity.erase-pending';
const directory = Directory.Data;
const utf = { directory, encoding: Encoding.UTF8 };
const files = ['jabbity-a.json','jabbity-b.json'];
const platform = Capacitor.getPlatform();
const mirror = {seq:0, text:null, writing:Promise.resolve(), healthy:true};
const status = message => {
  document.getElementById('device-copy').textContent = message;
};
function problem() {
  mirror.healthy = false;
  status('Private recovery copy unavailable. Save a separate file before closing Jabbity.');
  document.getElementById('device-copy').classList.add('device-copy-error');
}
async function cleanExports() {
  try { await Filesystem.rmdir({directory:Directory.Cache, path:'exports', recursive:true}); }
  catch (err) { /* An empty cache has nothing to clean up. */ }
}
async function wipe() {
  const listing = await Filesystem.readdir({directory,path:''});
  for (const {name} of listing.files) if (files.includes(name)) await Filesystem.deleteFile({directory,path:name});
  await cleanExports();
  localStorage.removeItem(eraseFlag);
  mirror.seq = 0;
  mirror.text = null;
}
async function recover() {
  if (localStorage.getItem(eraseFlag)) await wipe();
  const existing = localStorage.getItem(key);
  const {files:listing} = await Filesystem.readdir({directory,path:''});
  const copies = listing.filter(f=>files.includes(f.name));
  let last = null;
  for (const file of copies) {
    try {
      const {data} = await Filesystem.readFile({...utf,path:file.name});
      const row = JSON.parse(data);
      if (Number.isSafeInteger(row.seq) && row.seq>0 && row.log?.schema && Array.isArray(row.log.events) &&
          (!last || row.seq>last.seq)) last=row;
    } catch (err) { /* A partial write must not destroy the other generation. */ }
  }
  if (!last && copies.length && existing===null) throw Error('Recovery unavailable');
  if (!last) return;
  mirror.seq = last.seq;
  mirror.text = JSON.stringify(last.log);
  // A valid existing primary always takes precedence. The normal schema checks run next.
  if (existing === null) {
    localStorage.setItem(key,mirror.text);
    document.getElementById('device-recovered').hidden=false;
  }
}
function saveCopy() {
  if(document.documentElement.dataset.space==='private')return;
  const text = localStorage.getItem(key);
  if (!text) return;
  mirror.writing = mirror.writing.then(async () => {
    // Skip superseded writes. Never replace the last verified copy on failure.
    if (text!==localStorage.getItem(key) || localStorage.getItem(eraseFlag)) return;
    if (text !== mirror.text) {
      const seq = mirror.seq+1;
      const path = files[seq%2];
      const data = '{"seq":'+seq+',"log":'+text+'}';
      await Filesystem.writeFile({...utf,path,data});
      const check = await Filesystem.readFile({...utf,path});
      if (check.data !== data) throw Error('Could not verify file');
      mirror.text = text;
      mirror.seq=seq;
    }
    mirror.healthy=true;
    document.getElementById('device-copy').classList.remove('device-copy-error');
    status('Private recovery copy verified on this device. Export a file as well before moving or uninstalling the app.');
  }).catch(problem);
}
function eraseCopy() {
  localStorage.setItem(eraseFlag,'1');
  mirror.writing = mirror.writing.then(wipe).then(()=> {
    status('Private copies erased.');
    if (localStorage.getItem(key)) saveCopy();
  }).catch(problem);
}
function asBase64(blob) {
  return new Promise((resolve,reject) => {
    const reader=new FileReader();
    reader.onerror=()=>reject(reader.error);
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(blob);
  });
}
async function shareFiles(items) {
  const urls=[];
  const batch=Date.now().toString(36);
  for (const {blob,name} of items) {
    if (!/^[a-zA-Z0-9_.-]+$/.test(name)) throw Error('Invalid filename');
    const {uri}=await Filesystem.writeFile({
      directory:Directory.Cache, path:'exports/'+batch+'/'+name,
      data:await asBase64(blob), recursive:true
    });
    urls.push(uri);
  }
  try {
    await Share.share({files:urls,dialogTitle:'Save or share your Jabbity export'});
    return true;
  } catch (err) {
    if (/cancel|dismiss/i.test(err.message)) return false;
    throw err;
  }
}
function updateBars() {
  const style = getComputedStyle(document.documentElement).colorScheme==='dark'?'DARK':'LIGHT';
  SystemBars.setStyle({style}).catch(()=>{});
}
async function start() {
  if (Capacitor.isNativePlatform()) {
    document.documentElement.dataset.platform=platform;
    window.JabbityNative={platform,notifications:LocalNotifications,app:App,widgets:registerPlugin('JabbityWidgets')};
    if (platform==='android') window.JabbityNative.updates=registerPlugin('JabbityUpdate');
    window.jabbityShareFiles=shareFiles;
    window.jabbityShareFile=(blob,name)=>shareFiles([{blob,name}]);
    if(platform==='android'&&Capacitor.isPluginAvailable('JabbitySession')){
      const session=registerPlugin('JabbitySession');
      window.JabbityNative.session=session;
      try{window.JabbityResume=await session.read();}
      catch{window.JabbityResume={failed:true};}
    }
    await cleanExports();
    try { if(!window.JabbityResume?.key)await recover(); }
    catch (err) {
      problem();
      // Do not run the normal empty-install boot if recovery is uncertain.
      if (!localStorage.getItem(key)) throw err;
    }
    window.addEventListener('jabbity:ready',()=>{ if(!storeRefused() && !storageWarned) saveCopy(); },{once:true});
    window.addEventListener('jabbity:saved',saveCopy);
    window.addEventListener('jabbity:cleared',eraseCopy);
    new MutationObserver(updateBars).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    updateBars();
  }
  const script=document.createElement('script');
  script.src='jabbity.js';
  script.onerror=stop;
  document.body.append(script);
}
function stop() {
  const panel=document.createElement('main');
  panel.setAttribute('role','alert');
  panel.textContent='Jabbity could not open your records safely. Keep this installation and its data. Check available storage and try again. ';
  const retry=document.createElement('button');
  retry.className='btn';
  retry.textContent='Try again';
  retry.onclick=()=>location.reload();
  panel.append(retry);
  document.body.replaceChildren(panel);
}
start().catch(stop);
