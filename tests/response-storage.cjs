'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(process.env.TEST_URL);

    // Simulate a schema 12 install, including an old undo step. One reused
    // location and one archived location must show one completed course step.
    const legacy = await page.evaluate(() => {
      const g = newGroup('countdown', 'Original course');
      const at = '2026-01-01T01:00:00.000Z', gid = g.gid;
      g.start = 5;
      g.followUps.push({ rid:'legacy', title:'Check', mid:'here', schedule:{
        repeats:[{every:1,unit:'days'}], startAt:at
      } });
      state.entries.push(...['here','old'].map((id,i) =>
        Jab.clean('marker', { gid,id,x:30,y:20,created:at,archived:!!i,seq:i+1 })));
      state.events.push(...['here','here','old'].map((mid,i) =>
        Jab.clean('event', { eid:'event'+i,mid,gid,at,created:at })));
      const data = structuredClone(state);
      data.schema = 12;
      data.settings.walkthroughSeen = true;
      data.settings.placeSeq = 2;
      delete data.responses;
      for (const item of [data.settings, ...data.groups]) {
        delete item.snooze;
        delete item.reviewSkips;
        delete item.courseProgress;
      }
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      const old = { e:data.entries, g:data.groups, l:data.rules, y:data.styles, v:data.events.slice(0,1), o:[] };
      localStorage.setItem(UNDO_KEY, JSON.stringify({ v:12,stack:[JSON.stringify(old)] }));
      return { ...data, store:12, schema:1, app:'jabbity' };
    });
    await page.reload();
    assert.deepEqual(await page.evaluate(() => {
      const g = state.groups.at(-1);
      const migrated = [state.schema, storeRefused(), g.courseProgress, state.responses, g.followUps[0].schedule.purpose,
        state.settings.snooze, state.settings.reviewSkips, g.snooze, g.reviewSkips];
      undo();
      migrated.push(state.events.length, state.groups.at(-1).courseProgress, state.responses.length);
      redo();
      return [...migrated, state.events.length];
    }), [16,false,1,[],'review',{steps:[10],end:'repeat'},
      {series:false,circuit:true,countdown:false,tally:false},null,null,1,1,0,3]);

    const snapshot = () => page.evaluate(() => {
      const p = backupPayload();
      return { responses:p.responses, snooze:p.settings.snooze, skips:p.settings.reviewSkips,
        pending:p.events.filter(e => e.pendingLocation).map(e => [e.eid,e.mid,e.placeSeq,e.courseStep]),
        groups:p.groups.map(g => [g.gid,g.snooze,g.reviewSkips,g.courseProgress,g.rotation?.skipId,g.schedule]) };
    });
    const restore = (file, answer = 'yes') => page.evaluate(async ([data,answer]) => {
      const pending = importPayloadText(JSON.stringify(data));
      if ($('confirm-overlay').hidden) throw new Error('Backup preview missing');
      settleConfirm(answer);
      await pending;
    }, [file,answer]);
    const file = await page.evaluate(async () => {
      const at = '2026-02-15T07:00:00.000Z', changedAt = '2026-02-15T07:01:00.000Z';
      const to = '2026-02-15T07:31:00.000Z';
      const cd = state.groups.at(-1);
      const circuit = newGroup('circuit', 'Circuit');
      const tally = newGroup('tally', 'Tally');
      const marker = (id,g) => Jab.clean('marker',{ id,gid:g.gid,x:40,y:30,created:at,seq:++state.settings.placeSeq });
      state.entries.push(marker('A', circuit), marker('B', circuit), marker('cup', tally));
      Object.assign(circuit.rotation, { order:['A','B'],skipId:'A' });
      cd.courseProgress = 2;
      cd.snooze = { steps:[5,15,25], end:'ask' };
      cd.reviewSkips = true;
      tally.schedule = Jab.clean('schedule', { startAt:at,sid:'amount',purpose:'activity',amountMode:'fixed',timeZone:'Australia/Sydney',
        amount:250,unit:'mL',targetMid:'cup',snooze:{ steps:[2,10],end:'repeat' },
        changes:[{at,kind:'snoozed',changedAt,to}] });
      state.settings.snooze = { steps:Array.from({length:300}, (_,i) => i+1),end:'restart' };
      state.settings.reviewSkips.series = true;
      const ev = Jab.clean('event', { eid:'pending',gid:cd.gid,mid:NO_MARKER_ID,at,created:changedAt,
        pendingLocation:true,courseStep:2,placeSeq:++state.settings.placeSeq });
      state.events.push(ev);
      const row = (g, keys) => Jab.clean('response',{ gid:g.gid, at, when:at, changedAt, title:g.name, ...keys });
      state.responses.push(
        row(cd,{id:'completed',kind:'actioned',step:2,eid:ev.eid}),
        row(circuit,{id:'skip',kind:'ignored',review:true,mid:'A',lap:1,pos:1}),
        row(tally,{id:'snooze',sid:'amount',kind:'snoozed',to,amount:250,unit:'mL',mid:'cup'})
      );
      state.settings.autoBackupOn = true;
      if (!save()) throw new Error('Save failed');
      await flushAutoBackup();
      const data = JSON.parse(await readSafetyCopy());
      state.settings.autoBackupOn = false;
      save();
      return data;
    });
    const expected = await snapshot();
    assert.equal(file.responses.length, 3);
    assert.equal(file.settings.snooze.steps.length, 300);
    assert.deepEqual(file.responses, expected.responses);
    await page.reload();
    assert.deepEqual(await snapshot(), expected);
    await restore(legacy);
    assert.equal((await snapshot()).responses.length, 0);
    await page.evaluate(() => undo());
    assert.deepEqual(await snapshot(), expected);
    await page.evaluate(() => redo());
    await restore(file);
    assert.deepEqual(await snapshot(), expected);

    // Review dismissal is reversible even without any activity changes.
    await page.evaluate(() => { state.responses[1].review = false; save(); });
    await page.reload();
    assert.equal((await snapshot()).responses[1].review, false);
    await page.evaluate(() => undo());
    assert.deepEqual(await snapshot(), expected);

    // Merge a newer placement into the pending event and attach the old
    // completion to it. Never add a new activity for the same completion.
    const placed = structuredClone(file);
    const ev = placed.events.at(-1);
    Object.assign(ev, { mid:'placed',pendingLocation:false,placedAt:'2026-02-16T00:00:00.000Z' });
    placed.entries.push({ ...placed.entries[0], id:ev.mid,gid:ev.gid,seq:ev.placeSeq,created:ev.placedAt });
    placed.responses[0].mid = ev.mid;
    placed.responses.push({ ...placed.responses[1], id:'skip2', mid:'B',pos:2,at:'2026-02-17T00:00:00.000Z' });
    const ring = placed.groups.find(g => g.type === 'circuit');
    ring.rotation.skipId = 'B';
    ring.loopsDone = 1;
    await restore(placed, 'extra');
    const merged = await snapshot();
    assert.equal(merged.responses.length, 4);
    assert.equal(merged.responses[0].mid, ev.mid);
    assert.deepEqual(merged.pending, []);
    assert.equal(merged.groups.find(g => g[0] === ring.gid)[4], 'B');
    await restore(placed, 'extra');
    await page.reload();
    assert.deepEqual(await snapshot(), merged);
    assert.equal(await page.evaluate(() => state.events.length), file.events.length);

    const conflict = structuredClone(placed);
    conflict.responses[0].id = 'other';
    conflict.responses[0].eid = 'different';
    conflict.events.push({ ...ev,eid:'different' });
    await restore(conflict, 'extra');
    assert.deepEqual(await snapshot(), merged);
    assert.equal(await page.evaluate(() => state.events.length), file.events.length);
    await page.evaluate(() => undo());
    assert.deepEqual(await snapshot(), expected);

    // A correction is an update to the same response. An older copy
    // must never re-open the review item or delete its correction time.
    const corrected = structuredClone(file);
    const skip = corrected.responses[1];
    const correctedAt = '2026-02-18T05:30:00.000Z';
    Object.assign(skip, { kind:'actioned',review:false,eid:'corrected',
      skippedAt:skip.changedAt,changedAt:correctedAt });
    corrected.events.push({ eid:skip.eid,mid:skip.mid,gid:skip.gid,at:skip.at,created:correctedAt,pos:skip.pos });
    corrected.groups.find(g => g.gid === skip.gid).rotation.usedCount++;
    await restore(corrected, 'extra');
    await page.reload();
    assert.deepEqual((await snapshot()).responses[1],skip);
    await restore(file, 'extra');
    assert.deepEqual((await snapshot()).responses[1],skip);
    await page.evaluate(() => undo());
    assert.deepEqual(await snapshot(), expected);

    const integrity = await page.evaluate(() => {
      const data = JSON.stringify(backupPayload());
      const original = localStorage.getItem(STORE_KEY);
      const changes = [
        p => delete p.responses,
        p => p.responses.push(p.responses[0]),
        p => p.responses[0].gid = 'missing',
        p => p.responses[1].kind = 'invalid',
        p => p.responses[1].skippedAt = 'invalid',
        p => p.responses[2].to = null,
        p => p.responses[2].when = '2026-02-30T00:00:00.000Z',
        p => p.events.at(-1).mid = 'here',
        p => p.events.at(-1).placedAt = '2026-02-16T00:00:00.000Z',
        p => p.groups[1].courseProgress = -1,
        p => p.groups[1].reviewSkips = 'yes',
        p => p.groups[1].snooze.steps[1] = 0,
        p => p.settings.snooze.steps = [],
        p => p.settings.reviewSkips.series = 1,
        p => p.groups.at(-1).schedule.snooze.end = 'invalid',
        p => p.groups.at(-1).schedule.timeZone = 'Not/A_Zone',
        p => p.groups.at(-1).schedule.needsTypeReview = true,
        p => p.groups.at(-1).schedule.amount = null
      ];
      for (const [index,alter] of changes.entries()) {
        const p = JSON.parse(data);
        alter(p);
        try { decodeStore(p); return index; } catch (err) {}
      }
      state.responses.push(state.responses[0]);
      const blocked = !save({transactional:true});
      state.responses.pop();
      return blocked && original === localStorage.getItem(STORE_KEY);
    });
    assert.equal(integrity,true);

    // The purpose of an activity can change when its marker moves from a
    // Series into a Countdown. It must stay paused until explicitly reviewed.
    const dst = await page.evaluate(() => {
      const source = newGroup('series','Transfer source'), dest = newGroup('countdown','Transfer destination');
      dest.start = 3;
      const m = addEntry(15, 30, {gid:source.gid,noEvent:true});
      const startAt = new Date(Date.now()+3600000).toISOString();
      source.followUps = ['activity','review'].map(purpose => Jab.clean('followUp',{
        rid:'moved-'+purpose,mid:m.id,title:purpose,schedule:{startAt,purpose}
      }));
      if (!moveEntryToGroup(m.id,dest.gid) || !save()) throw new Error('Transfer failed');
      return dest.gid;
    });
    await page.reload();
    assert.deepEqual(await page.evaluate(gid => {
      const g = groupById(gid);
      window.openReminders({gid,mode:'review'});
      return [...g.followUps.map(f=>!!f.schedule.pausedAt), reviewItems({gid}).problems.map(p=>p.rid)];
    },dst), [true,false,['moved-activity']]);
    await page.locator('#agenda').getByRole('button',{name:'Check schedule'}).click();
    assert.match(await page.locator('#reminder-effect').innerText(),/medication type changed/);
    await page.locator('#reminder-save').click();
    await page.locator('#confirm-yes').click();
    assert.deepEqual(await page.evaluate(gid => {
      const sc = groupById(gid).followUps[0].schedule;
      return [!!sc.needsTypeReview,!!sc.pausedAt,reviewItems({gid}).problems.length];
    },dst), [false,true,0]);
    assert.deepEqual(errors, []);
    console.log('PASS schema 12 migration, response persistence, undo, placements, backup merge and conflict handling');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
