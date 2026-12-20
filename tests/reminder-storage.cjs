'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
  const url = process.env.TEST_URL || 'http://127.0.0.1:8765/';
  const errors = [];
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'Australia/Sydney' });
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    // Use a pre-reminder schema 12 log. No slot edits or schedule ids exist.
    const legacy = await page.evaluate(() => {
      state.settings.walkthroughSeen = true;
      const g = state.groups[0];
      g.schedule = Jab.clean('schedule', { startAt: '2034-05-01T08:00:00.000Z' });
      const answer = { oid: 'legacy', gid: g.gid, at: g.schedule.startAt, eid: null, handled: 'ignored' };
      state.occurrences.push(answer);
      const raw = JSON.parse(JSON.stringify(state));
      raw.schema = 12;
      delete raw.responses;
      delete raw.groups[0].followUps;
      delete raw.groups[0].schedule.changes;
      raw.settings.privacyScreen = true;
      localStorage.setItem(STORE_KEY, JSON.stringify(raw));
      return { ...raw, app: 'jabbity', store: raw.schema, schema: 1 };
    });
    await page.reload();
    assert.deepEqual(await page.evaluate(() => {
      const g = state.groups[0];
      return [state.schema, storeRefused(), g.followUps, g.schedule.changes, !!g.schedule.sid,
        !!state.occurrences[0].sid, 'privacyScreen' in state.settings];
    }), [13, false, [], [], false, false, false]);

    // Factories and schema cleaners must create independent arrays and objects.
    assert.equal(await page.evaluate(() => {
      const a = defaultSettings(), b = defaultSettings();
      a.quickTimes[0].on = false;
      a.zoomViews[0].label = 'Changed';
      a.view.front.s = 7;
      const s = Jab.clean('schedule', {});
      const one = Jab.clean('group', { gid: 'one', schedule: s });
      const two = Jab.clean('group', { gid: 'two', schedule: s });
      one.followUps.push(Jab.clean('followUp', { rid: 'two', title: 'Later', schedule: s }));
      one.schedule.changes.push({});
      one.schedule.repeats[0].every = 5;
      one.suppress.caption = true;
      return b.quickTimes[0].on && b.zoomViews[0].label !== 'Changed' && b.view.front.s === 1 &&
        a.view.back.s === 1 && two.followUps.length === 0 && !two.suppress.caption &&
        two.schedule.repeats[0].every === 1 && !two.schedule.changes.length &&
        !one.followUps[0].schedule.changes.length && !s.changes.length;
    }), true);

    // Five kinds, offset-normalised original times, primary schedule replacements
    // and historical references to markers or events that no longer exist.
    const rich = await page.evaluate(async () => {
      const g = state.groups[0];
      const at = i => new Date(Date.UTC(2034, 4, i, 8)).toISOString();
      const changes = ['moved', 'snoozed', 'actioned', 'ignored', 'deleted'].map((kind, i) => ({
        at: at(i + 1), to: i < 2 ? at(i + 6) : null, kind, changedAt: at(1)
      }));
      const schedule = Jab.clean('schedule', { sid: 'main', startAt: at(1), changes, dayClock: 'local' });
      g.schedule = null;
      state.occurrences = [];
      g.followUps = [
        { rid: 'group', title: 'Group reminder', schedule },
        { rid: 'marker', title: 'Former marker', mid: 'gone-marker', schedule },
        { rid: 'record', title: 'Former record', mid: 'moved-marker', eid: 'gone-record', schedule }
      ].map(item => Jab.clean('followUp', item));
      state.settings.autoBackupOn = true;
      save();
      await flushAutoBackup();
      const safety = JSON.parse(await readSafetyCopy());
      state.settings.autoBackupOn = false;
      g.schedule = schedule;
      state.occurrences.push({ gid: g.gid, oid: 'one', sid: 'main', at: at(1), handled: 'actioned', eid: null });
      const saved = save();
      return { saved, groups: state.groups, occurrences: state.occurrences,
        safety: safety.groups[0].followUps.length, problems: Jab.validate(state) };
    });
    assert.ok(rich.saved);
    assert.equal(rich.safety, 3);
    assert.deepEqual(rich.problems, []);
    const current = () => page.evaluate(() => ({ groups: state.groups, occurrences: state.occurrences }));
    const expected = { groups: rich.groups, occurrences: rich.occurrences };
    await page.reload();
    assert.deepEqual(await current(), expected);
    await page.evaluate(() => undo());
    assert.equal((await current()).groups[0].schedule, null);
    await page.evaluate(() => redo());
    assert.deepEqual(await current(), expected);

    const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportBackup())]);
    const file = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    assert.deepEqual(file.groups, expected.groups);
    assert.ok(!('privacyScreen' in file.settings));
    const restore = async (data, choice = 'yes') => {
      const result = await page.evaluate(async ([incoming, answer]) => {
        const p = importPayloadText(JSON.stringify(incoming));
        if ($('confirm-overlay').hidden) return false;
        settleConfirm(answer);
        await p;
        return true;
      }, [data, choice]);
      assert.equal(result, true, 'Valid import must show its preview');
    };
    await restore(legacy);
    assert.equal((await current()).groups[0].followUps.length, 0);
    await page.evaluate(() => undo());
    assert.deepEqual(await current(), expected);
    await restore(file);
    await page.reload();
    assert.deepEqual(await current(), expected);

    // Merge a backup into groups that already exist, including one without
    // a primary schedule. A moved follow-up stays in its current group.
    const localSecond = await page.evaluate(() => {
      const second = newGroup('series', 'Second');
      save();
      return second;
    });
    const beforeMerge = await current();
    const incoming = structuredClone(file);
    const main = incoming.groups[0];
    const extra = { at: '2034-05-19T18:00:00+10:00', kind: 'deleted', to: null, changedAt: '2034-05-19T10:00:00.000Z' };
    main.schedule.changes[0].kind = 'snoozed';
    main.schedule.changes.push(extra);
    main.followUps[0].title = 'Conflicting title';
    main.followUps[0].schedule.changes.push(extra);
    main.followUps.push({ ...structuredClone(main.followUps[1]), rid: 'new' });
    const moved = main.followUps.splice(1, 1)[0];
    moved.schedule.changes.push(extra);
    incoming.groups.push({ ...localSecond, schedule: structuredClone(main.schedule) });
    incoming.groups.push({ ...localSecond, name: 'Third', gid: 'third', followUps: [moved] });
    // Same group and time but different schedule generations are separate answers.
    incoming.occurrences.push({ ...incoming.occurrences[0], oid: 'prior', sid: 'prior' });
    incoming.occurrences.push({ ...incoming.occurrences[0], oid: 'legacy', sid: null });
    await restore(incoming, 'extra');
    const merged = await current();
    const [first, second, third] = merged.groups;
    assert.deepEqual(first.followUps.map(f => f.rid), ['group', 'marker', 'record', 'new']);
    assert.equal(first.followUps[0].title, 'Group reminder');
    assert.equal(first.schedule.changes[0].kind, 'moved');
    assert.equal(first.schedule.changes.length, 6);
    assert.equal(first.schedule.changes.at(-1).at, '2034-05-19T08:00:00.000Z');
    assert.deepEqual(first.followUps.map(f => f.schedule.changes.length), [6, 6, 5, 5]);
    assert.equal(second.schedule.changes.length, 6);
    assert.deepEqual(third.followUps, []);
    assert.deepEqual(merged.occurrences.map(o => o.sid || null), ['main', 'prior', null]);
    await restore(incoming, 'extra');
    assert.deepEqual(await current(), merged);
    await page.evaluate(() => undo());
    assert.deepEqual(await current(), beforeMerge);
    await page.evaluate(() => redo());
    await page.reload();
    assert.deepEqual(await current(), merged);
    const older = structuredClone(incoming);
    older.groups[0].schedule.sid = 'prior';
    older.groups[0].schedule.changes.push({ ...extra, at: '2034-06-01T08:00:00Z' });
    await restore(older, 'extra');
    assert.deepEqual(await current(), merged);

    const integrity = await page.evaluate(async () => {
      const initial = localStorage.getItem(STORE_KEY);
      const clean = JSON.stringify(backupPayload());
      const malformed = [
        g => g.followUps.push(g.followUps[0]),
        (g, groups) => groups[1].followUps.push(g.followUps[0]),
        g => g.followUps[0].title = 'x'.repeat(81),
        g => g.followUps[0].mid = 7,
        g => g.followUps[0].eid = '',
        g => g.followUps[0].schedule = null,
        g => g.schedule.sid = 42,
        g => g.schedule.endsAfter = -1,
        g => g.schedule.allowance = 101,
        g => g.schedule.neverAsk = 0,
        g => g.followUps[0].schedule.dayClock = 'invalid',
        g => g.schedule.changes[1].kind = 'misspelled',
        g => g.schedule.changes[0].to = null,
        g => g.schedule.changes[2].to = g.schedule.startAt,
        g => g.followUps[0].schedule.changes[2].changedAt = '2030-02-30T00:00:00Z',
        g => g.followUps[0].schedule.changes[1].at = 'invalid',
        g => g.schedule.changes[1].at = '2034-05-01T18:00:00+10:00',
        g => g.followUps = Array.from({ length: 501 }, (_, n) => ({ ...g.followUps[0], rid: 'e' + n })),
        g => g.schedule.changes = Array(10001).fill(g.schedule.changes[0])
      ];
      for (const change of malformed) {
        const data = JSON.parse(clean);
        change(data.groups[0], data.groups);
        const p = importPayloadText(JSON.stringify(data));
        if (!$('confirm-overlay').hidden) { settleConfirm(false); return 'unexpected prompt'; }
        await p;
      }
      // A valid source with too many new reminders to merge must be atomic.
      const large = JSON.parse(clean);
      large.groups[0].followUps = Array.from({ length: 500 }, (_, n) => ({
        ...large.groups[0].followUps[0], rid: 'new-' + n
      }));
      const pending = importPayloadText(JSON.stringify(large));
      if ($('confirm-overlay').hidden) return 'at-limit source rejected';
      settleConfirm('extra');
      await pending;
      const group = state.groups[0];
      group.followUps.push(group.followUps[0]);
      const blocked = !save() && !$('storage-fail-banner').hidden;
      group.followUps.pop();
      const safe = localStorage.getItem(STORE_KEY) === initial;
      const recovered = save() && $('storage-fail-banner').hidden;
      return [malformed.length, safe, blocked, recovered];
    });
    assert.deepEqual(integrity, [19, true, true, true]);
    assert.deepEqual(await current(), merged);
    // The cap applies independently per schedule. Even an otherwise valid
    // merge must be refused if its union would exceed one schedule's limit.
    assert.deepEqual(await page.evaluate(() => {
      const incoming = JSON.parse(JSON.stringify(backupPayload()));
      const changes = Array.from({ length: Jab.limits.MAX_OCCURRENCES }, (_, i) => ({
        kind: 'ignored', to: null, at: new Date(Date.UTC(2050, 0, 1 + i)).toISOString(),
        changedAt: '2050-02-01T00:00:00.000Z'
      }));
      incoming.groups[0].schedule.changes = changes;
      incoming.groups[0].followUps[0].schedule.changes = changes;
      const decoded = decodeStore(incoming);
      const group = decoded.groups[0];
      let refused = false;
      try { mergedStore(decoded); } catch (e) { refused = e.message === 'Reminder history full'; }
      return [group.schedule.changes.length, group.followUps[0].schedule.changes.length,
        group.schedule.changes[0] !== group.followUps[0].schedule.changes[0], refused];
    }), [10000, 10000, true, true]);
    assert.deepEqual(await current(), merged);
    assert.deepEqual(errors, []);
    console.log('PASS reminder defaults, legacy data, safety copies, restore, merge, undo, slot identities and invalid input');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
