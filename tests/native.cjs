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
  App: 'addListener removeListener minimizeApp',
  SystemBars: 'setStyle',
  Share: 'share',
  LocalNotifications: 'getAll areEnabled listChannels checkPermissions requestPermissions ' +
    'checkExactNotificationSetting changeExactNotificationSetting schedule cancel ' +
    'removeAllDeliveredNotifications addListener removeListener'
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
  const files = new Map(), queue = new Map(), listeners = new Map(), calls = [];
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
      case 'LocalNotifications.getAll':
        assert.equal(options.state, 'SCHEDULED');
        return {notifications:[...queue.values()]};
      case 'LocalNotifications.cancel':
        for (const {id} of options.notifications) queue.delete(id);
        break;
      case 'LocalNotifications.schedule': {
        const add = () => options.notifications.forEach(n => queue.set(n.id, n));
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
  return {files, queue, listeners, calls, state, receive};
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
    const {files, queue, listeners, calls, state:os, receive} = phone(android);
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

    await page.goto('https://localhost/');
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
    await wait('queue confirmed', async () => (await panel.locator('.alert-status').innerText()).includes('60 alert times queued'));
    assert.equal(await panel.locator('.alert-error').textContent(), '');
    assert.ok(!calls.includes('LocalNotifications.changeExactNotificationSetting'));
    assert.equal(new Set([...queue.values()].map(n => n.schedule.at)).size, 60);
    for (const n of queue.values()) {
      assert.equal(n.isExactNotification, false);
      assert.equal(n.schedule.allowWhileIdle, true);
      assert.ok(Date.parse(n.schedule.at) > Date.now());
      assert.equal(n.extra.when, Date.parse(n.schedule.at));
      assert.ok(!JSON.stringify(n).includes('Private group'));
      if (!android) assert.equal(n.sound, 'reminder.wav');
    }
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
    const group = panel.locator('.alert-group[data-status]');
    await group.click();
    assert.equal(await group.getAttribute('aria-pressed'),'false');
    await wait('mute', async () => queue.size === 1 && (await panel.locator('.alert-status').innerText()).includes('No future alerts'));
    assert.ok(queue.has(test.id));
    await idle();
    await group.click();
    assert.equal(await group.getAttribute('aria-pressed'),'true');
    await wait('unmute', async () => queue.size === 61 && (await panel.locator('.alert-status').innerText()).includes('60 alert times queued'));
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
    await wait('bounded resume', async () => queue.size === 4 && (await panel.locator('.alert-status').innerText()).includes('3 alert times queued'));
    // Two groups have exactly the same three due times. Keep a single alert for each.
    await page.evaluate(() => { newGroup('series', 'Also private', state.groups[0].schedule); save(); });
    await panel.locator('.alert-group').nth(1).waitFor();
    await tap('Check again');
    await idle();
    assert.equal(queue.size, 4);
    // A separate one-off shares no identity with the group's three times.
    // Installing, snoozing and removing it must change the OS queue as well.
    const extraAt=await page.evaluate(()=>{
      const when=Date.now()+50000, g=state.groups[0];
      g.followUps=[Jab.clean('followUp',{rid:'one',title:'Private follow up',schedule:{
        startAt:new Date(when).toISOString(),endsAfter:1}})];
      save();return when;
    });
    const hasTime=t=>[...queue.values()].some(n=>n.extra.when===t);
    await wait('independent alert',()=>queue.size===5 && hasTime(extraAt));
    assert.ok(!JSON.stringify([...queue.values()]).includes('Private follow up'));
    await emit('localNotificationActionPerformed',{actionId:'tap',notification:{extra:{when:extraAt}}});
    await wait('linked notification',()=>panel.locator('.agenda-item').count().then(n=>n===1));
    await panel.locator('.manage-reminder').click();
    await panel.locator('.snooze').first().click();
    await wait('one snooze',()=>queue.size===5 && !hasTime(extraAt) && hasTime(extraAt+600000));
    await page.evaluate(()=>openReminders({mode:'schedules'}));
    const one=panel.locator('.agenda-series').filter({hasText:'Private follow up'});
    await one.locator('.remove-reminder').click();
    await page.locator('#confirm-yes').click();
    await page.locator('#confirm-no').click();
    assert.ok(hasTime(extraAt+600000));
    await one.locator('.remove-reminder').click();
    await page.locator('#confirm-yes').click();
    await page.locator('#confirm-yes').click();
    await wait('delete independent alert',()=>queue.size===4 && !hasTime(extraAt+600000));
    await panel.locator('#alert-options summary').click();
    await tap('Turn off alerts');
    await wait('cancel including test', async () => queue.size === 0 && await button('Enable phone alerts').isVisible());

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
    console.log(platform + ' bridge passed permission, scheduling, routing, recovery, sharing and erase checks.');
  } finally { await browser.close(); }
}

(async () => {
  await run('android');
  await run('ios');
})().catch(e => { console.error(e); process.exitCode = 1; });
