'use strict';

// Exercise the built device bundle through each installed Capacitor JS bridge.
// Simulate only the OS-side message handler. This does not test alarm delivery.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit} = require('playwright');
const root = path.resolve(__dirname, '..');
const dist = path.resolve(root, 'dist');

const headers = Object.entries({
  Filesystem: 'rmdir readdir writeFile readFile deleteFile',
  App: 'addListener removeListener minimizeApp getLaunchUrl',
  JabbityWidgets: 'publish consumeRoute addListener removeListener',
  JabbityUpdate: 'check download install allowInstalls discard',
  SystemBars: 'setStyle',
  Share: 'share',
  LocalNotifications: 'getAll areEnabled listChannels checkPermissions requestPermissions ' +
    'checkExactNotificationSetting changeExactNotificationSetting registerActionTypes schedule cancel ' +
    'removeAllDeliveredNotifications removeDeliveredNotificationsById addListener removeListener'
}).map(([name, methods]) => ({
  name,
  methods: methods.split(' ').map(name => ({name, rtype: name === 'addListener' ? 'callback' : 'promise'}))
}));

function bridgeSource(android) {
  const file = android ? 'android/capacitor/src/main/assets' : 'ios/Capacitor/Capacitor/assets';
  const bridge = fs.readFileSync(path.join(root, 'node_modules/@capacitor', file, 'native-bridge.js'), 'utf8');
  return `
    window.Capacitor = { DEBUG:false, isLoggingEnabled:false, Plugins:{} };
    window.WEBVIEW_SERVER_URL = 'https://localhost';
    async function relay(message) {
      const result = await window.mockPlugin(JSON.parse(JSON.stringify(message)));
      if (message.methodName !== 'addListener') {
        window.Capacitor.fromNative({...message, ...result, success:!result.error, save:false});
      }
    }
    ${android ? 'window.androidBridge = {postMessage: json => relay(JSON.parse(json))};'
              : 'window.webkit = {messageHandlers:{bridge:{postMessage:relay}}};'}
    ${bridge}
    window.Capacitor.PluginHeaders = ${JSON.stringify(headers)};
  `;
}

function phone(android) {
  const files = new Map(), queue = new Map(), delivered = new Map(), listeners = new Map(), calls = [];
  const state = {permission:'prompt', exact:'denied', blocked:false, fail:false, shared:[]};
  function dispatch({pluginId, methodName, options, callbackId}) {
    const method = pluginId + '.' + methodName;
    calls.push(method);
    if (methodName === 'addListener') listeners.set(options.eventName, {pluginId, methodName, callbackId});
    const key = options.directory + '/' + options.path;
    switch (method) {
      case 'Filesystem.readdir':
        return {files:[...files.keys()].filter(k => k.startsWith(options.directory + '/'))
          .map(k => ({name:k.split('/').at(-1)}))};
      case 'Filesystem.writeFile':
        files.set(key, options.data);
        return {uri:'file:///' + key};
      case 'Filesystem.readFile': return {data:files.get(key)};
      case 'Filesystem.deleteFile': files.delete(key); break;
      case 'Filesystem.rmdir':
        for (const k of files.keys()) if (k.startsWith(key + '/')) files.delete(k);
        break;
      case 'Share.share': state.shared = options.files; break;
      case 'LocalNotifications.requestPermissions':
        state.permission = android ? 'prompt-with-rationale' : 'denied';
        return {display:'denied'};
      case 'LocalNotifications.checkPermissions': return {display:state.permission};
      case 'LocalNotifications.areEnabled': return {value:true};
      case 'LocalNotifications.listChannels': return {channels:[{id:'default', importance:state.blocked ? 0 : 3}]};
      case 'LocalNotifications.changeExactNotificationSetting': state.exact = 'granted'; break;
      case 'LocalNotifications.checkExactNotificationSetting': return {exact_alarm:state.exact};
      case 'LocalNotifications.registerActionTypes': state.types=options.types; break;
      case 'LocalNotifications.getAll':
        assert.ok(['SCHEDULED','TRIGGERED'].includes(options.state));
        return {notifications:[...(options.state==='TRIGGERED'?delivered:queue).values()]};
      case 'LocalNotifications.removeDeliveredNotificationsById':
        for (const id of options.ids) delivered.delete(id);break;
      case 'LocalNotifications.removeAllDeliveredNotifications': delivered.clear();break;
      case 'LocalNotifications.cancel':
        for (const {id} of options.notifications) queue.delete(id);
        break;
      case 'LocalNotifications.schedule': {
        const add = () => options.notifications.forEach(n => {
          if (n.schedule) queue.set(n.id,n);
          else {queue.delete(n.id);delivered.set(n.id,n);}
        });
        // iOS can return before pending requests are visible.
        if (android) add();
        else setTimeout(add, 80);
        return {notifications:options.notifications.map(({id}) => ({id}))};
      }
    }
    return {};
  }
  function receive(message) {
    if (state.fail && message.methodName === 'schedule') return {error:{message:'Simulated scheduling failure'}};
    return {data:dispatch(message)};
  }
  return {files, queue, delivered, listeners, calls, state, receive};
}

async function run(platform) {
  const android = platform === 'android';
  const browser = android
    ? await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox']})
    : await webkit.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:820}, isMobile:true, hasTouch:true});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const {files, queue, delivered, listeners, calls, state:os, receive} = phone(android);
    await page.exposeFunction('mockPlugin', receive);
    await page.addInitScript({content:bridgeSource(android)});
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = path.resolve(dist, url.pathname.slice(1) || 'index.html');
      if (url.origin !== 'https://localhost' || !file.startsWith(dist + path.sep) || !fs.existsSync(file)) {
        errors.push('Missing or external asset ' + url);
        return route.abort();
      }
      return route.fulfill({path:file});
    });
    const emit = async (name, data = {}) => {
      assert.ok(listeners.has(name), 'Missing listener ' + name);
      await page.evaluate(message => window.Capacitor.fromNative(message),
        {...listeners.get(name), data, success:true, save:true});
    };
    const panel = page.locator('#reminders');
    const button = name => panel.getByRole('button', {name, exact:true});
    const wait = async (label, condition) => {
      const until = Date.now() + 8000;
      while (Date.now() < until) {
        if (await condition()) return;
        await page.waitForTimeout(30);
      }
      assert.fail(platform + ' timed out at ' + label + '. Queue ' + queue.size + '. ' +
        calls.slice(-10).join(', ') + '. ' + errors.join(', ') + '. ' + await panel.textContent());
    };
    const idle = () => wait('ready', () => panel.locator('.alert-actions .primary').isEnabled());
    const tap = async name => { await button(name).click(); await idle(); };
    const loaded = () => page.waitForFunction(() => typeof openReminders === 'function');
    const blocked = async () => {
      await wait('blocked permissions', async () => (await panel.locator('h3').first().innerText()) === 'Notifications blocked');
      assert.doesNotMatch(await panel.locator('h3').first().innerText(), /alerts are on/i);
      assert.equal(queue.size, 0);
      assert.ok(await button('Test in 15 seconds').isHidden());
    };

    await page.goto('https://localhost/?layout=classic');
    await loaded();
    await page.evaluate(() => {
      closeWalkthrough();
      state.groups[0].name = 'Private group';
      state.groups[0].schedule = Jab.clean('schedule', {
        startAt:new Date(Date.now()+120000).toISOString(), repeats:[{every:1,unit:'hours'}]
      });
      save();
      openReminders({alerts:true});
    });
    await idle();
    assert.ok(!calls.includes('LocalNotifications.requestPermissions'));
    assert.equal(queue.size, 0);
    await tap('Enable phone alerts');
    assert.ok(calls.includes('LocalNotifications.requestPermissions'));
    await blocked();
    assert.equal(await button('Request permission').isVisible(), android);
    if (android) {
      await tap('Request permission');
      await blocked();
      assert.equal(calls.filter(s => s === 'LocalNotifications.requestPermissions').length, 2);
    }

    // Simulate granting permission in Settings, initially with the category blocked.
    os.permission = 'granted';
    if (android) {
      os.blocked = true;
      await tap('Check again');
      await wait('channel check', () => calls.includes('LocalNotifications.listChannels'));
      await wait('channel blocked', () => button('Request permission').isHidden());
      await blocked();
      os.blocked = false;
    }
    os.fail = true;
    await tap('Check again');
    await wait('scheduling error shown', async () => !!(await panel.locator('.alert-error').textContent()));
    assert.equal(queue.size, 0);
    os.fail = false;
    await tap('Check again');
    await wait('initial schedule', () => queue.size === 60);
    await wait('queue confirmed', async () => (await panel.locator('.alert-status').innerText()).includes('60 notifications queued'));
    assert.equal(await panel.locator('.alert-error').textContent(), '');
    assert.ok(!calls.includes('LocalNotifications.changeExactNotificationSetting'));
    assert.equal(new Set([...queue.values()].map(n => n.schedule.at)).size, 60);
    assert.equal(calls.filter(method=>method==='LocalNotifications.registerActionTypes').length,1);
    assert.ok(calls.indexOf('LocalNotifications.registerActionTypes')<calls.indexOf('LocalNotifications.schedule'));
    assert.deepEqual(os.types[0].actions,['Complete','Snooze','Skip'].map(title=>({
      id:title.toLowerCase(),title,foreground:true,requiresAuthentication:true
    })));
    assert.equal(new Set([...queue.values()].map(n=>n.extra.token)).size,60);
    const gid=await page.evaluate(()=>state.groups[0].gid);
    for (const n of queue.values()) {
      assert.equal(n.isExactNotification, false);
      assert.equal(n.schedule.allowWhileIdle, true);
      assert.ok(Date.parse(n.schedule.at) > Date.now());
      assert.equal(n.extra.when, Date.parse(n.schedule.at));
      assert.equal(n.actionTypeId,'jabbity.reply.v2.series');
      assert.match(n.extra.token,/^[0-9a-f]{32}$/);
      assert.deepEqual(Object.keys(n.extra).sort(),['detail','exact','token','when']);
      assert.ok(!JSON.stringify(n).includes(gid));
      assert.equal(n.title,'Private group');
      assert.match(n.body,/Record activity[\s\S]*Label · Location to place[\s\S]*Amount · No amount configured[\s\S]*Due ·/);
      assert.ok(android?n.group:n.threadIdentifier);
      if (!android) assert.equal(n.sound, 'reminder.wav');
    }
    // The optional privacy setting must update queued text without merging
    // times or changing their occurrence tokens.
    await panel.locator('#alert-details').click();
    await wait('hide details',()=>queue.size===60 && [...queue.values()].every(n=>n.title==='Jabbity' && n.extra.detail===false));
    await idle();
    await panel.locator('#alert-details').click();
    await wait('show details',()=>queue.size===60 && [...queue.values()].every(n=>n.title==='Private group' && n.extra.detail===true));
    await idle();
    if (android) {
      await tap('Allow precise alarms');
      await wait('precise scheduling', () => queue.size === 60 && [...queue.values()].every(n => n.isExactNotification));
    } else {
      assert.ok(!calls.includes('LocalNotifications.checkExactNotificationSetting'));
      assert.ok(await button('Allow precise alarms').isHidden());
      assert.ok(fs.statSync(path.join(dist, 'reminder.wav')).size > 44);
    }
    const before = Date.now();
    await tap('Test in 15 seconds');
    await wait('test alert', () => queue.size === 61);
    const test = queue.get(2147483646);
    assert.ok(test && Date.parse(test.schedule.at) >= before + 14000);
    assert.equal(test.actionTypeId,'jabbity.reply.v2.test');
    const group = panel.locator('.alert-group[data-status]');
    await group.click();
    assert.equal(await group.getAttribute('aria-pressed'),'false');
    await wait('mute', async () => queue.size === 1 && (await panel.locator('.alert-status').innerText()).includes('No future alerts'));
    assert.ok(queue.has(test.id));
    await idle();
    await group.click();
    assert.equal(await group.getAttribute('aria-pressed'),'true');
    await wait('unmute', async () => queue.size === 61 && (await panel.locator('.alert-status').innerText()).includes('60 notifications queued'));
    await idle();

    if (android) await emit('backButton');
    else await page.evaluate(() => showView('body'));
    await page.locator('#view-body').waitFor();
    await emit('localNotificationActionPerformed', {actionId:'dismiss'});
    assert.ok(await panel.isHidden());
    await page.evaluate(() => showLock());
    await emit('localNotificationActionPerformed', {actionId:'tap'});
    assert.ok(await panel.isHidden(), 'Notification opened behind the lock');
    await page.evaluate(() => hideLock());
    await panel.waitFor();
    await panel.locator('#alert-options summary').click();
    assert.equal(await page.evaluate(() => state.events.length), 0);
    await page.evaluate(() => {state.groups[0].schedule.pausedAt = new Date().toISOString(); save();});
    await wait('pause', async () => queue.size === 1 && (await panel.locator('.alert-status').innerText()).includes('No future alerts'));
    await idle();
    await page.evaluate(() => {
      Object.assign(state.groups[0].schedule, {pausedAt:null, endsAfter:3});
      save();
    });
    await wait('bounded resume', async () => queue.size === 4 && (await panel.locator('.alert-status').innerText()).includes('3 notifications queued'));
    const first=[...queue.values()].filter(n=>n!==test).sort((a,b)=>a.extra.when-b.extra.when)[0];
    // Two groups at the same three times have six independently actionable alerts.
    await page.evaluate(() => { newGroup('series', 'Also private', state.groups[0].schedule); save(); });
    await panel.locator('.alert-group').nth(1).waitFor();
    await tap('Check again');
    await idle();
    assert.equal(queue.size,7);
    for(const t of [...new Set([...queue.values()].filter(n=>n.id!==test.id).map(n=>n.extra.when))]) {
      const pair=[...queue.values()].filter(n=>n.extra.when===t);
      assert.equal(pair.length,2);
      assert.equal(new Set(pair.map(n=>n.id)).size,2);
      assert.equal(new Set(pair.map(n=>n.extra.token)).size,2);
      assert.deepEqual(pair.map(n=>n.title).sort(),['Also private','Private group']);
      assert.ok(pair.every(n=>n.actionTypeId==='jabbity.reply.v2.series'));
    }
    // A separate one-off shares no identity with the group's three times.
    // Installing, snoozing and removing it must change the OS queue as well.
    const extraAt=await page.evaluate(()=>{
      const when=Date.now()+50000, g=state.groups[0];
      g.followUps=[Jab.clean('followUp',{rid:'one',title:'Private follow up',schedule:{
        startAt:new Date(when).toISOString(),endsAfter:1}})];
      save();return when;
    });
    const hasTime=t=>[...queue.values()].some(n=>n.extra.when===t);
    await wait('independent alert',()=>queue.size===8 && hasTime(extraAt));
    const followUpAlert=[...queue.values()].find(n=>n.extra.when===extraAt);
    assert.match(followUpAlert.body,/Private follow up/);
    assert.equal(followUpAlert.actionTypeId,'jabbity.reply.v2.review');
    assert.match(followUpAlert.body,/Review medication/);
    await emit('localNotificationActionPerformed',{actionId:'tap',notification:{extra:{when:extraAt}}});
    await wait('linked notification',()=>panel.locator('.agenda-item').count().then(n=>n===1));
    await panel.locator('.manage-reminder').click();
    await panel.locator('.snooze').first().click();
    await wait('one snooze',()=>queue.size===8 && !hasTime(extraAt) && hasTime(extraAt+600000));
    await page.evaluate(()=>openReminders({mode:'schedules'}));
    const one=panel.locator('.agenda-series').filter({hasText:'Private follow up'});
    await one.locator('.remove-reminder').click();
    await page.locator('#confirm-yes').click();
    await page.locator('#confirm-no').click();
    assert.ok(hasTime(extraAt+600000));
    await one.locator('.remove-reminder').click();
    await page.locator('#confirm-yes').click();
    await page.locator('#confirm-yes').click();
    await wait('delete independent alert',()=>queue.size===7 && !hasTime(extraAt+600000));

    const alertAt=t=>[...queue.values()].find(n=>n.extra.when===t);
    const reply=(actionId,notification)=>emit('localNotificationActionPerformed',{actionId,notification});
    const counts=()=>page.evaluate(()=>[state.responses.length,state.events.length]);
    const setTime=t=>page.clock.setFixedTime(new Date(t));
    // Two simultaneous notifications must route and answer separately.
    // Swiping one away and manually resending keeps its original time and
    // response history. No additional scheduled alarm is created.
    const also=[...queue.values()].find(n=>n.extra.when===first.extra.when && n.title==='Also private');
    await setTime(first.extra.when+1000);
    const beforeResend=await page.evaluate(()=>JSON.stringify(backupPayload()));
    await reply('dismiss',also);queue.delete(also.id);delivered.delete(also.id);
    await reply('tap',also);
    await panel.locator('.resend-notification').waitFor();
    assert.match(await panel.locator('.slot-group').first().innerText(),/Also private/);
    await panel.locator('.resend-notification').click();
    await wait('immediate resend',()=>delivered.has(also.id));
    const resent=delivered.get(also.id);
    assert.equal(resent.extra.when,also.extra.when);
    assert.equal(resent.extra.token,also.extra.token);
    assert.equal(resent.schedule,undefined);
    assert.equal(await page.evaluate(()=>JSON.stringify(backupPayload())),beforeResend);
    const beforePair=await counts();
    await reply('skip',resent);
    assert.deepEqual(await counts(),[beforePair[0]+1,beforePair[1]]);
    assert.equal(await page.evaluate(()=>state.responses.at(-1).gid===state.groups[1].gid),true);
    // The old first group's notification is still valid; the other answer
    // neither consumes it nor changes which group's response is recorded.
    await reply('skip',first);
    assert.deepEqual(await counts(),[beforePair[0]+2,beforePair[1]]);
    assert.equal(await page.evaluate(()=>state.responses.at(-1).gid===state.groups[0].gid),true);
    await reply('skip',resent);await reply('complete',test);
    const initial=await counts();
    assert.deepEqual(initial,[beforePair[0]+2,0]);

    const due=await page.evaluate(()=>{
      state.groups[1].schedule=null;
      const g=state.groups[0], due=Date.now()+600000;
      g.schedule=Jab.clean('schedule',{sid:'private-session',startAt:new Date(due).toISOString(),endsAfter:1});
      g.snooze={steps:[2,4],end:'ask'};
      save();return due;
    });
    await wait('single activity',()=>alertAt(due)?.extra.token);
    await idle();
    const original=alertAt(due);
    assert.ok(!JSON.stringify(original).includes('private-session'));
    await setTime(due+1000);
    await reply('tap',original);
    await reply('dismiss',original);
    await reply('complete',{...original,extra:{when:due}});
    assert.deepEqual(await counts(),initial);
    await page.evaluate(()=>showLock());
    await reply('snooze',original);
    assert.deepEqual(await counts(),initial,'Recording while locked');
    await page.evaluate(()=>hideLock());
    const second=due+1000+120000;
    await wait('first group delay',()=>alertAt(second)?.extra.token);
    await idle();
    const snoozed=alertAt(second);
    assert.notEqual(snoozed.extra.token,original.extra.token);
    await reply('complete',original);
    assert.deepEqual(await counts(),[initial[0]+1,0],'Replayed first alert');

    await setTime(second+1000);
    await page.evaluate(()=>newReminder({gid:state.groups[0].gid}));
    await reply('snooze',snoozed);
    assert.equal(await page.evaluate(()=>reminderEditing()),true);
    assert.deepEqual(await counts(),[initial[0]+1,0]);
    await page.evaluate(()=>reminderBack());
    const third=second+1000+240000;
    await wait('second delay after editing',()=>alertAt(third)?.extra.token);
    await idle();
    const latest=alertAt(third);
    await setTime(third+1000);
    // The app can launch after the OS has removed a delivered request.
    queue.delete(latest.id);
    await page.reload();
    await loaded();
    await idle();
    await reply('snooze',latest);
    assert.deepEqual(await counts(),[initial[0]+2,0],'Ask for delay must not silently choose a time');
    await reply('complete',latest);
    assert.deepEqual(await counts(),[initial[0]+3,1]);
    assert.equal(await panel.locator('[data-agenda=review]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await page.evaluate(()=>state.responses.slice(-3).map(r=>[r.kind,Date.parse(r.at),Date.parse(r.when)])),
      [['snoozed',due,due],['snoozed',due,second],['actioned',due,third]]);
    assert.ok(await page.evaluate(()=>pendingRecord(state.responses.at(-1).eid)));
    if (android) {
      assert.ok(await page.evaluate(()=>placePendingRecord(state.responses.at(-1).eid)));
      await emit('backButton');
      assert.equal(await page.evaluate(()=>pendingPlacement),null);
    }
    await reply('complete',latest);
    assert.deepEqual(await counts(),[initial[0]+3,1],'Duplicate completion');
    await idle();

    const {start,ring,sites,tally}=await page.evaluate(()=>{
      const start=Date.now()+3600000;
      const schedule=(sid,minutes,extra={})=>({sid,startAt:new Date(start+minutes*60000).toISOString(),
        repeats:[{every:1,unit:'minutes'}],endsAfter:1,...extra});
      const g=newGroup('circuit','Private ring',schedule('ring',0,{endsAfter:2}));
      g.rotation.state='placing';
      const sites=[20,30].map(x=>addEntry(x,40,{gid:g.gid,noEvent:true}).id);
      closeCircuit(g);setLoopCount(g,1);
      const ask=newGroup('tally','Manual amount',schedule('ask',2,{amountMode:'ask'}));
      ask.schedule.targetMid=addEntry(25,20,{gid:ask.gid,noEvent:true}).id;
      const course=newGroup('countdown','Course',schedule('course',3));
      course.start=2;
      const tally=newGroup('tally','Private tally',schedule('fixed',4,{endsAfter:2,amountMode:'fixed',amount:5}));
      tally.schedule.targetMid=addEntry(25,30,{gid:tally.gid,noEvent:true}).id;
      const overlap=newGroup('series','Same schedule',schedule('overlap',6,{endsAfter:2}));
      changeReminderInstance(overlap,overlap.schedule.startAt,'moved',new Date(start+7*60000).toISOString());
      save();
      return {start,ring:g.gid,sites,tally:tally.gid};
    });
    const at=n=>start+n*60000;
    await wait('ordered alerts',()=>alertAt(start)?.extra.token && alertAt(at(4))?.extra.token);
    await idle();
    const stale=alertAt(start),blockedTurn=alertAt(at(1)),manual=alertAt(at(2));
    assert.equal(blockedTurn.actionTypeId,'jabbity.reply.v2.open');
    assert.equal(manual.actionTypeId,'jabbity.reply.v2.amount');
    assert.match(manual.body,/Enter amount in/);
    const overlapping=[...queue.values()].filter(n=>n.extra.when===at(7));
    assert.equal(overlapping.length,2,'Two times in the same series overlap');
    assert.equal(new Set(overlapping.map(n=>n.extra.token)).size,2);
    assert.ok(overlapping.every(n=>n.actionTypeId==='jabbity.reply.v2.series'));
    assert.match(stale.body,/Site 1/);
    assert.equal(stale.actionTypeId,'jabbity.reply.v2.circuit');
    assert.equal(alertAt(at(3)).actionTypeId,'jabbity.reply.v2.countdown');
    assert.match(alertAt(at(4)).body,/Amount · 5 /);
    assert.ok(sites.every(mid=>!JSON.stringify(stale).includes(mid)));
    // Change only the projected site. Same notification id, different token.
    await page.evaluate(gid=>{groupById(gid).rotation.order.reverse();save();},ring);
    await wait('retargeted alert',()=>alertAt(start)?.extra.token && alertAt(start).extra.token!==stale.extra.token);
    await idle();
    await setTime(start+1000);
    await reply('complete',stale);
    assert.deepEqual(await counts(),[initial[0]+3,1]);
    await reply('skip',alertAt(start));
    await wait('next site actionable',()=>alertAt(at(1))?.extra.token);
    await idle();
    assert.deepEqual(await page.evaluate(()=>{const r=state.responses.at(-1);return [r.kind,r.mid,r.review,r.pos];}),
      ['ignored',sites[1],true,1]);
    await setTime(at(1)+1000);
    await reply('complete',blockedTurn);
    assert.deepEqual(await counts(),[initial[0]+4,1]);
    await reply('complete',alertAt(at(1)));
    assert.equal(await page.evaluate(()=>state.events.at(-1).mid),sites[0]);
    await idle();
    await setTime(at(2)+1000);
    await reply('complete',manual);
    assert.deepEqual(await counts(),[initial[0]+5,2]);
    await setTime(at(3)+1000);
    await reply('complete',alertAt(at(3)));
    assert.deepEqual(await page.evaluate(()=>[state.events.at(-1).courseStep,state.events.at(-1).pendingLocation]),[1,true]);
    await idle();
    const fixed=alertAt(at(4)),nextFixed=alertAt(at(5));
    await setTime(at(4)+1000);
    await page.evaluate(gid=>{groupById(gid).schedule.amount=7;save();},tally);
    await reply('complete',fixed);
    assert.deepEqual(await counts(),[initial[0]+6,3],'Changed amount must require review');
    await wait('updated tally amount',()=>alertAt(at(5))?.extra.token!==nextFixed.extra.token);
    await idle();
    const current=alertAt(at(5));
    await setTime(at(5)+1000);
    await reply('complete',current);
    assert.deepEqual(await counts(),[initial[0]+7,4]);
    assert.deepEqual(await page.evaluate(gid=>{
      const event=state.events.at(-1);
      return [event.mid===groupById(gid).schedule.targetMid,event.amount];
    },tally),[true,7]);
    await page.evaluate(()=>undo());
    await reply('complete',current);
    assert.deepEqual(await counts(),[initial[0]+6,3],'Undo must not reactivate a spent notification');

    // Detailed notifications show the amount and unit but never silently record an amount
    // when entry is required. Edits to a site replace the old reply token.
    const measured=await page.evaluate(start=>{
      const create=(type,minute,mode,value)=>{
        const g=newGroup(type,'Private '+type,{sid:'measured-'+type,endsAfter:1,
          startAt:new Date(start+minute*60000).toISOString()});
        g.quantity={unit:'Private units',mode,missing:'exclude'};
        if (value!=null) g.quantity.value=value;
        return g;
      };
      const ask=create('series',10,'ask',2.5);
      const site=create('circuit',11,'default',5);
      const a=addEntry(30,40,{gid:site.gid,noEvent:true});
      addEntry(36,40,{gid:site.gid,noEvent:true});
      a.quantity={value:3.25,unit:'Private units'};
      const course=create('countdown',12,'ask');
      course.start=1;
      save();
      return {ask:ask.gid,mid:a.id,course:course.gid};
    },start);
    await wait('quantity alerts',()=>[10,11,12].every(n=>alertAt(at(n))?.extra.token));
    await idle();
    const askTime=alertAt(at(10)),oldSite=alertAt(at(11));
    assert.match(askTime.body,/Suggested 2.5 Private units/);
    assert.match(oldSite.body,/Amount · 3.25 Private units/);
    await setTime(at(10)+1000);
    await page.evaluate(gid=>window.promptQuantity(groupById(gid),null,()=>{}),measured.ask);
    await reply('complete',askTime);
    assert.ok(await page.evaluate(()=>window.quantityPromptOpen()));
    if (android) await emit('backButton');
    else await page.locator('#quantity-cancel').click();
    await panel.locator('.reply-quantity').waitFor();
    assert.deepEqual(await counts(),[initial[0]+6,3]);
    assert.equal(await panel.locator('.reply-quantity').inputValue(),'');
    await panel.locator('.reply-quantity').fill('0');
    await reply('complete',askTime);
    assert.equal(await panel.locator('.reply-quantity').inputValue(),'0','A late action discarded typed input');
    await panel.locator('.mark-done').click();
    assert.deepEqual(await page.evaluate(()=>state.events.at(-1).quantity),{value:0,unit:'Private units'});
    await idle();
    await page.evaluate(mid=>{byId(mid).quantity.value=4.125;save();},measured.mid);
    await wait('new site default',()=>alertAt(at(11))?.extra.token && alertAt(at(11)).extra.token!==oldSite.extra.token);
    await idle();
    const updatedSite=alertAt(at(11));
    await setTime(at(11)+1000);
    await reply('complete',oldSite);
    assert.deepEqual(await counts(),[initial[0]+7,4]);
    await reply('complete',updatedSite);
    assert.deepEqual(await page.evaluate(()=>[state.events.at(-1).mid,state.events.at(-1).quantity]),
      [measured.mid,{value:4.125,unit:'Private units'}]);
    await idle();
    await setTime(at(12)+1000);
    await reply('complete',alertAt(at(12)));
    await panel.locator('.reply-quantity').waitFor();
    assert.equal(await page.evaluate(gid=>courseProgress(groupById(gid)),measured.course),0);
    await panel.locator('.reply-omit').click();
    await panel.locator('.mark-done').click();
    assert.deepEqual(await page.evaluate(gid=>[courseProgress(groupById(gid)),'quantity' in state.events.at(-1)],
      measured.course),[1,false]);

    // Both original slots of a moved same-schedule overlap are independently
    // answerable, even after the time is well in the past.
    const beforeOverlap=await counts();
    await reply('skip',overlapping[0]);
    await reply('skip',overlapping[1]);
    assert.deepEqual(await counts(),[beforeOverlap[0]+3,beforeOverlap[1]],'Two skips plus preservation of the earlier move');
    assert.equal(new Set(await page.evaluate(()=>state.responses.slice(-3).filter(r=>r.kind==='ignored').map(r=>r.at))).size,2);
    // A review of an existing measured record presents its actual quantity,
    // not a new dosage, and Mark reviewed never creates another event.
    const reviewAt=await page.evaluate(()=>{
      const record=state.events.find(e=>e.quantity?.value===4.125);
      const owner=groupById(record.gid), marker=byId(record.mid);
      marker.label='Measured site';
      const when=Date.now()+60000;
      owner.followUps.push(Jab.clean('followUp',{rid:'review-measurement',eid:record.eid,mid:record.mid,
        title:'Check measurement',schedule:{sid:'review-measurement',startAt:new Date(when).toISOString(),endsAfter:1,purpose:'review'}}));
      save();return when;
    });
    await wait('record review notification',()=>!!alertAt(reviewAt));
    const reviewAlert=alertAt(reviewAt);
    assert.equal(reviewAlert.actionTypeId,'jabbity.reply.v2.review');
    assert.match(reviewAlert.body,/Review record/);
    assert.match(reviewAlert.body,/Check measurement/);
    assert.match(reviewAlert.body,/4.125 Private units/);
    // Reply records from the previous APK used identity without a separate
    // occurrence key or notification ID. Retain safe replies during upgrade.
    await page.evaluate(token=>{
      const k='jabbity.alerts.v1.replies', saved=JSON.parse(localStorage.getItem(k));
      const row=saved.find(r=>r.token===token);
      saved[saved.indexOf(row)]={identity:row.identity,when:row.when,token:row.token};
      localStorage.setItem(k,JSON.stringify(saved));
    },reviewAlert.extra.token);
    await setTime(reviewAt+1000);
    const beforeReview=await counts();
    await reply('complete',reviewAlert);
    assert.deepEqual(await counts(),[beforeReview[0]+1,beforeReview[1]]);
    await reply('complete',reviewAlert);
    assert.deepEqual(await counts(),[beforeReview[0]+1,beforeReview[1]]);
    await page.evaluate(()=>openReminders({alerts:true}));
    await idle();
    await tap('Turn off alerts');
    await wait('cancel including test', async () => queue.size === 0 && await button('Enable phone alerts').isVisible());
    assert.equal(await page.evaluate(()=>localStorage.getItem('jabbity.alerts.v1.replies')),null);

    // Web storage loss, then an interrupted native write. Both should recover a valid copy.
    const recover = async () => {
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await loaded();
      assert.equal(await page.evaluate(() => JabbityNative.platform), platform);
      assert.equal(await page.evaluate(() => state.groups[0].name), 'Private group');
      assert.ok(await page.locator('#device-recovered').isVisible());
    };
    const hasCopy = name => [...files].find(([k,v]) => k.startsWith('DATA/') && v.includes(name));
    await wait('verified mirror', () => hasCopy('Private group'));
    await recover();
    assert.ok(await page.evaluate(() => window.jabbityShareFile(new Blob(['Hello']), 'export.json')));
    assert.match(os.shared[0], /^file:\/\/\/CACHE\/exports\/.+\/export\.json$/);
    await page.evaluate(() => {state.groups[0].name = 'Interrupted edit'; save();});
    await wait('second generation', () => hasCopy('Interrupted edit'));
    files.set(hasCopy('Interrupted edit')[0], '{partial');
    await recover();
    await page.evaluate(() => {
      showView('settings'); showSetPage('Data'); eraseAll();
      document.getElementById('confirm-yes').click();
    });
    await wait('native erase', async () => !hasCopy('Private group') && !hasCopy('{partial') &&
      await page.evaluate(() => localStorage.getItem('jabbity.erase-pending') === null));
    assert.deepEqual(errors, []);
    console.log(platform + ' bridge passed permissions, scheduling, guarded replies, routing, recovery, sharing and erase checks.');
  } finally { await browser.close(); }
}

module.exports={bridgeSource,phone};
if (require.main===module) (async () => {
  await run('android');
  await run('ios');
})().catch(e => { console.error(e); process.exitCode = 1; });
