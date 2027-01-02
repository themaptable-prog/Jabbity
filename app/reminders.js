// Device permission belongs to this installation. It is never imported with the record history.
'use strict';
(() => {
  const device = window.JabbityNative;
  const api = device?.notifications;
  const android = device?.platform === 'android';
  const key = 'jabbity.alerts.v1';
  const replyKey = key+'.replies';
  const actionTypeId = 'jabbity.reply.v1'; // retain actions for older delivered alerts
  const actionTypes = {
    series:['Complete','Snooze','Skip'], circuit:['Complete site','Snooze','Skip site'],
    countdown:['Complete step','Snooze','Skip'], tally:['Record amount','Snooze','Skip'],
    review:['Mark reviewed','Snooze','Skip'], amount:['Enter amount','Snooze','Skip'],
    open:['Review reminder'],shared:['Report done','Snooze','Skip'],sharedInput:['Review','Snooze','Skip'],
    sharedOnly:['Report done','More options','Skip'],sharedReview:['Review','Skip'],
    update:['View changes'],report:['Review reports'],test:['Alert settings','Test again'],
    taken:['Taken now','Snooze','Skip'],onTime:['Taken on time','Snooze','Skip'],
    appliedTime:['Applied on time','Snooze','Skip'],check:['Review & save','Snooze','Skip']
  };
  Object.assign(actionTypes,{dose:['Take dose','Snooze','Skip'],apply:['Applied','Snooze','Skip'],observe:['Record','Snooze','Skip'],task:['Complete','Snooze','Skip']});
  const keysFor={open:['open'],update:['open'],report:['open'],test:['open','snooze'],
    sharedInput:['open','snooze','skip'],sharedOnly:['complete','open','skip'],sharedReview:['open','skip']};
  const typeId=kind=>'jabbity.reply.v2.'+kind;
  const replies = new Map([['complete','actioned'],['snooze','snoozed'],['skip','ignored']]);
  const routes = [];
  const testId = 2147483646;
  const size = 60;
  const panel = $('alert-mount');
  let enabled = false, detailed = true, muted = new Set(), permission = '', exact = false;
  let pending = [], error = '', working = false, again = false, force = false, testAt = 0, boundaryShared=false;
  let registration, prevList = '', lastSignature = '', timer, resending=false, refreshAfterResend=false;
  let followOS=false,accepted={},replyFailure=false;
  try {
    const prefs = JSON.parse(Vault.storage.getItem(key) || '{}');
    enabled = prefs.enabled === true;
    followOS=prefs.enabled===undefined;
    accepted=prefs.accepted||{};
    detailed=prefs.details!==false;
    muted = new Set(Array.isArray(prefs.muted) ? prefs.muted : []);
  } catch (_) { /* The store itself reports storage failures. Never opt in on error. */ }

  async function registerReplies() {
    const make=(id,labels,keys=['complete','snooze','skip'])=>({id,actions:labels.map((title,i)=>({
      id:keys[i],title,foreground:true,requiresAuthentication:true
    }))});
    registration ||= Promise.resolve().then(()=>api.registerActionTypes({types:[
      make(actionTypeId,actionTypes.series),
      ...Object.entries(actionTypes).map(([kind,labels])=>make(typeId(kind),labels,keysFor[kind]))
    ]})).then(()=>true,()=>false);
    const ok=await registration;
    replyFailure=!ok;
    if(!ok)registration=null;
    return ok;
  }
  function replyTarget(g,row) {
    if (row.blocked || reminderProblems(g)) return null;
    const owner=reminderOwner(g), activity=isActivityReminder(g), sc=g.schedule;
    const t=activity ? activityTarget(g,row.at) : {mid:g.mid,eid:g.eid};
    const marker=t.mid && byId(t.mid);
    if (!owner || (t.mid && (!marker || marker.archived || marker.gid!==g.gid))) return null;
    if (t.eid && !state.events.some(e=>e.eid===t.eid && e.gid===g.gid && (!t.mid || e.mid===t.mid))) return null;
    if (activity && owner.type==='circuit' && (!marker || nextInSet(owner)?.id!==t.mid ||
        t.lap!==(owner.loopsDone || 0)+1 || t.pos!==owner.rotation.order.indexOf(t.mid)+1)) return null;
    if (activity && owner.type==='countdown' && t.step!==courseProgress(owner)+1) return null;
    if (activity && owner.type==='tally' && (!marker ||
        t.mid!==sc.targetMid || t.unit!==tallyUnit(owner) ||
        (sc.amountMode!=='ask' && (!Number.isInteger(t.amount) || t.amount<1 || t.amount>TALLY_MAX)))) return null;
    const quantityRule=activity && reminderQuantityRule(owner,marker);
    const identity=JSON.stringify([g.gid,owner.type,owner.created,g.rid,g.mid,g.eid,sc.sid,activity,
      row.at,row.when,latestReminderResponse(g,row.at)?.id,t.mid,t.eid,t.step,t.lap,t.pos,t.amount,t.unit,
      marker?.side,marker?.x,marker?.y,quantityRule]);
    return {identity,ask:activity && (needsQuantityPrompt(owner,marker) || (owner.type==='tally' && sc.amountMode==='ask')),
      options:{when:row.when,mid:t.mid,step:t.step,amount:t.amount,quantityRule}};
  }
  let planningFor=null;
  function savedReplies(person=planningFor) {
    try {
      const rows=JSON.parse(person?Vault.stored(person.id,replyKey):Vault.storage.getItem(replyKey));
      if (Array.isArray(rows)) return rows.filter(r=>r && /^[0-9a-f]{32}$/.test(r.token) && Number.isSafeInteger(r.when));
    } catch (_) { /* Without a verified link, open the agenda. */ }
    return [];
  }
  function savedKey(r) {
    if (typeof r.key==='string') return r.key;
    // The previous version's private reply records contain the original
    // identifiers in the identity tuple. Continue accepting a safe old reply.
    try {
      const [gid,,,rid,,,sid,,at]=JSON.parse(r.identity);
      return JSON.stringify([gid,rid||null,sid||null,at]);
    } catch (_) {return null;}
  }
  function occurrenceRoute(g,row) {
    return {gid:g.gid,sourceId:g.rid||'primary',when:Date.parse(row.when),
      mode:Date.parse(row.when)<=Date.now()?'due':'upcoming',manageAt:row.at};
  }
  function localSignature(g,row,target,description) {
    return JSON.stringify([target?.identity||null,description.title,description.body]);
  }
  function usedIds(old) {
    const used=new Map();
    for (const r of old) if (Number.isInteger(r.id) && r.id>0 && savedKey(r)) used.set(r.id,(Vault.who?Vault.who.id+"|":"")+savedKey(r));
    return used;
  }
  function makeOccurrenceAlert(g,row,old,used,canReply,immediate=false) {
    const key=phoneOccurrenceKey(g,row), when=Date.parse(row.when);
    const target=replyTarget(g,row), description=phoneAlertDescription(g,row);
    const signature=localSignature(g,row,target,description);
    const person=planningFor||Vault.who;
    const unique=person ? person.id+'|'+key : key;
    const id=old.find(r=>savedKey(r)===key && Number.isInteger(r.id) && r.id>0 && r.id%32===0 && used.get(r.id)===unique)?.id || phoneNotificationId(unique,used);
    used.set(id,unique);
    const pref=(planningFor?Vault.stored(planningFor.id,'replyMode'):Vault.storage.getItem('replyMode'))||'now';
    const kept=old.find(r=>savedKey(r)===key && r.when===when && r.signature===signature && r.pref===pref);
    const token=kept?.token || Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    let kind=!target||!detailed?'open':target.ask?'amount':description.kind;
    if(kind!=='open'&&kind!=='amount'&&isActivityReminder(g)){
      if(pref==='ask')kind='check';
      else if(pref==='scheduled')kind=kind==='dose'?'onTime':kind==='apply'?'appliedTime':'check';
      else if(kind==='dose')kind='taken';
    }
    const body=detailed ? description.body : 'Private reminder · Due '+fmtFull(row.when);
    const alert=notification(id,row.when,body);
    if (immediate) delete alert.schedule; // a redelivery is not a new scheduled occurrence
    if (detailed) alert.title=(person&&Vault.db.people.length>1?person.name+' · ':'')+description.title;
    if (android) {
      alert.largeBody=body;
      alert.group='jabbity.occurrence.'+id;
    } else alert.threadIdentifier='jabbity.occurrence.'+id;
    // The payload exposes no internal group/record IDs. A random local token
    // identifies the exact occurrence, including same-time and open-only alerts.
    alert.extra.token=token;
    alert.extra.detail=detailed;
    if (canReply) alert.actionTypeId=typeId(kind);
    return {alert,entry:{key,id,when,token,identity:target?.identity||null,signature,canReply:!!target && canReply && detailed,pref,issuedAt:immediate?Date.now():kept?.issuedAt}};
  }
  function writeReplies(rows) {
    // Future requests (at most 60) plus a generous set of recent due
    // notifications. Older unresolved times can create a new token on resend.
    const now=Date.now();
    const future=rows.filter(r=>r.when>now);
    const past=rows.filter(r=>r.when<=now).sort((a,b)=>(b.issuedAt??b.when)-(a.issuedAt??a.when)).slice(0,size*4);
    const text=JSON.stringify([...future,...past]);
    if(planningFor)Vault.writeProfile(planningFor.id,replyKey,text);
    else Vault.storage.setItem(replyKey,text);
  }
  function withNewReplies(old,items,keepFuture=false) {
    const entries=items.map(item=>item.entry);
    const keys=new Set(entries.map(r=>JSON.stringify([savedKey(r),r.when])));
    return [...old.filter(r=>(keepFuture||r.when<=Date.now())&&!keys.has(JSON.stringify([savedKey(r),r.when]))),...entries];
  }
  function replyRoute({kind,token,when,id}) {
    if (!enabled || id===testId || !token || !Number.isSafeInteger(when) ||
        storeRefused() || storageWarned) return;
    const saved=savedReplies().find(r=>r.when===when && r.token===token && (r.id==null || r.id===id));
    if (!saved) return;
    const address=phoneOccurrenceSource(savedKey(saved));
    if (!address || muted.has(address.g.gid)) return;
    const {g,at}=address;
    const row=phoneOccurrenceRow(g,at,new Date(when).toISOString());
    if (!row) return;
    const route=occurrenceRoute(g,row);
    // Plain taps, open-only notifications, future times and changed targets
    // always navigate to this exact occurrence and never silently log activity.
    if (!kind || !detailed || when>Date.now() || saved.canReply===false) return route;
    const target=replyTarget(g,row);
    if (!target || saved.identity!==target.identity ||
        (saved.signature && saved.signature!==localSignature(g,row,target,phoneAlertDescription(g,row)))) return route;
    if (target.ask && kind==='actioned') return route;
    if(kind==='actioned'&&isActivityReminder(g)){
      const pref=Vault.storage.getItem('replyMode');
      if(pref==='ask'||(saved.pref&&saved.pref!==(pref||'now')))return route;
      const stamp=pref==='scheduled'?missedMedication({...row,g},true)?.at:null;
      if(pref==='scheduled'&&!stamp)return route;
      if(stamp)target.options.activityAt=stamp;
      const time=stamp?Date.parse(stamp):Date.now();
      if(((!classicLayout||g.use==='dose') && state.events.some(v=>v.gid===g.gid&&Math.abs(Date.parse(v.at)-time)<900000)||
        Vault.db?.grants.some(x=>x.respond&&!x.revoked&&x.person===Vault.who.id&&x.gid===g.gid))) return route;
    }
    let to=null;
    if (kind==='snoozed') {
      const delay=nextSnooze(g,row.at);
      if (!delay) return route;
      to=new Date(Date.now()+delay*60000).toISOString();
      const {upcoming}=collectReminderTimes(g,new Date().toISOString(),1,0);
      if (upcoming.length && Date.parse(upcoming[0].when)<=Date.parse(to)) {
        toast('Another reminder comes first. Review the delay in Jabbity.');
        return route;
      }
    }
    if (!answerReminder(g,row.at,kind,to,target.options)) return route;
    // Undo can reopen a due time. A consumed notification must never answer
    // it again; a deliberate resend creates a fresh token.
    try { Vault.storage.setItem(replyKey,JSON.stringify(savedReplies().filter(r=>r.token!==token))); }
    catch (_) { /* The saved response still guards the occurrence. */ }
    const response=latestReminderResponse(g,row.at);
    RecentReplies.remember(response,"Phone",isActivityReminder(g));
    if (response?.review || (isActivityReminder(g) && response?.eid && pendingRecord(response.eid))) return {gid:g.gid,mode:'review',responseId:response.id};
    return to ? {gid:g.gid,sourceId:g.rid||'primary',when:Date.parse(to),mode:'upcoming'} : {gid:g.gid,mode:'history',responseId:response?.id};
  }
  function routeWhenReady() {
    while (routes.length && !$('people-panel')?.open && !appLocked && !window.reminderEditing?.() &&
        !recordTiming.open() && !document.getElementById('record-sheet') && !window.careDirty?.() && !window.quantityPromptOpen?.() && !window.bodyGroupPickerOpen?.() &&
        !window.updateDialogOpen?.() && $('wt-overlay').hidden &&
        $('modal-overlay').hidden && $('confirm-overlay').hidden) {
      // Do not replace an override being typed with a second phone action.
      // Recheck the queued reply against the live record once editing ends.
      if (!views.reminders.hidden && $('agenda').querySelector(
          ':is(.agenda-controls,.agenda-correct[open]) :is(.reply-quantity,.reply-amount)[data-editing]')) return;
      const route=routes.shift(), {when}=route;
      if(route.notice){
        if(route.id===testId){
          openReminders({alerts:true});
          if(route.action==='snooze'&&enabled&&!test.disabled&&permission==='granted')testAlert();
          continue;
        }
        if(Vault.db){
          const actionable=enabled&&detailed&&route.notice.startsWith('shared-')&&sharedIsLive(route.notice);
          window.showSharing?.(route.notice,actionable?route.action:'open');
        }
        continue;
      }
      const other=route.token&&Profiles.watching().find(p=>savedReplies(p).some(r=>r.token===route.token&&r.id===route.id&&r.when===route.when));
      if(other&&Vault.who?.child){window.carePeople();return;}
      if(other){
        sessionStorage.setItem('jabbity.reply.transfer',JSON.stringify({...route,until:Date.now()+30000}));
        Vault.switchTo(other.id).catch(()=>{sessionStorage.removeItem('jabbity.reply.transfer');toast('Save your changes before switching people.');});
        return;
      }
      window.openReminders(replyRoute(route) || {when, mode:when && when<=Date.now()?'due':'upcoming'});
    }
  }
  // Wait even for a foreground notification action. A plain tap only navigates.
  for (const id of ['wt-overlay','modal-overlay','confirm-overlay']) {
    new MutationObserver(routeWhenReady).observe($(id),{attributes:true,attributeFilter:['hidden']});
  }
  if (api) {
    const edits=new MutationObserver(()=>{if(routes.length)routeWhenReady();});
    edits.observe($('agenda'),{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
    edits.observe(views.reminders,{attributes:true,attributeFilter:['hidden']});
  }
  document.addEventListener('close',e=>{if(e.target.id==='people-panel')setTimeout(routeWhenReady,0);},true);
  window.addEventListener('jabbity:unlocked',routeWhenReady);
  window.addEventListener('jabbity:editor-closed',routeWhenReady);
  function elem(tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function button(text, action, cls='') {
    const b = elem('button',text,'btn '+cls);
    b.type = 'button';
    b.addEventListener('click',action);
    return b;
  }
  const dateLabel = iso => new Date(iso).toLocaleString(undefined,{
    weekday:'short', day:'numeric', month:'short', hour:'numeric', minute:'2-digit'
  });
  const top = elem('div',null,'alert-status');
  const title = elem('h3');
  const info = elem('p'), coverage=elem('div');
  coverage.id='alert-coverage';
  let planned=[],confirmed=[];
  function drawCoverage(){
    coverage.replaceChildren();
    if(working||error||permission!=='granted'||Vault.who?.child)return;
    for(const line of confirmed){const p=elem('p');p.textContent=line;coverage.append(p);}
  }
  info.setAttribute('role','status');
  const actions = elem('div',null,'alert-actions');
  const toggle = button('',toggleAlerts,'primary');
  const test = button('Test in 15 seconds',testAlert);
  const timing = button('Allow precise alarms',async () => {
    try { await api.changeExactNotificationSetting(); request(true); }
    catch (_) { fail('Open Alarms & reminders in Android settings, then return here.'); }
  });
  const retry = button('Check again',()=>request(true));
  const prompt = button('Request permission',()=>toggleAlerts(true));
  const detailToggle=statusButton('Show medication, label and amount in phone alerts',detailed,{id:'alert-details',className:'alert-detail-toggle'});
  detailToggle.addEventListener('change',()=>remember(enabled,muted,detailToggle.checked));
  const settingsBridge=android?device?.session:device?.widgets;
  const systemSettings=button('Open notification settings',async()=>{
    try{await settingsBridge.openNotificationSettings();}
    catch{fail(android?'In Android Settings, open Apps → Jabbity → Notifications. Enable alerts, then choose Check again.':'Open Settings → Notifications → Jabbity, allow notifications, then choose Check again.');}
  });
  const sharedToggle=statusButton('Shared reminders',Vault.db?.sharedAlerts!==false,{id:'shared-alerts',className:'alert-detail-toggle'});
  const reviewToggle=statusButton('Shared reports needing review',Vault.db?.reportAlerts!==false,{id:'report-alerts',className:'alert-detail-toggle'});
  const updatesToggle=statusButton('Routine sharing updates',!!Vault.db?.changeNotice,{id:'change-alerts',className:'alert-detail-toggle'});
  for(const [control,field] of [[sharedToggle,'sharedAlerts'],[reviewToggle,'reportAlerts'],[updatesToggle,'changeNotice']]){
    control.onchange=()=>{
      try{Vault.commit(d=>{d[field]=control.checked;});request(true);}
      catch{control.checked=!control.checked;fail('Unable to save sharing alert settings.');}
    };
  }
  const decision=elem('div',null,'alert-decision');
  const explanation=elem('p');
  const keepOff=button('Keep off',()=>{
    const setup=hintState();
    if(!setup?.[3])return;
    remember(enabled,muted,detailed,{...accepted,[setup[3]]:true});
  });
  decision.append(explanation,keepOff);
  const detailNote=elem('p','Detailed alerts may be visible on your lock screen. Hide details for private reminders. Notes are never included.','hint');
  const result = elem('p',null,'alert-result');
  result.setAttribute('role','status');
  const warning = elem('p',null,'alert-error');
  warning.setAttribute('role','alert');
  actions.append(toggle,prompt,systemSettings,test,timing,retry);
  top.append(title,info,coverage,actions,detailToggle,detailNote,sharedToggle,reviewToggle,updatesToggle,decision,result,warning);
  const list = elem('div',null,'alert-list');
  const note = elem('p',api
    ? 'Each occurrence has its own notification and reply. Expand it for actions. Changed targets or amounts needing entry open the exact reminder in Jabbity. In Due, open a time and choose Resend notification if you dismissed it. Reopen Jabbity to refresh up to 60 upcoming notifications. Phone settings can delay or silence delivery.'
    : 'For alerts with the app closed, use the Android or iPhone app. Calendar exports are static copies of up to 30 upcoming times. Replacing or pausing a schedule here will not update your calendar. Remove old copies before importing again.','hint');
  panel.append(top,list,note);
  // Offer the relevant next step without asking the OS for permission just
  // because a reminder was saved. The existing controls own all permission
  // requests, including the separate Android precise-alarm setting.
  const hint=$('alert-hint'), options=$('alert-options');
  const reason=elem('span'), action=elem('strong');
  function hintState() {
    if (!enabled) return accepted.off?null:['Phone alerts off','Set up',toggle,'off','No reminder notifications will appear for this profile.'];
    if (error) return ['Check phone alerts','Review',retry];
    if (!permission) return null;
    if (permission!=='granted') return accepted.permission?null:['Alerts blocked','Review',!prompt.hidden?prompt:!systemSettings.hidden?systemSettings:retry,'permission','The phone is blocking notifications. You can still use the agenda.'];
    if (android && !exact && !accepted.timing) return ['Precise alarms off','Set up',timing,'timing','Android may deliver reminders late.'];
    if (!detailed&&!accepted.details) return ['Alert details hidden','Review',detailToggle,'details','Hide medication details and use review-only notifications.'];
    if (hasShared() && Vault.db.sharedAlerts===false&&!accepted.shared) return ['Shared reminders off','Review',sharedToggle,'shared','Shared reminders will stay in People and sharing.'];
    if (hasReview()&&Vault.db.reportAlerts===false&&!accepted.reports) return ['Report alerts off','Review',reviewToggle,'reports','Reports needing review will remain in Activity.'];
    if(replyFailure)return ['Reply buttons unavailable','Retry',retry];
    return null;
  }
  function hasShared(){
    return !!Vault.db&&!Vault.who?.child&&Vault.db.inbox.some(i=>!i.view.closed&&i.view.turns?.some(t=>!reported(i,t)));
  }
  function drawHint() {
    if (!api) return;
    const setup=hintState();
    const now=new Date().toISOString();
    hint.hidden=!setup || (!views.reminders.hidden && (options.hidden || options.open)) ||
      !hasShared()&&!hasReview()&&!reminderSources().some(g=>(!enabled || !muted.has(g.gid)) && (nextDue(g,now) || currentDue(g,now)));
    if (hint.hidden) return;
    if (reason.textContent!==setup[0]) reason.textContent=setup[0];
    if (action.textContent!==setup[1]) action.textContent=setup[1];
  }
  if (api) {
    hint.append(reason,action);
    hint.addEventListener('click',()=>{
      const setup=hintState();
      if (!setup || appLocked || window.reminderEditing?.()) return;
      // Keep any amounts, dates and filters a user already entered in the agenda.
      if (views.reminders.hidden) window.openReminders({alerts:true});
      else options.open=true;
      $('app-main').scrollTop=0;
      const target=setup[2].disabled ? options.querySelector('summary') : setup[2];
      target.focus();
      target.scrollIntoView({block:'center'});
      document.querySelectorAll('.alert-focus').forEach(n=>n.classList.remove('alert-focus'));
      target.classList.add('alert-focus');
      clearTimeout(target.focusTimer);
      target.focusTimer=setTimeout(()=>target.classList.remove('alert-focus'),6000);
    });
    const watch=new MutationObserver(drawHint);
    watch.observe(options,{attributes:true,attributeFilter:['hidden','open']});
    watch.observe(views.reminders,{attributes:true,attributeFilter:['hidden']});
  }
  function draw() {
    sharedToggle.hidden=reviewToggle.hidden=updatesToggle.hidden=!api||!Vault.db||!!Vault.who?.child;
    reviewToggle.checked=Vault.db?.reportAlerts!==false;
    sharedToggle.checked=Vault.db?.sharedAlerts!==false;updatesToggle.checked=!!Vault.db?.changeNotice;
    decision.hidden=true;
    if (!api) {
      title.textContent='In-app reminders';
      info.textContent='Use Schedules to save upcoming times to your calendar. This browser cannot schedule background alerts.';
      actions.hidden=detailToggle.hidden=detailNote.hidden=true;
    } else {
      title.textContent=error ? 'Check your reminders' : !enabled ? 'Phone alerts are off'
        : working ? 'Checking alerts…' : permission !== 'granted' ? 'Notifications blocked' : 'Phone alerts are on';
      info.textContent=!enabled ? 'Enable phone alerts for reminders.'+
          (android && !exact ? ' Then allow precise alarms for more reliable timing.' : '')+
          ' You can mute individual medications below.'
        : permission !== 'granted' ? permission.startsWith('prompt') ?
          'Request permission and allow notifications for Jabbity.' :
          'Allow notifications for Jabbity in phone settings, then choose Check again.'
        : (pending.length ? pending.length+' notifications queued. Next at '+dateLabel(pending[0])+'. '+(pending.length===size?'Reopen before '+dateLabel(pending[pending.length-1])+'. ':'') : 'No future alerts confirmed. ')
          + (android ? (exact ? 'Precise alarms allowed.' : 'Android may delay these alerts. Allow precise alarms to improve timing.') : '');
      drawCoverage();
      toggle.textContent=enabled?'Turn off alerts':'Enable phone alerts';
      test.hidden=!enabled || permission!=='granted';
      timing.hidden=test.hidden || !android || exact;
      prompt.hidden=!enabled || !permission.startsWith('prompt');
      retry.hidden=!error && !enabled;
      systemSettings.hidden=!enabled||!settingsBridge?.openNotificationSettings||permission!=='denied';
      const setup=hintState();
      decision.hidden=!setup?.[3];
      if(!decision.hidden){
        const after=actions.contains(setup[2])?actions:setup[2]===detailToggle?detailNote:setup[2];
        if(after.nextElementSibling!==decision)after.after(decision);
        explanation.textContent=setup[4];
        keepOff.textContent=setup[3]==='timing'?'Allow less precise timing':setup[3]==='details'?'Keep details hidden':setup[3]==='shared'?'Keep shared reminders off':setup[3]==='reports'?'Keep report alerts off':'Keep phone alerts off';
      }
      sharedToggle.disabled=reviewToggle.disabled=updatesToggle.disabled=working||resending;
      // Highlight the next setup step instead of highlighting Turn off alerts.
      const primary=(actions.contains(setup?.[2]||null)?setup[2]:null) || (test.hidden ? retry : test);
      for (const b of actions.children) {
        b.classList.toggle('primary',b===primary);
        b.disabled=working;
      }
      detailToggle.checked=detailed; detailToggle.disabled=working||resending;
      warning.textContent=error || (replyFailure?'Reply buttons could not be registered. Choose Check again.':'') || (enabled && permission==='granted' && boundaryShared ? 'More reminders share the final queued time than the phone queue can hold. Check Due at that time.' : '');
      result.textContent=testAt>Date.now()?'Test requested for '+fmtClock(testAt)+'. Lock the phone now to check delivery.':'';
      drawHint();
    }
    $('alert-summary').textContent = !api ? 'Browser only' : error ? 'Check alerts' :
      !enabled ? 'Off' : permission !== 'granted' ? 'Blocked' : 'On · '+pending.length+' queued';
    const rows=state.groups.filter(g=>g.schedule || g.followUps?.length);
    const signature=JSON.stringify(rows.map(g=>[g.gid,g.name,muted.has(g.gid)]))+enabled;
    if (signature===prevList) return;
    prevList=signature;
    list.replaceChildren();
    if (!api || !enabled || !rows.length) return;
    list.append(elem('h3','Phone alerts by medication'),elem('p','This setting includes every record and schedule in the medication on this phone.','hint'));
    for (const g of rows) {
      const control=statusButton(g.name,!muted.has(g.gid),{className:'alert-group'});
      control.addEventListener('change',()=>{
        const set=new Set(muted);
        if (control.checked) set.delete(g.gid); else set.add(g.gid);
        remember(true,set);
      });
      list.append(control);
    }
  }
  window.reminderMuted = gid => !!api && enabled && muted.has(gid);
  window.jabbityCalendar = calendar;
  function calendar(g,includeDetails=false) {
    const now=new Date().toISOString();
    const stamp=iso=>iso.replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    const escape=value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&').replace(/[\x00-\x1f\x7f]/g,' ');
    const encoder=new TextEncoder();
    const fold=value=>{
      let result='',size=0;
      for(const ch of value){
        const bytes=encoder.encode(ch).length;
        if(size+bytes>75){result+='\r\n ';size=1;}
        result+=ch;size+=bytes;
      }
      return result;
    };
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Jabbity//Reminders//EN','CALSCALE:GREGORIAN'];
    const slots=collectReminderTimes(g,now,30,0).upcoming;
    if (!slots.length) { draw(); return; }
    const token=Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>n.toString(16)).join('');
    for (const [i,row] of slots.entries()) {
      const at=row.when;
      const info=includeDetails?phoneAlertDescription(g,row):null;
      const title=info?info.title+' · '+info.body.split('\n')[0]:'Jabbity reminder · '+fmtTime(at);
      const body=info?info.body.split('\n').filter(v=>!v.startsWith('Snooze · ')&&v!=='Choose a snooze time').join('\n'):'Reminder due · '+fmtFull(at);
      const description='DESCRIPTION:'+escape(body+'\nCalendar copy · Changes and replies stay in Jabbity.');
      lines.push('BEGIN:VEVENT','UID:'+token+'-'+i+'@jabbity.local','DTSTAMP:'+stamp(now),
        'DTSTART:'+stamp(at),'DURATION:PT1M','SUMMARY:'+escape(title),description,'TRANSP:TRANSPARENT','CLASS:PRIVATE',
        'BEGIN:VALARM','ACTION:DISPLAY',description,'TRIGGER:PT0S','END:VALARM','END:VEVENT');
    }
    lines.push('END:VCALENDAR','');
    shareOrDownload('jabbity-reminders.ics',lines.map(fold).join('\r\n'),'text/calendar');
  }
  function fail(message) {
    error=message;
    draw();
    if (views.reminders.hidden || !$('alert-options').open) toast('Check your phone alerts',{label:'Review',fn:()=>window.openReminders({alerts:true})});
  }
  function remember(on,set,details=detailed,decisions=accepted) {
    const next={...decisions};
    if(on)delete next.off;
    if(details)delete next.details;
    if(Vault.db?.sharedAlerts!==false)delete next.shared;
    if(Vault.db?.reportAlerts!==false)delete next.reports;
    if(permission==='granted')delete next.permission;
    if(exact)delete next.timing;
    try { Vault.storage.setItem(key,JSON.stringify({enabled:on,muted:[...set],details,accepted:next})); }
    catch (_) {
      prevList='';detailToggle.checked=detailed;
      fail('Could not save this change. Check available storage. To silence all alerts, disable notifications in phone settings.');
      return;
    }
    accepted=next;followOS=false;enabled=on;
    muted=set; detailed=details;
    window.refreshReminders?.(true);
    request(true);
  }
  async function toggleAlerts(askAgain) {
    if (enabled && askAgain!==true) { testAt=0;remember(false,muted);return; }
    toggle.disabled=true;
    try {
      prompt.disabled=true;
      const status=await api.requestPermissions();
      permission=status.display;
      remember(true,muted);
    } catch (_) { fail('Could not request notification permission. Check phone settings.'); }
    finally { toggle.disabled=prompt.disabled=working; }
  }
  function notification(id, at, body) {
    return {id,title:'Jabbity',body,foreground:true,isExactNotification:exact,
      ...(android ? {} : {sound:'reminder.wav'}),
      schedule:{at:new Date(at),allowWhileIdle:true},extra:{when:Date.parse(at),exact}};
  }
  async function testAlert() {
    test.disabled=true;
    try {
      const registered=await registerReplies();
      const at=new Date(Date.now()+15000).toISOString();
      const sample=notification(testId,at,'Test scheduled for '+fmtFull(at)+' · No activity will be recorded.');
      sample.title='Jabbity · Alert test';
      if(registered)sample.actionTypeId=typeId('test');
      await api.schedule({notifications:[sample]});
      testAt=Date.parse(at);
      draw();
      setTimeout(draw,16000);
    } catch (_) { fail('The test could not be scheduled. Check notification permission.'); }
    finally { test.disabled=working; }
  }
  function alertOccurrences(now,count) {
    const items=[];
    for (const g of reminderSources()) {
      if (muted.has(g.gid)) continue;
      const rows=collectReminderTimes(g,now,count+1,0).upcoming;
      for (const row of rows) items.push({g,row,key:phoneOccurrenceKey(g,row)});
    }
    items.sort((a,b)=>Date.parse(a.row.when)-Date.parse(b.row.when) ||
      (a.key<b.key?-1:a.key>b.key?1:0));
    boundaryShared=items.length>count && items[count-1].row.when===items[count].row.when;
    return items.slice(0,count);
  }
  async function plan() {
    const canReply=await registerReplies(), old=savedReplies(), used=usedIds(old);
    const now=new Date().toISOString(),items=enabled?alertOccurrences(now,size+1).map(({g,row})=>makeOccurrenceAlert(g,row,old,used,canReply)):[];
    const others=[];planned=enabled?[[Vault.who?.name||'This profile',items.map(i=>i.alert)]]:[];
    for(const p of Profiles.watching()) {
      const ownMuted=muted, ownDetails=detailed;
      try {
        const prefs=JSON.parse(Vault.stored(p.id,key));
        planningFor=p;muted=new Set(prefs.muted||[]);detailed=!Vault.who?.child&&prefs.details!==false;
        const previous=savedReplies();
        for(const r of previous)if(!used.has(r.id))used.set(r.id,p.id+'|'+savedKey(r));
        const next=Profiles.read(p,()=>alertOccurrences(now,size+1).map(({g,row})=>makeOccurrenceAlert(g,row,previous,used,canReply)));
        writeReplies(withNewReplies(previous,next));others.push(...next);planned.push([p.name,next.map(i=>i.alert)]);
      }finally{planningFor=null;muted=ownMuted;detailed=ownDetails;}
    }
    // If the token map cannot be saved, don't queue unactionable or misleading
    // notifications. The existing alarms are kept until the next successful check.
    if(enabled)writeReplies(withNewReplies(old,items));
    const shared=(enabled?sharedAlerts(used,canReply):[]).filter(a=>a.extra.when>Date.now()).sort((a,b)=>a.extra.when-b.extra.when);
    if(shared.length)planned.push(['Shared',shared]);
    const all=[...items,...others].map(item=>item.alert).concat(shared).sort((a,b)=>a.extra.when-b.extra.when);
    boundaryShared=all.length>size&&all[size-1].extra.when===all[size].extra.when;
    return all.slice(0,size);
  }
  function reported(item,t){
    return Vault.db.reports.some(r=>r.grant===item.grant&&r.stamp===t.stamp&&r.sentTo===item.from);
  }
  const cleanText=s=>String(s??'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,100);
  function decorate(n,token,title,kind,canReply,notice=false){
    n.title=title;
    Object.assign(n.extra,{token,shared:true,notice,detail:detailed});
    if(canReply)n.actionTypeId=typeId(kind);
    if(android){n.largeBody=n.body;n.group='jabbity.occurrence.'+n.id;}
    else n.threadIdentifier='jabbity.occurrence.'+n.id;
    return n;
  }
  function sharedAlerts(used,canReply=false){
    const d=Vault.db;
    if(!d||d.sharedAlerts===false||Vault.who?.child)return [];
    const result=[];
    for(const item of d.inbox)for(const t of item.view.turns||[]){
      if(item.view.closed||reported(item,t))continue;
      const token=sharedTurnToken(item,t);
      const sender=cleanText(d.peers.find(p=>p.sign===item.from)?.label||'Shared device');
      const amount=t.needsInput?'Owner input required':cleanText(t.amount)||'Amount unspecified';
      const body=detailed?['Shared reminder · '+amount+' · '+fmtFull(t.when),'From '+sender,
        t.delay?'Snooze '+t.delay+' min':'Custom delay requires the owner','Confirm who acted before reporting.'].join('\n'):
        'Private shared reminder · '+fmtFull(t.when);
      const kind=!detailed?'open':t.needsInput?(t.delay?'sharedInput':'sharedReview'):(t.delay?'shared':'sharedOnly');
      const n=notification(phoneNotificationId(token,used),t.when,body);
      result.push(decorate(n,token,detailed?cleanText(item.view.name):'Jabbity',kind,canReply));
    }
    return result;
  }
  window.addEventListener('jabbity:exchange',()=>{
    if(api&&Vault.db)request();
  });
  function conflictFor(r){
    return Vault.db.review.find(x=>r.address&&x.person===r.person&&x.address===r.address&&['Still uncertain','Possible multiple doses'].includes(x.status));
  }
  function needsReview(r){
    return !r.reviewed&&(!!conflictFor(r)||r.result==='Needs review'||(!!r.issue&&r.issue!=='Already answered'));
  }
  function hasReview(){
    return !!Vault.db&&!Vault.who?.child&&Vault.db.reports.some(r=>r.person===Vault.who.id&&needsReview(r));
  }
  function liveNotice(token){
    const d=Vault.db;
    if(!d||Vault.who?.child)return false;
    if(token.startsWith('view-'))return !!d.changeNotice&&d.inbox.some(i=>sharedViewToken(i)===token);
    return d.reports.some(r=>r.person===Vault.who.id&&sharedReportToken(r)===token&&!r.reviewed&&
      (needsReview(r)?d.reportAlerts!==false:!!d.changeNotice));
  }
  window.notifyExchange=async changes=>{
    const d=Vault.db;
    if(!api||!enabled||permission!=='granted'||!d||Vault.who?.child||appLocked||!changes?.length)return;
    const canReply=await registerReplies(),notices=new Map();
    if(appLocked||!enabled||Vault.db!==d)return;
    for(const change of changes){
      const item=change.item,r=change.report;
      const sender=cleanText(d.peers.find(p=>p.sign===change.from)?.label||'Shared device');
      const token=item?sharedViewToken(item):sharedReportToken(r);
      if(!liveNotice(token))continue;
      let title,lines,kind;
      if(item){
        const v=item.view,next=v.turns?.find(t=>!reported(item,t));
        title=v.closed?'Sharing ended':cleanText(v.name);
        lines=[sender+' · '+(v.closed?'Access withdrawn':change.fresh?'New share':'Updated shared records')+' · '+fmtFull(item.at)];
        if(!v.closed){
          lines.push(v.records.length+' shared records');
          if(v.fields.includes('time')){
            const latest=v.records.filter(r=>Number.isFinite(Date.parse(r.time))).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))[0];
            if(latest)lines.push(['Latest record',fmtFull(latest.time),...['amount','site'].filter(f=>v.fields.includes(f)&&latest[f]).map(f=>cleanText(latest[f]))].join(' · '));
          }
          if(next)lines.push('Open reminder · '+fmtFull(next.when)+(next.amount?' · '+cleanText(next.amount):''));
          else if(v.turns)lines.push('No open reminders in this update');
        }
        kind='update';
      }else{
        const grant=d.grants.find(g=>g.id===r.grant&&g.person===r.person&&g.to===r.from);
        const local=grant&&groupById(grant.gid);
        const conflict=conflictFor(r);
        title=cleanText(local?.name||grant?.alias||d.inbox.find(i=>i.grant===r.grant&&i.from===r.sentTo)?.view.name||'Prior share');
        if(conflict)title='Possible multiple doses · '+title;
        const action=({given:'Completion reported',observed:'Confirmed another person acted',skip:'Skip reported',snooze:'Snooze requested'})[r.action]||'Report';
        const event=r.applied&&state.events.find(e=>state.responses.some(a=>a.id===r.applied&&a.eid===e.eid));
        const amount=event&&local&&recordedQuantity(event,local);
        lines=[action+' · '+fmtFull(r.at),sender+' · '+(r.result||r.issue||(r.applied?'Applied':'Awaiting review'))];
        if(amount)lines.push(quantityText(amount));
        if(conflict)lines.push(conflict.count+' independent reports · One completion recorded. Review before acting.');
        kind='report';
      }
      // Use a separate namespace for immediate notices, outside the alarm ID space.
      let id=1920000032+phoneNotificationId(token,new Map())%200000000;
      while([...notices.values()].some(n=>n.id===id&&n.extra.token!==token))id=id>=2120000000?1920000032:id+32;
      const n=notification(id,new Date().toISOString(),detailed?lines.join('\n'):'Private sharing update · '+fmtFull(Date.now()));
      delete n.schedule;
      notices.set(token,decorate(n,token,detailed?title:'Jabbity',kind,canReply,true));
    }
    if(!notices.size)return;
    try{await api.schedule({notifications:[...notices.values()]});}catch{toast('Could not show the update alert.');}
  };
  // A background pass can only retract alerts whose exact saved token is
  // no longer actionable. The next normal reconciliation fills new slots.
  window.jabbityObsoleteAlerts=rows=>{
    if(!Vault.db||appLocked||storageWarned||storeRefused())return [];
    const saved=savedReplies();
    return rows.filter(({id,token,when,shared})=>{
      if(!token||id===testId)return false;
      if(shared)return token.startsWith('shared-')?!sharedIsLive(token):!liveNotice(token);
      const entry=saved.find(r=>r.id===id&&r.token===token&&r.when===when);
      if(!entry)return false;
      const address=phoneOccurrenceSource(savedKey(entry));
      return !address||!phoneOccurrenceRow(address.g,address.at,new Date(when).toISOString());
    });
  };
  function sharedIsLive(token){
    return sharedAlerts(new Map()).some(n=>n.extra.token===token);
  }
  async function phonePermission() {
    permission=(await api.checkPermissions()).display;
    if (android && permission==='granted' && !(await api.areEnabled()).value) permission='denied';
    if (android && permission==='granted' && api.listChannels) {
      try {
        const {channels}=await api.listChannels();
        if (channels.some(c=>c.id==='default' && c.importance===0)) permission='denied';
      } catch (_) { /* Android 7 has no notification channels. */ }
    }
    return permission;
  }
  window.resendReminder=api ? async (source,slot)=>{
    if (resending) {toast('Already resending a notification.');return false;}
    if (!enabled || muted.has(source.gid)) {toast('Enable phone alerts for this medication before resending.');return false;}
    if (storeRefused() || storageWarned) {toast('Saving is paused. Check your data before resending.');return false;}
    resending=true;
    try {
      // Serialize with queue reconciliation so neither operation can overwrite
      // the other's token map. Re-read the live occurrence after the await.
      while (working) await new Promise(resolve=>setTimeout(resolve,30));
      if (await phonePermission()!=='granted') {toast('Notifications blocked. Check phone alerts.');return false;}
      const canReply=await registerReplies();
      const live=phoneOccurrenceSource(phoneOccurrenceKey(source,slot));
      const row=live && phoneOccurrenceRow(live.g,live.at,slot.when);
      if (!enabled || muted.has(source.gid) || !row || Date.parse(row.when)>Date.now() ||
          storeRefused() || storageWarned || appLocked) {
        toast('This reminder is no longer available for resending.');return false;
      }
      const old=savedReplies(), item=makeOccurrenceAlert(live.g,row,old,usedIds(old),canReply,true);
      writeReplies(withNewReplies(old,[item],true));
      await api.schedule({notifications:[item.alert]});
      toast('Notification resent · Original due time unchanged');
      return true;
    } catch (_) {toast('Could not resend. Check phone alerts and try again.');return false;}
    finally {
      resending=false;
      if (refreshAfterResend) {refreshAfterResend=false;request(true);}
      else draw();
    }
  }:null;
  async function scheduled() {
    const rows=(await api.getAll({state:'SCHEDULED'})).notifications;
    return rows.map(n=>({...n,id:Number(n.id)}));
  }
  async function reconcile(refresh) {
    if (enabled && (storeRefused() || storageWarned)) throw Error('Save blocked');
    await phonePermission();
    exact=android && (await api.checkExactNotificationSetting()).exact_alarm==='granted';
    if(followOS&&(permission==='granted'||(permission==='denied'&&settingsBridge?.openNotificationSettings)))enabled=true;
    if((followOS&&permission==='granted'&&Vault.db&&!storeRefused()&&!storageWarned)||(permission==='granted'&&accepted.permission)||(exact&&accepted.timing)||(Vault.db?.sharedAlerts&&accepted.shared)){
      const next={...accepted};
      if(permission==='granted')delete next.permission;
      if(exact)delete next.timing;
      if(Vault.db?.sharedAlerts)delete next.shared;
      Vault.storage.setItem(key,JSON.stringify({enabled,muted:[...muted],details:detailed,accepted:next}));
      accepted=next;followOS=false;
    }
    const any=enabled||Profiles.watching().length>0;
    const active=any && permission==='granted';
    const wanted=active ? await plan() : [];
    confirmed=[];
    if (!active) {boundaryShared=false;planned=[];}
    if (again) return;
    const previous=await scheduled();
    const old=new Map(previous.map(n=>[n.id,n]));
    const keep=new Set(wanted.map(n=>n.id));
    const cancel=previous.filter(n=>!keep.has(n.id) && (!active || n.id!==testId)).map(({id})=>({id}));
    if (cancel.length) await api.cancel({notifications:cancel});
    if (!any) {
      try { Vault.storage.removeItem(replyKey); } catch (_) { /* Still cancel alerts. */ }
      await api.removeAllDeliveredNotifications();
      pending=[]; error=''; return;
    }
    // Remove delivered notifications that have been answered, moved, muted
    // or invalidated. Do not recreate dismissed notifications automatically.
    // A legacy generic alert has no token to validate and is left alone.
    if (api.removeDeliveredNotificationsById) {
      const delivered=(await api.getAll({state:'TRIGGERED'})).notifications;
      const saved=savedReplies(), remove=[];
      for (const n of delivered) {
        if (Number(n.id)===testId || !n.extra?.token) continue;
        if(n.extra.shared) {
          const live=n.extra.notice?liveNotice(n.extra.token):sharedIsLive(n.extra.token);
          if(!active||!enabled||!live||(n.extra.detail&&!detailed))remove.push(Number(n.id));
          continue;
        }
        const entry=saved.find(r=>r.token===n.extra.token && r.when===Number(n.extra.when));
        if(!entry&&active&&Profiles.watching().some(p=>{
          const r=savedReplies(p).find(r=>r.token===n.extra.token&&r.when===Number(n.extra.when));
          if(!r)return false;
          const prefs=JSON.parse(Vault.stored(p.id,key));
          return Profiles.read(p,()=>{
            const a=phoneOccurrenceSource(savedKey(r));
            const row=a&&phoneOccurrenceRow(a.g,a.at,new Date(r.when).toISOString());
            return row&&!(prefs.muted||[]).includes(a.g.gid)&&(!n.extra.detail||(!Vault.who?.child&&prefs.details!==false))&&
              r.signature===localSignature(a.g,row,replyTarget(a.g,row),phoneAlertDescription(a.g,row));
          });
        }))continue;
        const address=enabled && entry && phoneOccurrenceSource(savedKey(entry));
        const row=address && phoneOccurrenceRow(address.g,address.at,new Date(entry.when).toISOString());
        if (!active || !row || muted.has(address.g.gid) ||
            (n.extra.detail===true && !detailed) ||
            (entry.signature && entry.signature!==localSignature(address.g,row,replyTarget(address.g,row),phoneAlertDescription(address.g,row))))
          remove.push(Number(n.id));
      }
      if (remove.length) await api.removeDeliveredNotificationsById({ids:remove});
    }
    const add=wanted.filter(n=>{
      const before=old.get(n.id);
      // Android can discard the OS alarm while leaving the plugin record behind.
      return !before || (refresh && android) || Number(before.extra?.when)!==n.extra.when ||
        before.extra?.exact!==n.extra.exact || before.extra?.token!==n.extra.token ||
        before.extra?.detail!==n.extra.detail || before.actionTypeId!==n.actionTypeId ||
        (n.extra.shared && (before.title!==n.title||before.body!==n.body));
    });
    if (again) return;
    if (add.length) await api.schedule({notifications:add});
    // Even if another edit arrived mid-write, finish observing this batch
    // before looking for obsolete iOS requests in the next reconciliation.
    let ids=new Set();
    // iOS may return from schedule before all requests have reached the system queue.
    for (const delay of [0,180,600]) {
      if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
      const observed=new Map((await scheduled()).map(n=>[n.id,n]));
      ids=new Set(wanted.filter(n=>observed.has(n.id) && observed.get(n.id).extra?.token===n.extra.token).map(n=>n.id));
      if (wanted.every(n=>ids.has(n.id) || n.extra.when<=Date.now())) break;
    }
    pending=wanted.filter(n=>ids.has(n.id)).map(n=>n.schedule.at.toISOString());
    confirmed=planned.map(([label,all])=>{
      const queued=all.filter(n=>ids.has(n.id)),last=queued.at(-1),missing=all.find(n=>!ids.has(n.id)&&n.extra.when>Date.now());
      return label+' · '+(last?queued.length+' queued through '+dateLabel(last.extra.when):'No future alerts queued')+
        (missing?' · First unqueued time '+dateLabel(missing.extra.when)+'. Reopen before then.':'');
    });
    planned=[];
    error=wanted.some(n=>!ids.has(n.id) && n.extra.when>Date.now())?'Some alerts could not be confirmed. Check again.':'';
  }
  async function request(refresh=false) {
    if (!api) { draw();return; }
    if (resending) {refreshAfterResend=true;return;}
    force ||= refresh;
    if (working) { again=true;return; }
    working=true;
    draw();
    do {
      again=false;
      const reload=force;
      force=false;
      try { await reconcile(reload); }
      catch (_) { pending=[];fail(storeRefused()||storageWarned?'Saving is paused. Previously queued alerts may still fire.':'Could not update phone alerts. Previously queued alerts may still fire. Check permissions and try again.'); }
    } while (again);
    working=false;
    draw();
  }
  function saved() {
    // Avoid a bridge round trip on map pans, styling edits and ordinary tab switches.
    const rows=reminderSources();
    const signature=JSON.stringify([rows.map(g=>{
      const owner=reminderOwner(g), target=activityTarget(g), record=g.eid && state.events.find(e=>e.eid===g.eid),
        mid=target.mid || g.mid || record?.mid, marker=mid && byId(mid);
      return [g.gid,g.rid,g.mid,g.eid,g.name,owner?.name,g.schedule,scheduleStopped(g),g.schedule.anchor==='rolling'?lastActionAt(g):null,
        target,owner?.start,owner?.use,owner?.trackSite,owner?.snooze,owner?.reviewSkips,owner?.quantity,marker?.quantity,marker?.side,marker?.x,marker?.y,
        marker?.gid,marker?.archived,marker && markerName(marker),reminderProblems(g),record?.mid,record?.quantity,record?.amount,record?.unit];
    }),state.occurrences,state.responses,state.settings.snooze,state.settings.reviewSkips,
      state.events.filter(e=>e.pendingLocation).map(e=>e.eid)]);
    if (signature!==lastSignature) {
      lastSignature=signature;
      window.refreshReminders?.();
      if (api && enabled) request();
      else draw();
    }
  }
  window.addEventListener('jabbity:saved',saved);
  window.addEventListener('jabbity:reply-mode',()=>request(true));
  window.addEventListener('jabbity:cleared',()=>{
    accepted={};followOS=false;enabled=false; detailed=true; muted.clear();testAt=0;lastSignature='';prevList='';routes.length=0;
    try { Vault.storage.removeItem(key);Vault.storage.removeItem(replyKey); } catch (_) { /* erase still cancels queued alerts */ }
    request(true);
  });
  function resume() {
    clearInterval(timer);
    if (document.hidden) return;
    window.refreshReminders?.(true);
    request(true);
    timer=setInterval(()=>{
      if (document.hidden) return;
      if (api && (enabled||Profiles.watching().length) && pending.length && Date.parse(pending[0])<=Date.now()) request();
      else if (!panel.closest('[hidden]')) draw();
      else if (!hint.hidden) drawHint();
    },30000);
  }
  document.addEventListener('visibilitychange',resume);
  $('device-recovered').addEventListener('click',()=>{ $('device-recovered').hidden=true; });
  if (api) {
    api.addListener('localNotificationReceived',()=>{refreshScheduleStrip();window.refreshReminders?.(true);request();});
    try{
      const transfer=JSON.parse(sessionStorage.getItem('jabbity.reply.transfer'));
      sessionStorage.removeItem('jabbity.reply.transfer');
      if(transfer?.until>Date.now()&&savedReplies().some(r=>r.token===transfer.token)){
        routes.push(transfer);setTimeout(routeWhenReady,0);
      }
    }catch{}
    api.addListener('localNotificationActionPerformed',event=>{
      if (event?.actionId==='dismiss') return;
      const n=event?.notification;
      if(n?.extra?.shared||Number(n?.id)===testId){
        routes.push({notice:n.extra?.token||'legacy',action:event.actionId,id:Number(n.id)});
        routeWhenReady();return;
      }
      routes.push({kind:replies.get(event?.actionId),when:Number(n?.extra?.when),token:n?.extra?.token,id:Number(n?.id)});
      routeWhenReady();
    });
    device.app.addListener('appStateChange',({isActive})=>{
      if (isActive) {refreshScheduleStrip();resume();}
    });
    if (android) device.app.addListener('backButton',()=>{
      if (appLocked) {device.app.minimizeApp();return;}
      if ($('people-panel')?.open) { $('people-panel').close(); return; }
      if (!$('info-pop').hidden) {closeInfo();return;}
      if (document.getElementById('record-sheet')){window.closeRecordSheet();return;}
      if (recordTiming.cancel() || window.cancelQuantityPrompt?.()) return;
      if ($('confirm-overlay').hidden && window.updateDialogOpen?.()) return;
      if (chooserEl || ['confirm-overlay','modal-overlay','wt-overlay','filter-panel','place-pop','tally-value-pop','menu'].some(id=>!$(id).hidden)) {
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return;
      }
      if (!views.reminders.hidden && window.reminderBack?.()) return;
      if (!views.settings.hidden) {
        if ($('set-search').value) { $('set-search').value='';filterSettings();return; }
        for (const id of ['rl','sty','grp']) if (!$(id+'-detail').closest('[hidden]')) { $(id+'-back').click();return; }
      }
      if(window.careBack?.())return;
      if (views.body.hidden) {showView('body');return;}
      const zoom=document.querySelector('[aria-controls="zoom-panel"]');
      if (zoom?.getAttribute('aria-expanded')==='true') {zoom.click();return;}
      if (replay.on) {replayClose();return;}
      if (movingId || pendingPlacement || tallyPlacing || placingActiveGroup() || drawerOpen) {
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return;
      }
      device.app.minimizeApp();
    });
  } else if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.ready.then(()=>{ $('offline-status').textContent='App files ready offline in this browser.'; });
  }
  draw();
  resume();
  window.dispatchEvent(new Event('jabbity:ready'));
})();
