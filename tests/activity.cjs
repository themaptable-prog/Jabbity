'use strict';
const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright');

async function run(engine) {
  const browser = await engine.launch(engine===chromium ? {
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox']
  } : {});
  try {
    const page = await browser.newPage({timezoneId:'Australia/Sydney', viewport:{width:375,height:812}, isMobile:true, hasTouch:true});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', err => errors.push(String(err)));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    await page.locator('#wt-skip').tap();
    const mapTap = async () => {
      const box = await page.locator('#stage').boundingBox();
      await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    };
    // Two quick replies survive a restart, and are still two separate
    // placement actions even if the ladder rolls this group up.
    const series = await page.evaluate(() => {
      const first = new Date(Date.now()-86460000).toISOString();
      const g = newGroup('series','Daily', {sid:'daily',startAt:first,repeats:[{every:1,unit:'days'}]});
      g.ordering='increasing';
      const second = slotAt(g.schedule,g.schedule.repeats[0],1);
      const answers = [answerReminder(g,first,'actioned'),answerReminder(g,first,'actioned'),
        answerReminder(g,second,'actioned')];
      const facts = reportFacts(reportData());
      const rolled = buildRows({rule:{...historyRule,group:1},markers:[],orphans:eventsOfGroup(g.gid)});
      return {gid:g.gid, answers, counts:[state.entries.length, facts.records, facts.pending, facts.orphans,
        rolled.length,state.responses.length],events:eventsOfGroup(g.gid)};
    });
    assert.deepEqual(series.answers,[true,false,true]);
    assert.deepEqual(series.counts,[0,2,2,0,2,2]);
    await page.reload();
    await page.evaluate(()=>showView('history'));
    const pending = page.locator('#history-list [data-pending-eid]');
    assert.equal(await pending.count(),2);
    assert.match(await pending.first().innerText(),/Location needed/);
    const placeSecond = page.locator('#history-list [data-pending-eid="'+series.events[1].eid+'"] .lad-cell[role=button]').first();
    await placeSecond.tap();
    assert.equal(await page.evaluate(()=>pendingPlacement),series.events[1].eid);
    // Simulate a storage rejection with the record still selected.
    assert.deepEqual(await page.evaluate(() => {
      const eid = pendingPlacement, original = window.save;
      try {
        window.save = () => false;
        const placed = placePendingAt(eid,{x:38,y:53});
        return [placed,pendingPlacement===eid,!!pendingRecord(eid),state.entries.length,state.responses[1].mid];
      } finally {window.save=original;}
    }),[false,true,true,0,null]);
    await page.locator('#move-cancel').tap();
    assert.deepEqual(await page.evaluate(()=>[pendingPlacement,state.entries.length]),[null,0]);
    await mapTap();
    const choices = page.locator('#chooser-overlay .chooser-list button');
    assert.equal(await choices.count(),3);
    await choices.nth(1).tap();
    assert.equal(await page.evaluate(()=>state.events[1].pendingLocation),false);
    assert.equal(await page.evaluate(()=>slotOf(state.events[1].mid).num),2);
    await page.evaluate(eid=>placePendingRecord(eid),series.events[0].eid);
    // Tapping over a marker must still place the selected record.
    await mapTap();
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>state.events.map(v=>slotOf(v.mid).num)),[1,2]);
    assert.deepEqual(await page.evaluate(() => [state.entries.map(e=>e.id).reverse().join() === state.events.map(v=>v.mid).join(),
      state.events.every((v,i)=>v.placedAt && !v.pendingLocation && v.mid===state.responses[i].mid &&
        state.responses[i].eid===v.eid && byId(v.mid).seq===v.placeSeq),state.events.map(v=>v.at),
      reportFacts(reportData()).records]), [true,true,series.events.map(v=>v.at),2]);

    assert.deepEqual(await page.evaluate(()=>{
      undo();
      const steps = [state.entries.length,state.events.length,state.events.filter(v=>v.pendingLocation).length];
      redo();
      return [...steps,state.entries.length,state.events.filter(v=>v.pendingLocation).length];
    }),[1,2,1,2,0]);

    // Countdown skip leaves the step outstanding. The final marker can
    // still be placed after reminders stop. Archiving it never reopens them.
    const course = await page.evaluate(() => {
      const startAt = new Date(Date.now()-180000).toISOString();
      const g = newGroup('countdown','Course',{sid:'course',startAt,repeats:[{every:1,unit:'minutes'}]});
      g.start=2;
      const skipped = answerReminder(g,startAt,'ignored');
      const second = firstOpenTurn(g);
      const before = courseProgress(g);
      const first = addEntry(31,44,{gid:g.gid});
      const manual = state.responses.find(r=>r.gid===g.gid && r.kind==='actioned');
      const next = firstOpenTurn(g);
      const done = answerReminder(g,next.at,'actioned');
      const v = eventsOfGroup(g.gid).at(-1);
      const placed = placePendingRecord(v.eid) && placePendingAt(v.eid,{x:21,y:17});
      archiveEntry(first.id); archiveEntry(v.mid); save();
      return {gid:g.gid, checks:[skipped,before,manual?.step,manual?.at===second.at,done,placed,v.courseStep,
        courseProgress(g),countdownDone(g),firstOpenTurn(g),eventsOfGroup(g.gid).length]};
    });
    assert.deepEqual(course.checks,[true,0,1,true,true,true,2,2,true,null,2]);
    await page.reload();
    assert.deepEqual(await page.evaluate(gid=>{
      const g=groupById(gid);
      return [courseProgress(g),countdownDone(g),scheduleStopped(g)];
    },course.gid),[2,true,true]);

    // Skip and correct never move a live circuit twice. A snoozed turn
    // answered by tapping its marker rejects a later notification reply.
    const ring = await page.evaluate(() => {
      const startAt = new Date(Date.now()-180000).toISOString();
      const g = newGroup('circuit','Circuit',{sid:'ring',startAt,repeats:[{every:1,unit:'minutes'}]});
      const [a,b,c] = [10,20,30].map(x=>addEntry(x,21,{gid:g.gid,noEvent:true}));
      setLoopCount(g,1);
      const later = new Date(Date.now()+300000).toISOString();
      const snoozed = answerReminder(g,startAt,'snoozed',later);
      const manual = recordCircuitEvent(g,a), last = g.rotation.lastUsedAt;
      const stale = answerReminder(g,startAt,'actioned',null,{mid:a.id,when:later});
      const skip = answerReminder(g,firstOpenTurn(g).at,'ignored',null,{mid:b.id});
      const reply = state.responses.at(-1);
      return {gid:g.gid, mid:c.id, checks:[snoozed,manual,stale,skip,reply.mid===b.id,reply.lap,reply.pos,reply.review,
        g.rotation.lastUsedAt===last,g.rotation.lastId===a.id,g.rotation.usedCount,nextInSet(g)?.id===c.id]};
    });
    assert.deepEqual(ring.checks,[true,true,false,true,true,1,2,true,true,true,1,true]);
    await page.reload();
    assert.deepEqual(await page.evaluate(({gid,mid})=>{
      const g=groupById(gid), reply=state.responses.at(-1);
      const resumed = nextInSet(g)?.id===mid;
      const before = reply.changedAt, originalSave = window.save;
      try {
        window.save=()=>false;
        if (correctSkippedTurn(reply,before) || reply.skippedAt || reply.kind!=='ignored' || !reply.review ||
            eventsOfGroup(gid).length!==1 || g.rotation.usedCount!==1) throw Error('Failed correction was not rolled back');
      } finally { window.save=originalSave; }
      const corrected = correctSkippedTurn(reply,new Date().toISOString()) && reply.skippedAt===before;
      const repeated = correctSkippedTurn(reply,new Date().toISOString());
      const same = nextInSet(g)?.id===mid;
      const skipped = answerReminder(g,firstOpenTurn(g).at,'ignored');
      return [resumed,corrected,repeated,same,skipped,g.rotation.usedCount,eventsOfGroup(gid).length,
        g.loop,g.loopsDone,scheduleStopped(g),reply.review,reply.kind,eventsOfGroup(gid)[1].pos];
    },ring),[true,true,false,true,true,2,2,'complete',1,true,false,'actioned',2]);

    // Mandatory amount and unit checks prevent logging to a wrong marker.
    assert.deepEqual(await page.evaluate(()=>{
      const startAt = new Date(Date.now()-10000).toISOString();
      const g = newGroup('tally','Water',{sid:'water',startAt,amountMode:'ask',unit:'ml',repeats:[{every:1,unit:'days'}]});
      g.tally.unit='ml';
      const [a,b] = [10,20].map(x=>addEntry(x,55,{gid:g.gid,noEvent:true}));
      g.schedule.targetMid=a.id;
      addEvent(b,{amount:5});
      const wrong = answerReminder(g,startAt,'actioned',null,{mid:b.id,amount:10});
      const empty = answerReminder(g,startAt,'actioned',null,{mid:a.id});
      g.tally.unit='cups';
      const changed = answerReminder(g,startAt,'actioned',null,{mid:a.id,amount:11});
      g.tally.unit='ml';
      const ok = answerReminder(g,startAt,'actioned',null,{mid:a.id,amount:12});
      const duplicated = answerReminder(g,startAt,'actioned',null,{mid:a.id,amount:12});
      return [wrong,empty,changed,ok,duplicated,eventsOfGroup(g.gid).map(v=>v.amount),state.responses.at(-1).amount];
    }),[false,false,false,true,false,[5,12],12]);
    // Explicitly retarget a reordered turn. A rejected manual write must
    // leave the snoozed reminder in place with the original turn available.
    assert.deepEqual(await page.evaluate(()=>{
      const startAt = new Date(Date.now()-10000).toISOString();
      const g = newGroup('circuit','Changed ring',{sid:'changed',startAt,repeats:[{every:1,unit:'days'}]});
      const [a,b] = [10,20].map(x=>addEntry(x,25,{gid:g.gid,noEvent:true}));
      const later = new Date(Date.now()+300000).toISOString();
      answerReminder(g,startAt,'snoozed',later);
      const originalSave = window.save;
      try {
        window.save = ()=>false;
        if (recordCircuitEvent(g,a) || eventsOfGroup(g.gid).length || nextInSet(g)?.id!==a.id ||
            latestReminderResponse(g,startAt)?.kind!=='snoozed' || firstOpenTurn(g)?.when!==later)
          throw Error('Failed map reply was not rolled back');
      } finally {window.save=originalSave;}
      g.rotation.order.reverse();
      const blocked = answerReminder(g,startAt,'actioned',null,{mid:b.id});
      const stale = answerReminder(g,startAt,'actioned',null,{mid:a.id,retarget:true});
      const confirmed = answerReminder(g,startAt,'actioned',null,{mid:b.id,retarget:true});
      return [blocked,stale,confirmed,eventsOfMarker(a.id).length,eventsOfMarker(b.id).length,nextInSet(g)?.id===a.id];
    }),[false,false,true,0,1,true]);
    await page.reload();
    assert.equal(await page.evaluate(()=>state.responses.some(r=>r.skippedAt && r.kind==='actioned' && r.eid)),true);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' placement, progress, circuit turns, corrections and tally targets.');
  } finally {
    await browser.close();
  }
}
(async()=>{ await run(chromium); await run(webkit); })().catch(err=>{console.error(err);process.exitCode=1;});
