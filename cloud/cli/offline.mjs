// Only the app shell is served. No configuration, private state or repo files.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {spawn} from 'node:child_process';
import {root,read} from './core.mjs';
import {join} from 'node:path';
const host='127.0.0.1',port=48763,url='http://'+host+':'+port+'/';
const assets=JSON.parse(read('sw.js').match(/^const ASSETS = (\[.*\]);$/m)[1]);
const allow=new Set([...assets,'sw.js']);
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"connect-src 'self' blob: data:; frame-ancestors 'none'; form-action 'none'; object-src 'none'; base-uri 'self'");
  const file=req.url.split('?')[0].slice(1)||'index.html';
  if(req.headers.host!==host+':'+port||!['GET','HEAD'].includes(req.method)||!allow.has(file)){
    res.writeHead(404);res.end();return;
  }
  try{
    const content=readFileSync(join(root,file));
    res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-cache'});res.end(content);
  }catch{res.writeHead(500);res.end();}
});
server.on('error',()=>{console.error('Cannot start the local app. Close the earlier offline session or check port 48763.');process.exitCode=1;});
server.listen(port,host,()=>{
  console.log('Offline Jabbity is available only on this computer.\n'+url);
  console.log('In Settings > Data > People & sharing choose Create offline account. This browser has its own storage. Save an encrypted backup.');
  console.log('Keep this window open. Press Ctrl+C to stop serving the app.');
  if(process.argv[2]!=='--no-browser'){
    const [command,...args]=process.platform==='win32'?[join(process.env.SystemRoot,'System32','rundll32.exe'),'url.dll,FileProtocolHandler',url]:
      process.platform==='darwin'?['open',url]:['xdg-open',url];
    const child=spawn(command,args,{stdio:'ignore',windowsHide:true});
    child.on('error',()=>console.log('Open the printed address in your browser.'));child.unref();
  }
});
