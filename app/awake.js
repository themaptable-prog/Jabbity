// Local clock preferences belong to this profile. Existing schedules are never retimed.
'use strict';
const AwakeHours=(()=>{
  const key='awake.v1',defaults={start:'07:00',end:'22:00'};
  const minute=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):NaN;
  const pad=n=>String(n).padStart(2,'0');
  const clock=n=>pad(Math.floor(n/60))+':'+pad(n%60);
  const valid=({start,end})=>Number.isFinite(minute(start)+minute(end))&&start!==end;
  function read(){
    try{const t=JSON.parse(Vault.storage.getItem(key));if(valid(t))return t;}catch{}
    return defaults;
  }
  function set(t){
    if(!valid(t))return false;
    try{Vault.storage.setItem(key,JSON.stringify(t));return true;}catch{return false;}
  }
  function list(gap,window=read()){
    if(!valid(window)||!Number.isInteger(gap)||gap<1||gap>23)return [];
    const start=minute(window.start),width=(minute(window.end)-start+1440)%1440;
    const result=[];
    for(let n=0;n<width;n+=gap*60)result.push(clock((start+n)%1440));
    return result;
  }
  function warning(times){
    const {start,end}=read();
    const outside=times.filter(t=>Number.isFinite(minute(t))&&!(start<end?t>=start&&t<end:t>=start||t<end));
    return outside.length?'Outside awake hours ('+start+'–'+end+') · '+[...new Set(outside)].slice(0,4).join(', ')+'. These times will still alert.':'';
  }
  function preview(source,sc){
    if(!sc)return '';
    const rows=collectReminderTimes({...source,schedule:{...sc,pausedAt:null}},new Date().toISOString(),24,0).upcoming;
    return warning([sc.startAt,...rows.map(r=>r.when)].filter(Boolean).map(t=>toLocalInput(t).slice(11,16)));
  }
  function next(time,now=new Date()){
    if(!Number.isFinite(minute(time)))return null;
    const d=new Date(now);d.setHours(12,0,0,0);
    for(let i=0;i<2;i++){
      const stamp=toLocalInput(d.toISOString()).slice(0,10)+'T'+time;
      const iso=fromLocalInput(stamp);
      if(iso&&Date.parse(iso)>+now)return toLocalInput(iso).slice(0,16)===stamp?iso:null;
      d.setDate(d.getDate()+1);
    }
    return null;
  }
  return {read,set,list,warning,preview,next};
})();
