// Browser-level checks for the shared log, backup, restore and undo paths.
// The test runner provides the local HTTP origin and Chromium executable.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

const url = process.env.TEST_URL || 'http://127.0.0.1:8765/';
const executablePath = process.env.CHROMIUM_PATH || '/usr/bin/chromium';

(async () => {
  const browser = await chromium.launch({ executablePath });
  const errors = [];
  try {
    async function open(context) {
      const page = await (context || await browser.newContext({ serviceWorkers: 'block' })).newPage();
      page.on('pageerror', err => errors.push(err.message));
      await page.goto(url);
      return page;
    }

    const page = await open();
    const log = await page.evaluate(() => {
      state.settings.walkthroughSeen = true;
      state.settings.theme = 'dark';
      const marker = addEntry(5, 7);
      marker.label = 'Left side';
      marker.size = 3;
      state.groups[0].schedule = Jab.clean('schedule', { startAt: marker.created, dayClock: 'local' });
      handleOccurrence(state.groups[0], marker.created, 'actioned', state.events[0].eid);
      save();
      return [marker.id, state.events[0].eid, state.settings.changesSince];
    });
    await page.reload();
    assert.deepEqual(await page.evaluate(() => [
      state.entries[0].id, state.events[0].eid, state.settings.changesSince, state.entries[0].size,
      state.occurrences[0].eid, state.groups[0].schedule.dayClock, storeRefused()
    ]), [...log, 3, log[1], 'local', false]);

    // Read the actual download. A local PIN must stay on this device.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(async () => {
        state.settings.lock = { salt: 'test', hash: 'device-only' };
        await exportBackup();
        state.settings.lock = null;
        save();
      })
    ]);
    const file = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    assert.equal(file.events[0].eid, log[1]);
    assert.ok(!('lock' in file.settings) && !('autoBackupOn' in file.settings));
    file.settings.lock = { salt: 'foreign', hash: 'not-local' };
    file.settings.autoBackupOn = true;

    assert.deepEqual(await page.evaluate(async data => {
      state.settings.theme = 'light';
      addEntry(10, 20);
      const restore = importPayloadText(JSON.stringify(data));
      settleConfirm('yes');
      await restore;
      const summary = () => [state.entries.length, state.events.length, state.settings.theme,
        state.occurrences.length, state.settings.lock, state.settings.autoBackupOn,
        state.entries.some(m => 'events' in m)];
      const after = summary();
      undo();
      const back = summary();
      save(); // a settings-only save after undo must preserve redo
      redo();
      return [after, back, summary()];
    }, file), [
      [1, 1, 'dark', 1, null, false, false],
      [2, 2, 'light', 1, null, false, false],
      [1, 1, 'dark', 1, null, false, false]
    ]);

    // A merge may bring a new event for an existing marker. Repeating the
    // same import is idempotent, including two ids for the same answered slot.
    assert.deepEqual(await page.evaluate(async data => {
      data.events.push({ ...data.events[0], eid: 'new-record' });
      data.occurrences[0].oid = 'answered-elsewhere';
      for (let i = 0; i < 2; i++) {
        const merge = importPayloadText(JSON.stringify(data));
        settleConfirm('extra');
        await merge;
      }
      return [state.entries.length, state.events.length, state.occurrences.length];
    }, file), [1, 2, 1]);
    await page.reload();
    assert.equal(await page.evaluate(() => state.events.length), 2);

    // Copies that would silently lose data must not reach a Replace prompt.
    assert.equal(await page.evaluate(async data => {
      const before = localStorage.getItem(STORE_KEY);
      for (const bad of [
        { ...data, events: null }, { ...data, entries: [data.entries[0], data.entries[0]] },
        { ...data, events: [{ ...data.events[0], at: 'broken' }] }, { ...data, settings: null },
        { ...data, store: SCHEMA + 1 }, { ...data, groups: [] }
      ]) {
        const p = importPayloadText(JSON.stringify(bad));
        if (!$('confirm-overlay').hidden) { settleConfirm(false); return false; }
        await p;
      }
      histPast.push('invalid JSON');
      undo();
      return !histApplying && localStorage.getItem(STORE_KEY) === before && state.events.length === 2;
    }, file), true);

    // Keep the events of a deleted marker, even when no markers remain.
    assert.deepEqual(await page.evaluate(async () => {
      const gid = state.groups[0].gid;
      const id = state.entries[0].id;
      dropEventMarker(id); deleteEntry(id);
      state.settings.autoBackupOn = true;
      save();
      await flushAutoBackup();
      const text = await readSafetyCopy();
      const copies = await listSafetyCopies();
      state.settings.autoBackupOn = false;
      save();
      addEntry(40, 30);
      const restore = importPayloadText(text);
      settleConfirm('yes');
      await restore;
      return [copies.length, state.entries.length, state.events.length,
        state.events.every(v => v.mid === NO_MARKER_ID && v.gid === gid),
        state.occurrences.length, state.settings.autoBackupOn];
    }), [1, 0, 2, true, 1, false]);

    // Store pressure retries the primary log first, then makes best effort
    // to fit a shorter undo stack. A hard failure cannot commit a restore.
    assert.deepEqual(await page.evaluate(async data => {
      const original = Storage.prototype.setItem;
      let saves = 0, attempts = 0;
      window.addEventListener('jabbity:saved', () => saves++);
      Storage.prototype.setItem = function (key, text) {
        if (key === STORE_KEY && ++attempts === 1) throw new DOMException('test', 'QuotaExceededError');
        return original.call(this, key, text);
      };
      addEntry(12, 22);
      const saved = localStorage.getItem(STORE_KEY);
      const undoSize = histPast.length;
      const previous = state.entries[0].id;
      Storage.prototype.setItem = function (key, text) {
        if (key === STORE_KEY) throw new DOMException('denied', 'SecurityError');
        return original.call(this, key, text);
      };
      const restore = importPayloadText(JSON.stringify(data));
      settleConfirm('yes');
      await restore;
      const result = [attempts, saves, state.entries[0].id === previous, localStorage.getItem(STORE_KEY) === saved,
        histPast.length === undoSize, !$('storage-fail-banner').hidden];
      Storage.prototype.setItem = original;
      save();
      return [...result, $('storage-fail-banner').hidden];
    }, file), [2, 1, true, true, true, true, true]);

    // A second tab that missed an edit must never overwrite it or erase it.
    const tab = await open(page.context());
    const stored = await page.evaluate(() => {
      addEntry(13, 24);
      return localStorage.getItem(STORE_KEY);
    });
    assert.equal(await tab.evaluate(async expected => {
      let saves = 0;
      window.addEventListener('jabbity:saved', () => saves++);
      addEntry(33, 44);
      await eraseAll();
      return storeStale && !saves && !$('storage-fail-banner').hidden &&
        localStorage.getItem(STORE_KEY) === expected;
    }, stored), true);
    await tab.close();

    // The original copy survives an unsuccessful erase. A successful erase
    // resets the undo baseline and leaves the first new tap undoable.
    assert.deepEqual(await page.evaluate(async () => {
      const original = Storage.prototype.removeItem;
      const before = localStorage.getItem(STORE_KEY);
      let clears = 0;
      window.addEventListener('jabbity:cleared', () => clears++);
      Storage.prototype.removeItem = function (key) {
        if (key === STORE_KEY) throw new DOMException('denied', 'SecurityError');
        return original.call(this, key);
      };
      const err = eraseAll(); settleConfirm('yes'); await err;
      const remained = !clears && state.entries.length === 2 && localStorage.getItem(STORE_KEY) === before;
      Storage.prototype.removeItem = original;
      const clearing = eraseAll(); settleConfirm('yes');
      const timer = setInterval(() => {
        if (!$('confirm-overlay').hidden) settleConfirm('yes');
      }, 10);
      try { await clearing; } finally { clearInterval(timer); }
      const count = (await listSafetyCopies()).length;
      addEntry(44, 12); undo();
      return [remained, clears, count, state.entries.length, state.events.length];
    }), [true, 1, 0, 0, 0]);

    // A malformed log carrying the current version must still be protected.
    const broken = await page.evaluate(() => {
      const raw = JSON.stringify({ schema: SCHEMA, entries: [] });
      localStorage.setItem(STORE_KEY, raw);
      return raw;
    });
    await page.reload();
    assert.equal(await page.evaluate(raw => {
      save();
      return storeUnreadable && !storeStale && localStorage.getItem(STORE_KEY) === raw;
    }, broken), true);

    // A pending write must not mark a later edit as backed up or swallow it.
    const slow = await open();
    assert.deepEqual(await slow.evaluate(async () => {
      let release;
      const writes = [];
      writeSafetyCopy = text => {
        writes.push(JSON.parse(text).events.length);
        return writes.length === 1 ? new Promise(resolve => { release = resolve; }) : true;
      };
      state.settings.autoBackupOn = true;
      addEntry(5, 5);
      const first = flushAutoBackup();
      addEntry(7, 7);
      flushAutoBackup();
      release(true);
      await first;
      if (autoWriting) await autoWriting;
      const n = state.settings.changesSince;
      state.settings.lastBackupAt = null;
      window.jabbityShareFile = async () => false;
      await exportBackup();
      return [writes, n, state.settings.lastBackupAt];
    }), [[1, 2], 0, null]);

    // A denied initial read must never be treated as a verified empty log.
    const denied = await browser.newContext({ serviceWorkers: 'block' });
    await denied.addInitScript(() => {
      const read = Storage.prototype.getItem;
      localStorage.setItem('jabbity.v1', 'protected original');
      Storage.prototype.getItem = function (key) {
        if (key === 'jabbity.v1') throw new DOMException('denied', 'SecurityError');
        return read.call(this, key);
      };
      window.restoreRead = () => { Storage.prototype.getItem = read; };
    });
    const blocked = await open(denied);
    assert.equal(await blocked.evaluate(() => {
      window.restoreRead();
      addEntry(18, 33);
      return storageWarned && !$('storage-fail-banner').hidden && localStorage.getItem(STORE_KEY) === 'protected original';
    }), true);

    // OPFS can exist but reject writes. The fallback must remain discoverable
    // even after access to the normal private directory returns.
    const fallback = await open();
    assert.deepEqual(await fallback.evaluate(async () => {
      const get = navigator.storage.getDirectory;
      navigator.storage.getDirectory = async () => { throw new Error('unavailable'); };
      const marker = addEntry(23, 46);
      state.settings.autoBackupOn = true;
      save();
      await flushAutoBackup();
      navigator.storage.getDirectory = get;
      const copies = await listSafetyCopies();
      const restored = JSON.parse(await readSafetyCopy());
      state.settings.autoBackupOn = false;
      save();
      await deleteSafetyCopy(copies[0].id);
      return [copies.length, restored.entries[0].id === marker.id, await readSafetyCopy()];
    }), [1, true, null]);

    // A substantial history should remain intact after reducing the budget.
    const large = await open();
    await large.evaluate(() => {
      state.settings.walkthroughSeen = true;
      addEntry(20, 20);
      const first = state.events[0];
      state.events = Array.from({ length: 8000 }, (_, i) => ({
        ...first, eid: 'record-' + i, amount: i % 1000 + 1
      }));
      save();
      state.settings.storageMb = 1;
      state.entries[0].label = 'Change at a reduced budget';
      save();
    });
    await large.reload();
    assert.deepEqual(await large.evaluate(() => [
      state.events.length, state.events.at(-1).amount, state.entries[0].label,
      overBudget, storeRefused(), storageWarned, localStorage.getItem(UNDO_KEY)
    ]), [8000, 1000, 'Change at a reduced budget', true, false, false, null]);

    assert.deepEqual(errors, []);
    console.log('Persistence passed • reload, backup, replace, merge, undo, orphan history, storage failure, stale tabs, erase and concurrent writes');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
