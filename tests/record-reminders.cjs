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
      timezoneId: 'Australia/Sydney', viewport: {width:375, height:812}, isMobile:true, hasTouch:true
    });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.setDefaultTimeout(10000);
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    const click = selector => page.locator(selector).first().click();
    const confirm = async second => {
      await click('#confirm-yes');
      await click('#confirm-' + second);
    };

    // A marker carries its own follow-ups and those of its events. Check the
    // full move up front so neither group can be silently truncated on reload.
    const first = await page.evaluate(() => {
      closeWalkthrough();
      const m = addEntry(40, 40);
      const v = eventsOfMarker(m.id)[0];
      const src = groupOf(m);
      const dst = newGroup('series', 'Second');
      const schedule = Jab.clean('schedule', {startAt:new Date(Date.now() + 7200000).toISOString(),endsAfter:1});
      src.followUps = [
        {rid:'rg',title:'Group',mid:null,eid:null,schedule},
        {rid:'rm',title:'Marker',mid:m.id,eid:null,schedule},
        {rid:'re',title:'Record',mid:m.id,eid:v.eid,schedule}
      ];
      dst.followUps = Array.from({ length:Jab.limits.MAX_FOLLOW_UPS - 1 },
        (_,i) => ({rid:'full-'+i,title:'Full',mid:null,eid:null,schedule}));
      const overflow = moveEntryToGroup(m.id, dst.gid);
      const position = m.gid;
      dst.followUps = [];
      const moved = moveEntryToGroup(m.id, dst.gid);
      save(); renderAll();
      openModal(m.id);
      return {mid:m.id,eid:v.eid,src:src.gid,dst:dst.gid,position,overflow,moved,
        lists:[src.followUps.map(f => f.rid),dst.followUps.map(f => f.rid),v.gid]};
    });
    assert.deepEqual([first.position,first.overflow,first.moved,first.lists],
      [first.src,false,true,[['rg'],['rm','re'],first.dst]]);
    assert.equal(await page.locator('#f-events .record-reminder.linked').count(),1);
    await page.locator('#f-label').fill('Unfinished');
    await click('#f-delete');
    await confirm('no');
    assert.equal(await page.locator('#f-label').inputValue(),'Unfinished');
    await click('#f-delete');
    await confirm('extra');
    await page.reload();
    assert.deepEqual(await page.evaluate(gid => groupById(gid).followUps.map(f => [f.title,f.mid,f.eid]),first.dst),
      [['Marker',null,null],['Record',null,first.eid]]);

    // Open a detached reminder's source, reattach across groups, then delete
    // only that event. Preserve every follow-up, with no dangling target.
    assert.equal(await page.evaluate(x => visitReminderSource({gid:x.dst,eid:x.eid}),first),true);
    assert.equal(await page.locator('#tally-value-pop .record-reminder.linked').count(),1);
    await click('#tally-value-pop .primary');
    const attached = await page.evaluate(x => {
      const m = addEntry(22, 30, {gid:x.src,noEvent:true});
      const ok = attachOrphansTo(state.events.filter(v => v.eid === x.eid),m.id);
      const f = groupById(x.src).followUps.find(f => f.rid === 're');
      openModal(m.id);
      return [ok, m.id === f.mid, f.eid, groupById(x.dst).followUps.length];
    }, first);
    assert.deepEqual(attached,[true,true,first.eid,1]);
    await click('.ev-drop');
    assert.match(await page.locator('#confirm-text').innerText(),/linked reminder/i);
    await confirm('no');
    assert.equal(await page.evaluate(() => state.events.length),1);
    await click('.ev-drop');
    await confirm('yes');
    assert.deepEqual(await page.evaluate(gid => {
      const f = groupById(gid).followUps.find(f => f.rid === 're');
      return [state.events.length,f.title,f.mid,f.eid];
    },first.src),[0,'Record',null,null]);
    await click('#f-cancel');

    // Bulk deletion must also ask twice for linked markers with no events.
    await page.evaluate(() => {
      const m = state.entries[0];
      groupOf(m).followUps[0].mid = m.id;
      save(); showView('history');
    });
    await click('#history-list .lad-pick');
    await click('#bulk-delete');
    await confirm('no');
    assert.equal(await page.evaluate(() => state.entries.length),1);
    await click('#bulk-delete');
    await confirm('yes');
    assert.deepEqual(await page.evaluate(gid => [state.entries.length,groupById(gid).followUps[0].mid],first.src),
      [0,null]);

    // Overlapping slots in two groups must not answer one another after
    // merging. Preserve primary history independently of the new follow-up.
    const merge = await page.evaluate(() => {
      const startAt = new Date(Date.now() - 3600000).toISOString();
      const schedule = {startAt,repeats:[{every:1,unit:'days'}],anchor:'grid'};
      const dst = newGroup('series','Destination',schedule);
      const src = newGroup('series','Source',schedule);
      const m = addEntry(40,50,{gid:src.gid});
      const v = eventsOfMarker(m.id)[0];
      src.followUps = [{rid:'moved',title:'Later',mid:m.id,eid:v.eid,schedule:src.schedule}];
      save();
      return {src:src.gid,dst:dst.gid,eid:v.eid,startAt};
    });
    const startMerge = ids => page.evaluate(x => { window.doneMerge = mergeGroupInto(x.src,x.dst); },ids);
    await startMerge(merge);
    await confirm('no');
    assert.equal(await page.evaluate(() => window.doneMerge),false);
    assert.equal(await page.evaluate(x => groupById(x.src).followUps.length,merge),1);
    await startMerge(merge);
    await confirm('yes');
    assert.equal(await page.evaluate(() => window.doneMerge),true);
    await page.reload();
    assert.deepEqual(await page.evaluate(x => {
      const g = groupById(x.dst);
      const f = g.followUps.find(f => f.title === 'Source schedule');
      const answer = state.occurrences.find(o => o.eid === x.eid);
      return [Boolean(groupById(x.src)),g.followUps.length,f.schedule.changes[0].kind,
        f.schedule.changes[0].at,answer.gid,answersSchedule(g,answer),g.followUps[0].eid,
        f.schedule.sid === answer.sid];
    },merge),[false,2,'actioned',merge.startAt,merge.dst,false,merge.eid,true]);
    await page.evaluate(gid => { window.pendingDelete = deleteOrResetGroup(gid); },merge.dst);
    assert.match(await page.locator('#confirm-text').innerText(),/main schedule.+2 follow-up reminders/);
    await confirm('no');
    assert.equal(await page.evaluate(() => window.pendingDelete),false);
    await page.evaluate(gid => { window.pendingDelete = deleteOrResetGroup(gid); },merge.dst);
    await confirm('yes');
    assert.equal(await page.evaluate(() => window.pendingDelete),true);
    assert.equal(await page.evaluate(x => state.occurrences.some(o => o.gid === x.dst),merge),false);
    await page.evaluate(() => { undo(); });
    assert.equal(await page.evaluate(gid => groupById(gid).followUps.length,merge.dst),2);

    const rolling = await page.evaluate(x => {
      const sc = {startAt:new Date(Date.now() - 3600000).toISOString(),
        repeats:[{every:1,unit:'days'}],anchor:'rolling'};
      const src = newGroup('series','Rolling',sc);
      const m = addEntry(32,32,{gid:src.gid});
      const at = eventsOfMarker(m.id)[0].at;
      save();
      return {src:src.gid,dst:x.src,at};
    },first);
    await startMerge(rolling);
    await confirm('yes');
    assert.equal(await page.evaluate(() => window.doneMerge),true);
    assert.deepEqual(await page.evaluate(x => {
      const item = groupById(x.dst).followUps.find(f=>f.title==='Rolling schedule');
      return [item.schedule.anchor,item.schedule.startAt];
    },rolling),['rolling',rolling.at]);

    // Start on the map, follow a saved reminder back to its exact event,
    // then use the same entry in History without disturbing its selection.
    const spot = await page.evaluate(() => {
      showView('body');
      const group = newGroup('series','Map test');
      const g2 = newGroup('series','Moved from Details');
      const m = addEntry(38,44,{gid:group.gid});
      m.label = 'Choose me';
      const v = addEvent(m);
      save(); renderAll();
      openPlacePop(m.id);
      return {mid:m.id,eid:v.eid,gid:m.gid,g2:g2.gid};
    });
    const formTarget = () => page.evaluate(() => [
      $('reminder-group').value,$('reminder-target').value,$('reminder-link').value
    ]);
    await click('#place-pop [data-scope="record"]');
    assert.deepEqual(await formTarget(),[spot.gid,'record',spot.eid]);
    await page.locator('#reminder-title').fill('Check the site');
    await click('#reminder-save');
    await click('#agenda .visit-source');
    assert.equal(await page.locator('#f-events .reminder-source').getAttribute('data-eid'),spot.eid);

    // Invalid edits stay open. Valid edits, including a group change, must
    // be committed before navigating and scoping the new reminder view.
    await page.locator('#f-x').fill('');
    await click('#f-events .linked');
    assert.equal(await page.locator('#modal-overlay').isVisible(),true);
    await page.locator('#f-x').fill('38');
    await page.locator('#f-label').fill('Moved marker');
    await page.locator('#f-group').selectOption(spot.g2);
    await click('#f-events .linked');
    assert.match(await page.locator('#agenda .manage-reminder').first().getAttribute('aria-label'), /Check the site/);
    assert.deepEqual(await page.evaluate(x => [
      byId(x.mid).label,byId(x.mid).gid,groupById(x.gid).followUps.length,groupById(x.g2).followUps[0].eid
    ],spot),['Moved marker',spot.g2,0,spot.eid]);
    await click('#agenda .visit-source');
    await click('#record-reminder-actions [data-scope="marker"]');
    await click('#reminder-add');
    assert.deepEqual(await formTarget(),[spot.g2,'marker',spot.mid]);
    await click('#reminder-cancel');
    await page.evaluate(() => { showView('history'); filter.q = 'Moved marker'; renderAll(); });
    assert.equal(await page.locator('#history-list .record-reminder.linked').count(),1);
    await click('#history-list .record-reminder.linked');
    assert.match(await page.locator('#agenda .manage-reminder').first().getAttribute('aria-label'), /Check the site/);
    assert.equal(await page.evaluate(() => selection.size),0);
    await click('#agenda .visit-source');
    await click('#f-events .ev-when');
    await click('#tally-value-pop .record-reminder');
    assert.equal(await page.locator('#tally-value-pop').isVisible(),false);
    assert.equal(await page.locator('#modal-overlay').isVisible(),false);
    await page.evaluate(x => { showView('body'); openGroupMenu(x.gid,$('group-bar')); },spot);
    await click('#menu .record-reminder');
    assert.deepEqual(await formTarget(),[spot.gid,'group','']);
    await page.evaluate(x => visitReminderSource({gid:x.g2}),spot);
    assert.equal(await page.evaluate(() => openGroupGid),spot.g2);
    assert.deepEqual(errors,[]);
    console.log('Record reminders passed (navigation, links, moves, merges, cancellation, deletion and undo).');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
