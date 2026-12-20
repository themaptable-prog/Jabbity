'use strict';
const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');

async function run(engine) {
  const browser = await engine.launch(engine === chromium ? {
    executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox']
  } : {});
  try {
    const p = await browser.newPage({isMobile:true, hasTouch:true, viewport:{width:375,height:812}, timezoneId:'Australia/Sydney'});
    p.setDefaultTimeout(6500);
    const errors = [];
    p.on('pageerror', e => { errors.push(String(e)); console.error(e); });
    const parts = ['markers','events','reminders'];
    const list = key => p.locator('[data-group-list=' + key + ']');
    const rows = key => list(key).locator('.group-list-link');
    const toggle = key => list(key).locator('.group-list-toggle');
    const show = gid => p.evaluate(id => {
      $('toast').hidden = true;
      showView('settings'); showSetPage('Groups'); openGroupDetail(id);
    }, gid);
    await p.goto(process.env.TEST_URL);
    const target = await p.evaluate(() => {
      closeWalkthrough();
      const now = Date.now();
      const time = i => new Date(now + i * 3600000).toISOString();
      const g = newGroup('series', 'Sample', {sid:'main', startAt:time(3), repeats:[{every:1,unit:'days'}]});
      g.quantity = {value:3,unit:'ml',mode:'default',missing:'exclude'};
      let latest;
      for (let i=0;i<12;i++) {
        const m = addEntry(i + 15, 40, {gid:g.gid, quiet:true});
        m.label = 'Marker ' + i;
        m.created = time(i - 12);
        const e = eventsOfMarker(m.id)[0];
        e.at = m.created;
        latest = {mid:m.id,eid:e.eid};
      }
      g.followUps = Array.from({length:11}, (_,i) => ({
        rid:'r'+i, title:'Follow-up '+i, mid:latest.mid, eid:null,
        schedule:Jab.clean('schedule',{sid:'s'+i, startAt:time(i+1), endsAfter:1, pausedAt:i===10?time(-1):null})
      }));
      save();
      return {gid:g.gid, other:state.groups[0].gid, first:time(1), ...latest};
    });
    await show(target.gid);
    const notes = p.locator('.group-notes');
    const note = 'Line one\nSecond line <b>sample</b> 📝';
    assert.equal(await notes.inputValue(), '');
    await notes.fill(note);
    // Leaving the group immediately still saves the complete multiline draft.
    await show(target.other);
    assert.equal(await notes.inputValue(), '');
    assert.deepEqual(await p.evaluate(({gid,other}) => [
      groupById(gid).notes, Object.hasOwn(groupById(other),'notes'), decodeStore(backupPayload()).groups.find(g=>g.gid===gid).notes
    ], target), [note,false,note]);
    await p.reload();
    await show(target.gid);
    assert.equal(await notes.inputValue(), note);
    await p.evaluate(() => { window.realSave = window.save; window.save = () => false; });
    await notes.fill('Retry me');
    await notes.blur();
    assert.match(await p.innerText('.group-notes-status'), /Not saved/);
    assert.equal(await p.evaluate(gid => groupById(gid).notes, target.gid), note);
    assert.equal(await p.evaluate(gid => groupDetailParts.hasDraft(groupById(gid)), target.gid), true);
    await p.evaluate(() => { window.save = window.realSave; renderAll(); $('toast').hidden = true; });
    assert.equal(await notes.inputValue(), 'Retry me');
    await p.locator('.group-notes-retry').tap();
    assert.equal(await p.evaluate(gid => groupById(gid).notes, target.gid), 'Retry me');
    await p.evaluate(() => { undo(); $('toast').hidden = true; });
    assert.equal(await notes.inputValue(), note);
    await notes.fill('');
    await notes.blur();
    assert.equal(await p.evaluate(gid => Object.hasOwn(groupById(gid),'notes'), target.gid), false);

    for (const key of parts) {
      assert.equal(await rows(key).count(), 3);
      await toggle(key).tap();
      assert.equal(await rows(key).count(), 12);
      const view = list(key).locator('.group-list-view');
      const fit = await view.evaluate(el => {
        const row = el.querySelector('li').offsetHeight;
        el.scrollTop = el.scrollHeight;
        return [el.clientHeight / row, el.scrollTop / row];
      });
      assert.deepEqual(fit, [10,2]);
      await p.evaluate(() => renderAll());
      assert.ok(await view.evaluate(el => el.scrollTop > 0));
      await toggle(key).tap();
      assert.equal(await rows(key).count(), 3);
    }
    assert.match(await rows('markers').first().innerText(), /Marker 11/);
    assert.match(await rows('events').first().innerText(), /Marker 11 · 3 ml/);
    assert.match(await rows('reminders').first().innerText(), /Follow-up 0/);
    await rows('markers').first().tap();
    assert.equal(await p.evaluate(() => modalId), target.mid);
    await p.locator('#f-cancel').tap();
    await show(target.gid);
    await rows('events').first().tap();
    assert.equal(await p.locator('.ev-row.reminder-source').getAttribute('data-eid'), target.eid);
    await p.locator('#f-cancel').tap();
    await show(target.gid);
    await rows('reminders').first().tap();
    await p.locator('#agenda .agenda-controls').waitFor();
    assert.equal(await p.locator('#agenda .agenda-item').first().getAttribute('data-at'), target.first);
    // A paused reminder links to the correct editor without trying to
    // manage a time that cannot currently be answered.
    await show(target.gid);
    await toggle('reminders').tap();
    assert.match(await rows('reminders').last().innerText(), /Paused/);
    await rows('reminders').last().tap();
    assert.equal(await p.inputValue('#reminder-title'), 'Follow-up 10');
    await p.locator('#reminder-cancel').tap();
    await show(target.gid);

    // Detached and unplaced records have different navigation targets.
    await p.evaluate(({gid,mid}) => {
      dropEventMarker(mid);
      deleteEntry(mid);
      save();
      openGroupDetail(gid);
    }, target);
    assert.match(await rows('events').first().innerText(), /Removed/);
    await rows('events').first().tap();
    await p.locator('#tally-value-pop .primary').tap();
    await show(target.gid);
    const pending = await p.evaluate(gid => {
      const g = groupById(gid);
      const at = new Date(Date.now()-60000).toISOString();
      g.schedule = Jab.clean('schedule',{sid:'pending', startAt:at, repeats:[{unit:'days',every:1}]});
      if (!answerReminder(g, at, 'actioned')) throw Error('Reply failed');
      return state.events.at(-1).eid;
    },target.gid);
    assert.match(await rows('events').first().innerText(), /Place marker/);
    await rows('events').first().tap();
    assert.equal(await p.evaluate(() => pendingPlacement), pending);
    await p.locator('#move-cancel').tap();

    // Only rows near the current position are drawn, including after a large jump.
    await p.evaluate(({gid}) => {
      const v = eventsOfGroup(gid)[0];
      for (let i=1;i<=500;i++) {
        state.events.push({...v, eid:'copy'+i, at:new Date(Date.parse(v.at) - i*86400000).toISOString()});
      }
    },target);
    await show(target.gid);
    await toggle('events').tap();
    assert.ok(await rows('events').count() < 50);
    await rows('events').first().focus();
    await p.keyboard.press('End');
    assert.equal(await p.evaluate(() => JSON.parse(document.activeElement.dataset.f).at(-1)), 'copy500');
    await p.keyboard.press('Home');
    assert.equal(await p.evaluate(() => JSON.parse(document.activeElement.dataset.f).at(-1)), pending);
    await p.setViewportSize({width:320,height:568});
    assert.deepEqual(await p.evaluate(() => {
      state.settings.uiScale = 150;
      applyUiScale();
      return [...document.querySelectorAll('.group-list,.group-list-view,.group-list-link,.group-notes')]
        .filter(e => e.scrollWidth > e.clientWidth+1).map(e => e.className);
    }), []);
    assert.deepEqual(errors, []);
    console.log('PASS '+engine.name()+' group notes, rollback, linked lists, placement, scoped reminders, scrolling and keyboard');
  } finally { await browser.close(); }
}
(async () => { await run(chromium); await run(webkit); })().catch(e => {console.error(e);process.exitCode=1;});
