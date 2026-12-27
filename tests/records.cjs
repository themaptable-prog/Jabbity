'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  try {
    const page = await browser.newPage({
      timezoneId: 'Australia/Sydney', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    const first = await page.evaluate(() => {
      closeWalkthrough();
      const m = addEntry(33, 50);
      openModal(m.id);
      return {mid: m.id, gid: m.gid, eid: state.events[0].eid};
    });
    // Cancelling the second confirmation must leave the marker AND record.
    await page.locator('#f-delete').click();
    await page.locator('#confirm-yes').click();
    await page.locator('#confirm-no').click();
    assert.deepEqual(await page.evaluate(() => [state.entries[0]?.id, state.events[0]?.eid]), [first.mid, first.eid]);
    await page.locator('#f-cancel').click();
    await page.evaluate(() => openMenu(state.entries[0].id, 36, 78));
    await page.locator('#menu .danger').click();
    await page.locator('#confirm-yes').click();
    await page.locator('#confirm-extra').click();
    assert.deepEqual(await page.evaluate(() => {
      syncEventGroups(); showView('history');
      return [state.entries.length, state.events[0].mid, state.events[0].gid,
        $('history-empty').hidden, !!document.querySelector('#history-list .lad-orphan')];
    }), [0, 'm-none', first.gid, true, true]);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => [state.events[0].gid, state.events[0].deadCopy.id]), [first.gid, first.mid]);
    // With no remaining markers, detached records still have an explicit
    // delete route and cancelling its confirmation remains non-destructive.
    await page.evaluate(() => { showView('history'); });
    await page.locator('#history-list .lad-orphan .lad-cell').first().click();
    await page.locator('#chooser-overlay .danger').click();
    await page.locator('#confirm-no').click();
    assert.equal(await page.evaluate(() => state.events.length), 1);
    // Two markers with the same timestamp must remain separate even when the
    // same group owns both detached records and a live marker.
    assert.deepEqual(await page.evaluate(() => {
      const second = addEntry(34, 18);
      const third = addEntry(45, 54);
      const group = newGroup('series', 'Another series');
      group.defaultActive = false;
      const fourth = addEntry(40, 36, {gid:group.gid});
      const liveEvent = state.events.find(v => v.mid === third.id);
      for (const v of state.events) v.at = liveEvent.at;
      for (const m of [second, fourth]) { dropEventMarker(m.id); deleteEntry(m.id); }
      const orphans = eventsOfMarker(NO_MARKER_ID);
      const rolled = buildRows({rule: {...historyRule, group:1}, markers:actives(), orphans});
      const byMarker = buildRows({rule: {...historyRule, marker:1, key:'marker'}, markers:actives(), orphans});
      const attached = attachOrphansTo([orphans[0]], third.id);
      return [rolled.filter(r=>r.it.orphan).length, byMarker.filter(r=>r.it.orphan).length,
        attached, eventsOfMarker(third.id).length, eventsOfMarker(NO_MARKER_ID).length,
        attachOrphansTo([liveEvent], third.id)];
    }), [3,3,true,2,2,false]);
    assert.deepEqual(await page.evaluate(() => {
      const g = newGroup('tally', 'Small cups');
      g.tally.unit = 'ml';
      g.tally.amount = 200;
      state.settings.activeGid = g.gid;
      const m = addEntry(47, 40, {noEvent:true});
      m.tallyAmount = 50;
      openModal(m.id);
      addRecordFromModal();
      tallyAdd(m);
      const events = eventsOfMarker(m.id);
      events[1].at = events[0].at;
      return [events.map(v=>v.amount), events.map(v=>v.unit), groupToday(g),
        eventRuns(events, g, 0).length, eventRuns(events, g, 15).length,
        $('f-rung').disabled, $('detail-form').checkValidity()];
    }), [[50,50],['ml','ml'],100,2,1,true,true]);
    await page.locator('#f-events .ev-amount').first().click();
    await page.locator('#tally-value-pop input[type=number]').fill('75');
    await page.locator('#tally-value-pop input[type=number]').blur();
    await page.locator('#tally-value-pop button', {hasText:'Done'}).click();
    assert.equal(await page.evaluate(() => groupToday(groupOf(state.entries[0]))), 125);
    await page.locator('#f-label').fill('Small cup');
    await page.locator('#f-save').click();
    assert.equal(await page.evaluate(() => state.entries[0].label), 'Small cup');
    await page.evaluate(() => { showView('history'); filter.q = 'Small cup'; renderAll(); });
    assert.equal(await page.locator('#history-list .lad-pick').count(), 2);
    await page.locator('#history-list .lad-pick').first().click();
    assert.equal(await page.locator('#history-list .lad-pick[aria-pressed="true"]').count(), 2);
    assert.deepEqual(await page.evaluate(() => [selection.size, $('drawer-count').textContent]), [1, '2 events']);
    await page.locator('#history-list .lad-when').last().click();
    const pop = await page.locator('#tally-value-pop').boundingBox();
    assert.ok(pop.x >= 0 && pop.y >= 0 && pop.x + pop.width <= 376 && pop.y + pop.height <= 813);
    await page.locator('#tally-value-pop button', {hasText: 'Done'}).click();
    assert.deepEqual(await page.evaluate(() => {
      const m = state.entries[0];
      const g = groupOf(m);
      const historical = eventsOfMarker(m.id).map(v => v.unit);
      g.tally.unit = 'cups';
      addEvent(m, {amount:1});
      const result = [historical, groupToday(g), tallyRecent(m,g).sum,
        eventRuns(eventsOfMarker(m.id),g).length];
      g.tally.unit = 'ml';
      return result;
    }), [['ml','ml'],1,1,2]);
    // Correcting an event across slots releases the old slot only when its
    // last answering event leaves. Deleting the record retains the answer.
    assert.deepEqual(await page.evaluate(() => {
      filter = emptyFilter(); showView('body');
      const startAt = new Date(Date.now() - 86400000).toISOString();
      const g = newGroup('series','Schedule',{startAt, repeats:[{every:1,unit:'days'}],anchor:'grid'});
      const m = addEntry(30, 30, {gid:g.gid});
      const a = eventsOfMarker(m.id)[0], b = addEvent(m);
      const created = a.created;
      const old = slotAnswered(g, a.at);
      setEventTime(a, startAt);
      const stillAnswered = state.occurrences.some(o=>o.at===old && o.eid===b.eid);
      setEventTime(b, startAt);
      const moved = state.occurrences.filter(o=>o.gid===g.gid);
      removeEvents(v=>v.mid===m.id);
      return [stillAnswered, moved.length, moved[0]?.at===startAt, a.created===created, moved[0]?.eid];
    }), [true, 1, true, true, null]);
    // A second edit must affect the same event, even when it is no longer newest.
    assert.deepEqual(await page.evaluate(() => {
      const m = state.entries[0];
      const a = addEvent(m, {at:'2025-01-01T02:00:00.000Z'});
      const b = addEvent(m, {at:'2025-01-02T02:00:00.000Z'});
      openPlacePop(m.id);
      document.querySelector('#place-pop .pp-when button').click();
      const input = document.querySelector('#place-pop input');
      input.value='2024-12-01T12:00';
      input.dispatchEvent(new Event('change'));
      document.querySelector('#place-pop .now').click();
      const before = eventsOfMarker(m.id).length;
      document.querySelector('#place-pop .primary').click();
      // This marker belongs to the scheduled group above. Adding an
      // independent event now requires an explicit "Leave open" decision.
      const pending = recordTiming.open() && eventsOfMarker(m.id).length===before;
      document.querySelectorAll('#timing-dialog .timing-option')[1].click();
      document.querySelector('#timing-dialog .timing-save').click();
      return [a.at===a.created, b.at===b.created, pending, eventsOfMarker(m.id).length-before,
        state.events.at(-1).timing];
    }), [true,true,true,1,'extra']);
    assert.deepEqual(await page.evaluate(() => {
      const course = newGroup('countdown', 'Course');
      course.start = 1;
      setSide('front');
      const m = addEntry(12, 34, {gid:course.gid});
      setSide('back');
      const n = addEntry(53, 46, {gid:course.gid});
      return [n.id===m.id, m.side, m.x, m.y, eventsOfMarker(m.id).length];
    }), [true,'back',53,46,2]);
    assert.deepEqual(await page.evaluate(() => {
      const g = newGroup('circuit', 'Ring');
      g.rotation.state = 'placing';
      const m = addEntry(42, 40, {gid:g.gid, noEvent:true});
      closeCircuit(g); setLoopCount(g, 1);
      const first = recordCircuitEvent(g, m);
      return [first, g.loop, recordCircuitEvent(g, m), eventsOfMarker(m.id).length];
    }), [true,'complete',false,1]);
    // Refuse at the cap before creating, moving or reusing a marker.
    assert.deepEqual(await page.evaluate(() => {
      const g = newGroup('series', 'Full');
      const id = state.entries.find(m=>groupOf(m).type==='series').id;
      const original = byId(id).gid;
      const length = state.entries.length;
      const cap = state.events.length;
      for (let i=0;i<MAX_TALLY;i++) state.events.push({gid:g.gid,eid:'full-'+i,mid:NO_MARKER_ID});
      const added = addEntry(50, 20, {gid:g.gid});
      const moved = moveEntryToGroup(id, g.gid);
      state.events.length = cap;
      return [added, moved, byId(id).gid===original, state.entries.length===length];
    }), [null,false,true,true]);
    const pin = await page.evaluate(() => {
      state.settings.markerCardPin = {x:900,y:-1024};
      state.settings.uiScale = 150;
      applyUiScale();
      openModal(state.entries[0].id);
      const r = $('marker-card').getBoundingClientRect();
      return {x:r.left,y:r.top,right:r.right,bottom:r.bottom};
    });
    assert.ok(pin.x>=-1 && pin.y>=-1 && pin.right<=376 && pin.bottom<=813, JSON.stringify(pin));
    assert.deepEqual(errors, []);
    console.log('Record tests passed (deletion, history, tallies, recurrences, circuits, capacity).');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
