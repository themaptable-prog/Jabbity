import {createServer} from 'node:http';
import {readFileSync, readdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const root=process.cwd();
const types={'.js':'application/javascript','.html':'text/html','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png','.css':'text/css'};
let offline=false;
const server=createServer((req,res)=>{
  if (offline) { req.socket.destroy(); return; }
  try {
    const route=new URL(req.url,'http://localhost').pathname;
    const path=resolve(root,'.'+route+(route.endsWith('/')?'index.html':''));
    if (!path.startsWith(root+sep)) throw Error('Path');
    const file=readFileSync(path);
    res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-cache'});
    res.end(file);
  } catch {res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const env={...process.env,TEST_URL:'http://127.0.0.1:'+server.address().port+'/',CHROMIUM_PATH:process.env.CHROMIUM_PATH||chromium.executablePath()};
const tests=process.argv.length>2?process.argv.slice(2):readdirSync('tests').filter(f=>f.endsWith('.cjs')).sort().map(f=>'tests/'+f);
try {
  for (const [index,file] of tests.entries()) {
    const tag='['+(index+1)+'/'+tests.length+'] '+file;
    const start=Date.now(),elapsed=()=>Math.floor((Date.now()-start)/1000);
    console.log('Running '+tag+' (limit 180s)');
    const pulse=setInterval(()=>console.log('Testing '+tag+'  '+elapsed()+'s elapsed'),10000);
    const exit=await new Promise(done=>{
      const child=spawn(process.execPath,[file],{env:file.includes('care-')?env:{...env,TEST_URL:env.TEST_URL+'?layout=classic'},stdio:['inherit','inherit','inherit','ipc'],timeout:180000});
      child.on('message',request=>{
        offline=request.offline===true;
        child.send({offline});
      });
      child.once('error',()=>done(1));
      child.once('exit',code=>done(code??1));
    });
    clearInterval(pulse);
    offline=false;
    if(exit!==0){
      console.error('FAILED '+tag+' after '+elapsed()+'s');
      process.exitCode=1;
      if(process.env.JABBITY_CLI_TESTS==='1')break;
    }else console.log('Passed '+tag+' in '+elapsed()+'s');
  }
} finally {server.close();server.closeAllConnections();}
