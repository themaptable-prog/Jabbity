// Device permission belongs to this installation. It is never imported with the log.
'use strict';
(() => {
  const device = window.JabbityNative;
  const api = device?.notifications;
  const android = device?.platform === 'android';
  const key = 'jabbity.alerts.v1';
  const replyKey = key+'.replies';
  const actionTypeId = 'jabbity.reply.v1';
  const replies = new Map([['complete','actioned'],['snooze','snoozed'],['skip','ignored']]);
  const routes = [];
  const testId = 2147483646;
  const size = 60;
  const panel = $('alert-mount');
  let enabled = false, muted = new Set(), permission = '', exact = false;
  let pending = [], error = '', working = false, again = false, force = false, testAt = 0;
  let registration, prevList = '', lastSignature = '', timer;
  try {
    const prefs = JSON.parse(localStorage.getItem(key) || '{}');
    enabled = prefs.enabled === true;
    muted = new Set(Array.isArray(prefs.muted) ? prefs.muted : []);
  } catch (_) { /* The store itself reports storage failures. Never opt in on error. */ }

  function registerReplies() {
    // Older plugins can still deliver plain, private alerts.
    registration ||= Promise.resolve().then(()=>api.registerActionTypes({types:[{
      id:actionTypeId, actions:[...replies.keys()].map(id=>({
        id, title:id[0].toUpperCase()+id.slice(1), foreground:true, requiresAuthentication:true
      }))
    }]})).then(()=>true,()=>false);
    return registration;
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
    if (activity && owner.type==='tally' && (!marker || sc.amountMode==='ask' ||
        t.mid!==sc.targetMid || t.unit!==tallyUnit(owner) ||
        !Number.isInteger(t.amount) || t.amount<1 || t.amount>TALLY_MAX)) return null;
    const quantityRule=activity && reminderQuantityRule(owner,marker);
    const identity=JSON.stringify([g.gid,owner.type,owner.created,g.rid,g.mid,g.eid,sc.sid,activity,
      row.at,row.when,latestReminderResponse(g,row.at)?.id,t.mid,t.eid,t.step,t.lap,t.pos,t.amount,t.unit,
      marker?.side,marker?.x,marker?.y,quantityRule]);
    return {identity,ask:activity && needsQuantityPrompt(owner,marker),
      options:{when:row.when,mid:t.mid,step:t.step,amount:t.amount,quantityRule}};
  }
  function savedReplies() {
    try {
      const rows=JSON.parse(localStorage.getItem(replyKey));
      if (Array.isArray(rows)) return rows.filter(r=>r && /^[0-9a-f]{32}$/.test(r.token) && Number.isFinite(r.when));
    } catch (_) { /* Without a verified link, open the agenda. */ }
    return [];
  }
  function attachReplies(items) {
    // The OS gets a random token only. Keep at most one queue of recently
    // delivered alerts too, so a cold start can safely resolve their replies.
    const old=savedReplies(), now=Date.now();
    const next=old.filter(r=>r.when<=now).sort((a,b)=>b.when-a.when).slice(0,size);
    try {
      for (const {alert,candidate} of items) {
        const target=candidate && replyTarget(candidate.g,candidate.row);
        if (!target) continue;
        const {identity}=target, when=alert.extra.when;
        const token=old.find(r=>r.identity===identity && r.when===when)?.token ||
          Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        next.push({identity,when,token});
        alert.actionTypeId=actionTypeId;
        alert.extra.token=token;
      }
      localStorage.setItem(replyKey,JSON.stringify(next));
    } catch (_) {
      for (const {alert} of items) { delete alert.actionTypeId;delete alert.extra.token; }
    }
  }
  function replyRoute({kind,token,when,id}) {
    if (!enabled || id===testId || !token || !Number.isSafeInteger(when) || when>Date.now() ||
        storeRefused() || storageWarned) return;
    const saved=savedReplies().find(r=>r.when===when && r.token===token);
    if (!saved) return;
    const atTime=new Date(when).toISOString();
    const candidate=alertTimes(new Date(when-1).toISOString(),1).get(atTime);
    if (!candidate) return;
    const {g,row}=candidate;
    const target=replyTarget(g,row);
    if (!target || saved.identity!==target.identity) return;
    const now=new Date().toISOString();
    // A later rolling turn, an intervening map tap or another response can
    // retire this occurrence while the delivered notification is still visible.
    const {due,upcoming}=collectReminderTimes(g,now,1,size);
    if (!due.some(r=>!r.blocked && r.at===row.at && r.when===row.when)) return;
    if (target.ask && (!kind || kind==='actioned')) {
      // Keep this time open until an amount or an explicit omission is confirmed.
      return {gid:g.gid,sourceId:g.rid||'primary',when,mode:'due',manageAt:row.at};
    }
    if (!kind) return;
    let to=null;
    if (kind==='snoozed') {
      const delay=nextSnooze(g,row.at);
      if (!delay) return;
      to=new Date(Date.now()+delay*60000).toISOString();
      if (upcoming.length && Date.parse(upcoming[0].when)<=Date.parse(to)) {
        toast('Another reminder comes first. Review the delay in Jabbity.');
        return;
      }
    }
    if (!answerReminder(g,row.at,kind,to,target.options)) return;
    // Undo can reopen the same due time. An already consumed button must
    // never answer it again, even if the restored target is identical.
    try { localStorage.setItem(replyKey,JSON.stringify(savedReplies().filter(r=>r.token!==token))); }
    catch (_) { /* The saved response still guards the occurrence. */ }
    const response=latestReminderResponse(g,row.at);
    if (response?.review || (isActivityReminder(g) && response?.eid && pendingRecord(response.eid))) return {gid:g.gid,mode:'review',responseId:response.id};
    return to ? {gid:g.gid,sourceId:g.rid||'primary',when:Date.parse(to),mode:'upcoming'} : {gid:g.gid,mode:'history',responseId:response?.id};
  }
  function routeWhenReady() {
    while (routes.length && !appLocked && !window.reminderEditing?.() &&
        !window.quantityPromptOpen?.() && !window.bodyGroupPickerOpen?.() &&
        !window.updateDialogOpen?.() && $('wt-overlay').hidden &&
        $('modal-overlay').hidden && $('confirm-overlay').hidden) {
      // Do not replace an override being typed with a second phone action.
      // Recheck the queued reply against the live record once editing ends.
      if (!views.reminders.hidden && $('agenda').querySelector(
          ':is(.agenda-controls,.agenda-correct[open]) .reply-quantity[data-editing]')) return;
      const route=routes.shift(), {when}=route;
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
  const info = elem('p');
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
  const result = elem('p',null,'alert-result');
  result.setAttribute('role','status');
  const warning = elem('p',null,'alert-error');
  warning.setAttribute('role','alert');
  actions.append(toggle,prompt,test,timing,retry);
  top.append(title,info,actions,result,warning);
  const list = elem('div',null,'alert-list');
  const note = elem('p',api
    ? 'Alerts hide group names and notes. Complete, Snooze and Skip open Jabbity. Shared times or changed details need review first. Reopen Jabbity to refresh the next 60 alert times, especially after changing time zones. Phone settings can delay or silence an alert.'
    : 'For alerts with the app closed, use the Android or iPhone app. Calendar exports are static copies of up to 30 upcoming times. Replacing or pausing a schedule here will not update your calendar. Remove old copies before importing again.','hint');
  panel.append(top,list,note);
  // Offer the relevant next step without asking the OS for permission just
  // because a reminder was saved. The existing controls own all permission
  // requests, including the separate Android precise-alarm setting.
  const hint=$('alert-hint'), options=$('alert-options');
  const reason=elem('span'), action=elem('strong');
  function hintState() {
    if (!enabled) return ['Phone alerts off','Set up',toggle];
    if (error) return ['Check phone alerts','Review',retry];
    if (!permission) return null;
    if (permission!=='granted') return ['Alerts blocked','Review',prompt.hidden ? retry : prompt];
    if (android && !exact) return ['Precise alarms off','Set up',timing];
    return null;
  }
  function drawHint() {
    if (!api) return;
    const setup=hintState();
    const now=new Date().toISOString();
    hint.hidden=!setup || (!views.reminders.hidden && (options.hidden || options.open)) ||
      !reminderSources().some(g=>(!enabled || !muted.has(g.gid)) && (nextDue(g,now) || currentDue(g,now)));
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
    });
    const watch=new MutationObserver(drawHint);
    watch.observe(options,{attributes:true,attributeFilter:['hidden','open']});
    watch.observe(views.reminders,{attributes:true,attributeFilter:['hidden']});
  }
  function draw() {
    if (!api) {
      title.textContent='In-app reminders';
      info.textContent='Use Schedules to save upcoming times to your calendar. This browser cannot schedule background alerts.';
      actions.hidden=true;
    } else {
      title.textContent=error ? 'Check your reminders' : !enabled ? 'Phone alerts are off'
        : working ? 'Checking alerts…' : permission !== 'granted' ? 'Notifications blocked' : 'Phone alerts are on';
      info.textContent=!enabled ? 'Enable private phone alerts for reminders.'+
          (android && !exact ? ' Then allow precise alarms for more reliable timing.' : '')+
          ' You can mute individual groups below.'
        : permission !== 'granted' ? permission.startsWith('prompt') ?
          'Request permission and allow notifications for Jabbity.' :
          'Allow notifications for Jabbity in phone settings, then choose Check again.'
        : (pending.length ? pending.length+' alert times queued. Next at '+dateLabel(pending[0])+'. '+(pending.length===size?'Reopen before '+dateLabel(pending[pending.length-1])+'. ':'') : 'No future alerts confirmed. ')
          + (android ? (exact ? 'Precise alarms allowed.' : 'Android may delay these alerts. Allow precise alarms to improve timing.') : '');
      toggle.textContent=enabled?'Turn off alerts':'Enable phone alerts';
      test.hidden=!enabled || permission!=='granted';
      timing.hidden=test.hidden || !android || exact;
      prompt.hidden=!enabled || !permission.startsWith('prompt');
      retry.hidden=!error && !enabled;
      // Highlight the next setup step instead of highlighting Turn off alerts.
      const primary=hintState()?.[2] || (test.hidden ? retry : test);
      for (const b of actions.children) {
        b.classList.toggle('primary',b===primary);
        b.disabled=working;
      }
      warning.textContent=error;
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
    list.append(elem('h3','Phone alerts by group'),elem('p','This setting includes every record and schedule in the group on this phone.','hint'));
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
  function calendar(g) {
    const now=new Date().toISOString();
    const stamp=iso=>iso.replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Jabbity//Reminders//EN','CALSCALE:GREGORIAN'];
    const slots=upcomingSlots(g,now,30);
    if (!slots.length) { draw(); return; }
    const token=Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>n.toString(16)).join('');
    for (const at of slots) {
      lines.push('BEGIN:VEVENT','UID:'+token+'-'+stamp(at)+'@jabbity.local','DTSTAMP:'+stamp(now),
        'DTSTART:'+stamp(at),'DURATION:PT1M','SUMMARY:Jabbity reminder','TRANSP:TRANSPARENT',
        'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Open Jabbity to review your schedule','TRIGGER:PT0S','END:VALARM','END:VEVENT');
    }
    lines.push('END:VCALENDAR','');
    shareOrDownload('jabbity-reminders.ics',lines.join('\r\n'),'text/calendar');
  }
  function fail(message) {
    error=message;
    draw();
    if (views.reminders.hidden || !$('alert-options').open) toast('Check your phone alerts',{label:'Review',fn:()=>window.openReminders({alerts:true})});
  }
  function remember(on,set) {
    try { localStorage.setItem(key,JSON.stringify({enabled:on,muted:[...set]})); }
    catch (_) {
      prevList='';
      fail('Could not save this change. Check available storage. To silence all alerts, disable notifications in phone settings.');
      return;
    }
    enabled=on;
    muted=set;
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
      await registerReplies();
      const at=new Date(Date.now()+15000).toISOString();
      await api.schedule({notifications:[notification(testId,at,'Test reminder. Your phone received the alert.')]});
      testAt=Date.parse(at);
      draw();
      setTimeout(draw,16000);
    } catch (_) { fail('The test could not be scheduled. Check notification permission.'); }
    finally { test.disabled=working; }
  }
  function alertTimes(now,count) {
    const times=new Map(), silent=new Set();
    for (const g of reminderSources()) {
      if (muted.has(g.gid)) {
        for (const when of upcomingSlots(g,now,count)) silent.add(when);
        continue;
      }
      const rows=collectReminderTimes(g,now,count,0,undefined,true).upcoming;
      const shifted=new Set(g.schedule.changes.map(c=>scheduleISO(c.to)));
      for (const row of rows) {
        const when=row.when;
        // A moved or snoozed occurrence can coincide with another in the
        // same schedule. Keep one alarm but require selection in the agenda.
        const shared=times.has(when) || shifted.has(when) &&
          collectReminderTimes(g,new Date(Date.parse(when)-1).toISOString(),2,0).upcoming[1]?.when===when;
        times.set(when,shared ? null : {g,row});
      }
    }
    for (const when of silent) if (times.has(when)) times.set(when,null);
    return times;
  }
  async function plan() {
    const canReply=await registerReplies();
    const times=alertTimes(new Date().toISOString(),size);
    const used = new Set();
    const items=[...times.keys()].sort((a,b)=>Date.parse(a)-Date.parse(b)).slice(0,size).map(at=>{
      // One private notification per instant even when several groups are due together.
      let id=1+Math.floor(Date.parse(at)/1000)%2100000000;
      while (used.has(id)) id++;
      used.add(id);
      const alert=notification(id,at,'A scheduled reminder is due. Open Jabbity to review it.');
      return {alert,candidate:times.get(at)};
    });
    if (canReply) attachReplies(items);
    return items.map(item=>item.alert);
  }
  async function scheduled() {
    const rows=(await api.getAll({state:'SCHEDULED'})).notifications;
    return rows.map(n=>({...n,id:Number(n.id)}));
  }
  async function reconcile(refresh) {
    if (enabled && (storeRefused() || storageWarned)) throw Error('Save blocked');
    permission=(await api.checkPermissions()).display;
    if (android && permission==='granted' && !(await api.areEnabled()).value) permission='denied';
    if (android && permission==='granted' && api.listChannels) {
      try {
        const {channels}=await api.listChannels();
        if (channels.some(c=>c.id==='default' && c.importance===0)) permission='denied';
      } catch (_) { /* Android 7 has no notification channels. */ }
    }
    exact=android && (await api.checkExactNotificationSetting()).exact_alarm==='granted';
    const active=enabled && permission==='granted';
    const wanted=active ? await plan() : [];
    if (again) return;
    const previous=await scheduled();
    const old=new Map(previous.map(n=>[n.id,n]));
    const keep=new Set(wanted.map(n=>n.id));
    const cancel=previous.filter(n=>!keep.has(n.id) && (!active || n.id!==testId)).map(({id})=>({id}));
    if (cancel.length) await api.cancel({notifications:cancel});
    if (!enabled) {
      try { localStorage.removeItem(replyKey); } catch (_) { /* Still cancel alerts. */ }
      await api.removeAllDeliveredNotifications();
      pending=[]; error=''; return;
    }
    const add=wanted.filter(n=>{
      const before=old.get(n.id);
      // Android can discard the OS alarm while leaving the plugin record behind.
      return !before || (refresh && android) || Number(before.extra?.when)!==n.extra.when ||
        before.extra?.exact!==n.extra.exact || before.extra?.token!==n.extra.token;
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
    error=wanted.some(n=>!ids.has(n.id) && n.extra.when>Date.now())?'Some alerts could not be confirmed. Check again.':'';
  }
  async function request(refresh=false) {
    if (!api) { draw();return; }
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
      const owner=reminderOwner(g), target=activityTarget(g), mid=target.mid || g.mid, marker=mid && byId(mid);
      return [g.gid,g.rid,g.mid,g.eid,g.name,g.schedule,scheduleStopped(g),g.schedule.anchor==='rolling'?lastActionAt(g):null,
        target,owner?.start,owner?.snooze,owner?.reviewSkips,owner?.quantity,marker?.quantity,marker?.side,marker?.x,marker?.y,
        marker?.gid,marker?.archived,reminderProblems(g),g.eid && state.events.find(e=>e.eid===g.eid)?.mid];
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
  window.addEventListener('jabbity:cleared',()=>{
    enabled=false; muted.clear();testAt=0;lastSignature='';prevList='';routes.length=0;
    try { localStorage.removeItem(key);localStorage.removeItem(replyKey); } catch (_) { /* erase still cancels queued alerts */ }
    request(true);
  });
  function resume() {
    clearInterval(timer);
    if (document.hidden) return;
    window.refreshReminders?.(true);
    request(true);
    timer=setInterval(()=>{
      if (document.hidden) return;
      if (api && enabled && pending.length && Date.parse(pending[0])<=Date.now()) request();
      else if (!panel.closest('[hidden]')) draw();
      else if (!hint.hidden) drawHint();
    },30000);
  }
  document.addEventListener('visibilitychange',resume);
  $('device-recovered').addEventListener('click',()=>{ $('device-recovered').hidden=true; });
  if (api) {
    api.addListener('localNotificationReceived',()=>{refreshScheduleStrip();window.refreshReminders?.(true);request();});
    api.addListener('localNotificationActionPerformed',event=>{
      if (event?.actionId==='dismiss') return;
      const n=event?.notification;
      routes.push({kind:replies.get(event?.actionId),when:Number(n?.extra?.when),token:n?.extra?.token,id:Number(n?.id)});
      routeWhenReady();
    });
    device.app.addListener('appStateChange',({isActive})=>{
      if (isActive) {refreshScheduleStrip();resume();}
    });
    if (android) device.app.addListener('backButton',()=>{
      if (appLocked) {device.app.minimizeApp();return;}
      if (!$('info-pop').hidden) {closeInfo();return;}
      if (window.cancelQuantityPrompt?.()) return;
      if ($('confirm-overlay').hidden && window.updateDialogOpen?.()) return;
      if (chooserEl || ['confirm-overlay','modal-overlay','wt-overlay','filter-panel','place-pop','tally-value-pop','menu'].some(id=>!$(id).hidden)) {
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return;
      }
      if (!views.reminders.hidden && window.reminderBack?.()) return;
      if (!views.settings.hidden) {
        if ($('set-search').value) { $('set-search').value='';filterSettings();return; }
        for (const id of ['rl','sty','grp']) if (!$(id+'-detail').closest('[hidden]')) { $(id+'-back').click();return; }
      }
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
