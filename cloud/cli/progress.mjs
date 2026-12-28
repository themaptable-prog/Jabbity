// Only fixed task labels and counts enter the shareable progress record.
import {Halt} from './core.mjs';
export const names=Object.freeze({
 PROFILE:'Checking saved Cloudflare login',LOGIN:'Waiting for browser approval',DNS:'Checking DNS read access',CLI:'CLI safety tests',TOOLS:'Installing dependencies',BUILD:'Building the web app',BROWSERS:'Downloading test browsers',
 TEST:'Application tests',LOCALSQL:'Local database migrations',BUNDLE:'Worker dry run',SIM:'Local Worker checks',
 CONNECT:'Finding the Cloudflare account',INSPECT:'Checking Cloudflare resources',CREATE:'Creating D1',
 BOOKMARK:'Saving a D1 recovery point',MIGRATE:'Applying migrations',DEPLOY:'Deploying the Worker',
 SECRET:'Configuring the pilot key',HEALTH:'Checking HTTPS readiness',KEY:'Checking the pilot key',
 SMOKE:'Verifying delivery and backup',ROLLBACK:'Rolling back the Worker',WAIT:'Waiting for input'
});
const seconds=ms=>Math.floor(ms/1000);
let notify=()=>{},failed=null;
export function observe(fn){notify=fn;}
export function lastTask(){return failed;}
export async function activity(kind,limit,work,{onTimeout,interval=5000,log=console.log}={}){
  const label=names[kind];
  if(!Object.hasOwn(names,kind))throw new Halt('UNEXPECTED');
  const start=Date.now(),max=seconds(limit);
  let timer,pulse;
  const update=()=>{
    const elapsed=seconds(Date.now()-start);
    log('  '+label+'  |  '+elapsed+'s elapsed  |  limit '+max+'s');
    notify(kind,elapsed,max);
  };
  update();
  try{
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>{
        reject(new Halt('TIMEOUT'));
        try{onTimeout?.();}catch{}
      },limit);
    });
    pulse=setInterval(update,interval);
    const result=await Promise.race([Promise.resolve().then(work),deadline]);
    failed=null;
    log('  Done - '+label+' ('+seconds(Date.now()-start)+'s)');
    return result;
  }catch(err){
    failed={kind,elapsed:seconds(Date.now()-start),max};
    throw err;
  }finally{clearTimeout(timer);clearInterval(pulse);}
}
