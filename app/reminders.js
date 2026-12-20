// Device permission belongs to this installation. It is never imported with the log.
'use strict';
(() => {
  const device = window.JabbityNative;
  const api = device?.notifications;
  const android = device?.platform === 'android';
  const key = 'jabbity.alerts.v1';
  const testId = 2147483646;
  const size = 60;
  const panel = $('alert-mount');
  let enabled = false, muted = new Set(), permission = '', exact = false;
  let pending = [], error = '', working = false, again = false, force = false, testAt = 0;
  let route = false, prevList = '', lastSignature = '', timer;
  try {
    const prefs = JSON.parse(localStorage.getItem(key) || '{}');
    enabled = prefs.enabled === true;
    muted = new Set(Array.isArray(prefs.muted) ? prefs.muted : []);
  } catch (_) { /* The store itself reports storage failures. Never opt in on error. */ }

  function routeWhenReady() {
    if (!route || appLocked || window.reminderEditing?.() || !$('wt-overlay').hidden ||
        !$('modal-overlay').hidden || !$('confirm-overlay').hidden) return;
    const when = route.when;
    route = false;
    window.openReminders({when, mode:when && when <= Date.now() ? 'due' : 'upcoming'});
  }
  // Notification taps never add records, change the active group, or bypass a cover.
  for (const id of ['wt-overlay','modal-overlay','confirm-overlay']) {
    new MutationObserver(routeWhenReady).observe($(id),{attributes:true,attributeFilter:['hidden']});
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
    ? 'Notifications keep group names and notes private. Reopen Jabbity to refresh the next 60 alert times, especially after changing time zones. Phone settings can delay or silence an alert.'
    : 'For alerts with the app closed, use the Android or iPhone app. Calendar exports are static copies of up to 30 upcoming times. Replacing or pausing a schedule here will not update your calendar. Remove old copies before importing again.','hint');
  panel.append(top,list,note);
  function draw() {
    if (!api) {
      title.textContent='In-app reminders';
      info.textContent='Use Schedules to save upcoming times to your calendar. This browser cannot schedule background alerts.';
      actions.hidden=true;
    } else {
      title.textContent=error ? 'Check your reminders' : !enabled ? 'Phone alerts are off'
        : working ? 'Checking alerts…' : permission !== 'granted' ? 'Notifications blocked' : 'Phone alerts are on';
      info.textContent=!enabled ? 'Turn on private alerts for all scheduled groups on this phone. You can mute individual groups below.'
        : permission !== 'granted' ? 'Allow notifications for Jabbity in phone settings, then check again.'
        : (pending.length ? pending.length+' alert times queued. Next at '+dateLabel(pending[0])+'. '+(pending.length===size?'Reopen before '+dateLabel(pending[pending.length-1])+'. ':'') : 'No future alerts confirmed. ')
          + (android ? (exact ? 'Precise alarms allowed.' : 'Android may delay these alerts. Allow precise alarms to improve timing.') : '');
      toggle.textContent=enabled?'Turn off alerts':'Enable phone alerts';
      toggle.disabled=working;
      test.hidden=!enabled || permission!=='granted';
      test.disabled=working;
      timing.hidden=test.hidden || !android || exact;
      prompt.hidden=!enabled || !permission.startsWith('prompt');
      retry.hidden=!error && !enabled;
      warning.textContent=error;
      result.textContent=testAt>Date.now()?'Test requested for '+fmtClock(testAt)+'. Lock the phone now to check delivery.':'';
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
    window.refreshReminders?.();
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
    finally { toggle.disabled=working; prompt.disabled=false; }
  }
  function notification(id, at, body) {
    return {id,title:'Jabbity',body,foreground:true,isExactNotification:exact,
      ...(android ? {} : {sound:'reminder.wav'}),
      schedule:{at:new Date(at),allowWhileIdle:true},extra:{when:Date.parse(at),exact}};
  }
  async function testAlert() {
    test.disabled=true;
    try {
      const at=new Date(Date.now()+15000).toISOString();
      await api.schedule({notifications:[notification(testId,at,'Test reminder. Your phone received the alert.')]});
      testAt=Date.parse(at);
      draw();
      setTimeout(draw,16000);
    } catch (_) { fail('The test could not be scheduled. Check notification permission.'); }
    finally { test.disabled=working; }
  }
  function plan() {
    const now=new Date().toISOString();
    const times=new Set();
    for (const g of reminderSources()) {
      if (muted.has(g.gid)) continue;
      for (const at of upcomingSlots(g,now,size)) times.add(at);
    }
    const used = new Set();
    return [...times].sort((a,b)=>Date.parse(a)-Date.parse(b)).slice(0,size).map(at=>{
      // One private notification per instant even when several groups are due together.
      let id=1+Math.floor(Date.parse(at)/1000)%2100000000;
      while (used.has(id)) id++;
      used.add(id);
      return notification(id,at,'A scheduled reminder is due. Open Jabbity to review it.');
    });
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
    const wanted=active ? plan() : [];
    if (again) return;
    const previous=await scheduled();
    const old=new Map(previous.map(n=>[n.id,n]));
    const keep=new Set(wanted.map(n=>n.id));
    const cancel=previous.filter(n=>!keep.has(n.id) && (!active || n.id!==testId)).map(({id})=>({id}));
    if (cancel.length) await api.cancel({notifications:cancel});
    if (!enabled) {
      await api.removeAllDeliveredNotifications();
      pending=[]; error=''; return;
    }
    const add=wanted.filter(n=>{
      const before=old.get(n.id);
      // Android can discard the OS alarm while leaving the plugin record behind.
      return !before || (refresh && android) || Number(before.extra?.when)!==n.extra.when || before.extra?.exact!==n.extra.exact;
    });
    if (again) return;
    if (add.length) await api.schedule({notifications:add});
    // Even if another edit arrived mid-write, finish observing this batch
    // before looking for obsolete iOS requests in the next reconciliation.
    let ids=new Set();
    // iOS may return from schedule before all requests have reached the system queue.
    for (const delay of [0,180,600]) {
      if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
      ids=new Set((await scheduled()).map(n=>n.id));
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
    const signature=JSON.stringify([rows.map(g=>[g.gid,g.rid,g.mid,g.eid,g.name,g.schedule,scheduleStopped(g),g.schedule.anchor==='rolling'?lastActionAt(g):null]),state.occurrences]);
    if (signature!==lastSignature) {
      lastSignature=signature;
      window.refreshReminders?.();
      if (api && enabled) request();
      else draw();
    }
  }
  window.addEventListener('jabbity:saved',saved);
  window.addEventListener('jabbity:cleared',()=>{
    enabled=false; muted.clear();testAt=0;lastSignature='';prevList='';
    try { localStorage.removeItem(key); } catch (_) { /* erase still cancels queued alerts */ }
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
    },30000);
  }
  document.addEventListener('visibilitychange',resume);
  $('device-recovered').addEventListener('click',()=>{ $('device-recovered').hidden=true; });
  if (api) {
    api.addListener('localNotificationReceived',()=>{refreshScheduleStrip();window.refreshReminders?.(true);request();});
    api.addListener('localNotificationActionPerformed',event=>{if(event?.actionId!=='dismiss'){route={when:Number(event?.notification?.extra?.when)};routeWhenReady();}});
    device.app.addListener('appStateChange',({isActive})=>{
      if (isActive) {refreshScheduleStrip();resume();}
    });
    if (android) device.app.addListener('backButton',()=>{
      if (appLocked) {device.app.minimizeApp();return;}
      if (!$('info-pop').hidden) {closeInfo();return;}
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
      if (movingId || tallyPlacing || placingActiveGroup() || drawerOpen) {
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
