'use strict';
// Only store a local link to the existing response. History remains authoritative.
const RecentReplies=(()=>{
  const key='quick-replies.v1';
  function read(){
    try {
      const ids=JSON.parse(Vault.storage.getItem(key)||'[]');
      const index=new Map(state.responses.map(r=>[r.id,r]));
      return ids.map(({id,via,activity})=>({r:index.get(id),via,activity})).filter(({r})=>r&&Date.now()-Date.parse(r.changedAt)<86400000);
    } catch {return [];}
  }
  function directUndo(r) {
    if(!canUndoCompletion(r)||appLocked||!storeCurrent()||histSnap!==snapNow()||
       Vault.db?.grants.some(x=>x.respond&&!x.revoked&&x.gid===r.gid&&x.person===Vault.who.id))
      return toast('Another change was saved. Review the record instead.',{label:'Review',fn:()=>review(r)});
    if(applyHistory(histPast,histFuture)){
      latestCompletionUndo=null;
      window.refreshCare?.();window.refreshReminders?.(true);
      toast('Completion undone · Reminder reopened');
    }else toast('Could not undo. Check History.');
  }
  function review(r){
    if(appLocked)return;
    if(!state.responses.includes(r))return toast('This reply has changed. Check History.');
    if(read().some(x=>x.r===r&&x.activity)&&r.kind==='actioned'&&r.eid&&state.events.some(v=>v.eid===r.eid)&&!classicLayout)return RecordSheet.edit(r.eid);
    openReminders({mode:'history',responseId:r.id,gid:r.gid});
  }
  function remember(r,via,activity=true){
    if(!r)return;
    try{Vault.storage.setItem(key,JSON.stringify([{id:r.id,via,activity},...read().filter(x=>x.r!==r).map(x=>({id:x.r.id,via:x.via,activity:x.activity}))].slice(0,60)));}catch{}
    const label=groupById(r.gid)?.name||r.title;
    const action=r.kind==='snoozed'?'Snoozed':r.kind==='ignored'?'Skipped':!activity?'Reviewed':pendingRecord(r.eid)?'Saved · Site needed':'Saved';
    toast(label+' · '+action,{label:'Review',fn:()=>review(r)});
    if(canUndoCompletion(r)){
      const b=reminderButton('Undo',()=>{$('toast').hidden=true;directUndo(r);},'toast-btn');
      $('toast').append(b);
    }
    window.refreshCare?.();
  }
  return {read,remember,review,directUndo};
})();

// The primary action is only available while this exact reminder is due.
// Editing, shared ownership and a potential duplicate always retain review.
function quickReminderAction(r,host,refresh,compact=false){
  const g=r.g,m=reminderOwner(g),sc=g.schedule;
  if(classicLayout||!m||!isActivityReminder(g)||!['series','countdown'].includes(m.type)||
     !['dose','apply','task'].includes(m.use)||sc.anchor==='rolling'||r.blocked)return null;
  const target=activityTarget(g,r.at),marker=target.mid&&byId(target.mid);
  const opts={when:r.when,mid:target.mid,step:target.step,quantityRule:reminderQuantityRule(m,marker)};
  function eligible(){
    return Date.parse(r.when)<=Date.now()&&!(r.expiry<Date.now())&&
      Vault.storage.getItem('quick')!=='off'&&!storeRefused()&&!storageWarned&&
      !needsQuantityPrompt(m,marker)&&!reminderProblems(g)&&!changedReminderTarget(g,r.at)&&
      !Vault.db?.grants.some(x=>!x.revoked&&x.respond&&x.person===Vault.who.id&&x.gid===m.gid)&&
      !state.events.some(v=>v.gid===m.gid&&Math.abs(Date.parse(v.at)-Date.now())<=900000);
  }
  if(!eligible())return null;
  const snap=histSnap,qty=quantityOf(m,marker);
  const label=({dose:'Taken now',apply:'Applied now',task:'Complete now'})[m.use];
  const button=reminderButton(label+(compact&&qty?' · '+quantityText(qty):''),()=>{
    if(!host.isConnected||host.closest('[hidden]')||appLocked||window.careDirty?.()||$('record-sheet'))return;
    const current=liveReminder(g)?.schedule===sc&&phoneOccurrenceRow(g,r.at,r.when);
    if(!current||current.blocked||snap!==histSnap||!storeCurrent()||!eligible()){
      refresh();toast('Review the current time and amount before recording.');return;
    }
    button.disabled=true;
    if(answerReminder(g,r.at,'actioned',null,opts)){
      RecentReplies.remember(latestReminderResponse(g,r.at),'Quick');
      refresh();
    }else button.disabled=false;
  },'primary quick-now');
  return button;
}
