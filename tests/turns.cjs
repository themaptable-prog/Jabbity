'use strict';

const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');

async function run(engine) {
  const browser = await engine.launch(engine === chromium ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage({timezoneId:'Australia/Sydney'});
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(process.env.TEST_URL);
    const checks = await page.evaluate(() => {
      closeWalkthrough();
      const base = Date.now() - 3650 * 1000;
      const at = n => new Date(base + n * 60000).toISOString();
      const now = at(60);
      let checks = 0;
      function eq(value, expected, name) {
        if (JSON.stringify(value) !== JSON.stringify(expected))
          throw Error(name + ' | ' + JSON.stringify(value) + ' != ' + JSON.stringify(expected));
        checks++;
      }
      const schedule = more => Jab.clean('schedule', {
        sid:mintId(), startAt:at(0), repeats:[{unit:'minutes',every:10}], endsAfter:10, ...more
      });
      const extra = (owner, rid) => reminderSources([owner]).find(g => g.rid === rid);
      const add = (g, rid, data) => {
        g.followUps.push(Jab.clean('followUp',{rid, title:rid, schedule:schedule(data)}));
        return extra(g, rid);
      };
      const calls = g => state.responses.filter(r => r.gid === g.gid);
      const series = newGroup('series', 'Later placement', schedule({ endsAfter:1 }));
      eq(answerReminder(series,at(0),'snoozed',at(70)), true, 'snooze');
      eq(answerReminder(series,at(0),'snoozed',at(80),{when:at(70)}),true,'snooze again');
      eq(answerReminder(series,at(0),'actioned',null,{when:at(80),sid:'older'}),false,'stale schedule identity');
      eq(answerReminder(series,at(0),'actioned',null,{when:at(70)}),false,'stale phone reply');
      eq(answerReminder(series,at(0),'actioned',null,{when:at(80)}),true,'fresh reply');
      eq(answerReminder(series,at(0),'actioned'),false,'cannot log the same time twice');
      eq(calls(series).map(r=>[r.kind,r.at,r.when,r.to]),[
        ['snoozed',at(0),at(0),at(70)],
        ['snoozed',at(0),at(70),at(80)],
        ['actioned',at(0),at(80),null]
      ],'entire snooze history kept');
      eq([eventsOfGroup(series.gid).length,calls(series).at(-1).eid],[1,eventsOfGroup(series.gid)[0].eid],'completion tied to activity');
      eq(reopenReminder(series,at(0)),false,'reopening cannot silently remove recorded activity');
      const review = add(series,'review',{endsAfter:1});
      eq(isActivityReminder(review),false,'old follow-ups stay review-only');
      eq(answerReminder(review,at(0),'actioned'),true,'manual review');
      eq(eventsOfGroup(series.gid).length,1,'review creates no event');
      eq(reopenReminder(extra(series,'review'),at(0)),true,'review can be reopened');
      eq(reminderInstances(extra(series,'review'),now).due.length,1,'review time restored');
      const course = newGroup('countdown','Course',schedule());
      course.start=10;
      const more = add(course,'extra',{startAt:at(1),purpose:'activity'});
      eq(isActivityReminder(more),true,'opt-in activity reminder');
      eq(activeReminderStep(more,now).at,at(0),'earliest unresolved step shared across activities');
      eq(reminderInstances(more,now).due.every(r=>r.blocked),true,'second schedule projects only');
      eq(reminderInstances(course,now,2).due.map(r=>[r.at,!!r.blocked]),[[at(0),false],[at(60),true]],'long queue retains active step');
      eq(answerReminder(more,at(1),'actioned'),false,'cannot advance a future step');
      eq(answerReminder(course,at(10),'moved',at(120)),true,'future opportunities can move');
      eq(calls(course).at(-1).step,null,'moving a projection cannot pin the current step');
      eq(answerReminder(course,at(0),'snoozed',at(90)),true,'snooze past another turn');
      eq(nextDue(course,now),at(90),'next turn shown ahead of blocked earlier projections');
      eq(reminderInstances(course,now).due.every(r=>r.blocked && r.blockedWhen===at(90)),true,'next turn held for snooze');
      eq(answerReminder(course,at(10),'ignored'),false,'cannot skip a blocked step');
      eq(answerReminder(course,at(0),'ignored'),true,'skip opportunity');
      eq(courseProgress(course),0,'skip does not decrement course');
      eq(activeReminderStep(course,now).at,at(1),'next opportunity now actionable');
      eq(answerReminder(more,at(1),'actioned'),true,'log step one');
      eq(courseProgress(course),1,'one step recorded');
      eq(calls(course).at(-1).step,1,'response links to course step');
      eq(calls(course).find(r=>r.kind==='ignored').review,false,'countdown skip review off by default');
      eq(activityTarget(course,at(10)).step,2,'projected time resolves to the following step');
      course.reviewSkips=true;
      eq(answerReminder(course,at(10),'ignored'),true,'override skip review');
      eq(calls(course).at(-1).review,true,'group overrides default');
      const paused = newGroup('countdown','Resumed',schedule());
      paused.start=5;
      eq(answerReminder(paused,at(10),'moved',at(50)),true,'move later turn before a pause');
      paused.schedule.pauses=[{from:at(0),to:at(30)}];
      eq(activeReminderStep(paused,now).at,at(10),'pause keeps moved time outside its range');
      eq(currentDue(paused,at(51)),at(50),'map due shows the active turn');
      const circuit = newGroup('circuit','Circuit',schedule());
      circuit.rotation.state='placing';
      const sites = [30,40].map(x=>addEntry(x,40,{gid:circuit.gid,noEvent:true}));
      closeCircuit(circuit); setLoopCount(circuit,1);
      eq(answerReminder(circuit,at(0),'snoozed',at(95)),true,'snooze site');
      eq(calls(circuit)[0].mid,sites[0].id,'snooze pins expected site');
      circuit.rotation.order.reverse();
      eq(answerReminder(circuit,at(0),'actioned'),false,'reordered circuit cannot redirect a snoozed reply');
      circuit.rotation.order.reverse();
      const snapshot = () => JSON.stringify([circuit,state.settings.placeSeq,state.responses.length,state.events.length,state.occurrences.length]);
      const before = snapshot(), originalSave=window.save;
      try {
        window.save=()=>false;
        eq(answerReminder(circuit,at(0),'actioned'),false,'failed save');
        eq(snapshot(),before,'failed reply rolls back cursor, activity and history');
      } finally { window.save=originalSave; }
      eq(recordCircuitEvent(circuit,sites[0]),true,'record via map');
      eq(answerReminder(circuit,at(0),'actioned'),false,'phone retry after map tap');
      eq(activeReminderStep(circuit,now).at,at(10),'manual tap answers same turn');
      eq(answerReminder(circuit,at(10),'ignored'),true,'last site skipped');
      eq([circuit.loop,circuit.rotation.usedCount,calls(circuit).at(-1).review],['complete',1,true],'skip completes pass without recording a use');
      eq(upcomingSlots(circuit,now,10),[],'course suppresses future alerts');
      const tally = newGroup('tally','Water');
      tally.tally.unit='mL';
      const cups=[36,41].map(x=>addEntry(x,46,{gid:tally.gid,noEvent:true}));
      for (const m of cups) m.tallyAmount=250;
      tally.schedule=schedule({targetMid:cups[0].id,unit:'mL',amountMode:'fixed',amount:250});
      addEvent(cups[1],{at:now});
      addEvent(cups[0],{at:now,amount:50});
      eq(calls(tally).length,0,'unrelated marker or amount cannot answer');
      const glass=addEvent(cups[0],{at:now});
      eq(calls(tally).map(r=>[r.eid,r.mid,r.amount]),[[glass.eid,cups[0].id,250]],'right marker and amount');
      const ask=add(tally,'ask',{startAt:at(62),purpose:'activity',targetMid:cups[1].id,unit:'mL',amountMode:'ask'});
      addEvent(cups[1],{at:at(63),amount:180});
      eq(calls(tally).at(-1).amount,180,'manual tally answer stores actual amount');
      eq(latestReminderResponse(ask,at(62)).unit,'mL','manual answer retains the unit');
      tally.schedule=schedule({anchor:'rolling',targetMid:cups[0].id,unit:'mL',amountMode:'marker'});
      addEvent(cups[0],{at:at(65),amount:50});
      eq(nextDue(tally,at(66)),at(70),'different amount keeps rolling marker clock');
      eq(answerReminder(tally,at(70),'actioned',null,{activityAt:at(60.5),amount:100}),true,'one-time adjustment');
      eq(nextDue(tally,at(66)),at(70.5),'explicit adjusted amount starts new interval');
      const roll = newGroup('series','Rolling',schedule({anchor:'rolling',endsAfter:null}));
      eq(answerReminder(roll,at(10),'snoozed',at(75)),true,'rolling snooze');
      eq(answerReminder(roll,at(10),'ignored'),true,'rolling skip');
      eq(nextDue(roll,at(76)),at(85),'rolling skip uses effective skipped time');
      const marker=addEntry(22,43,{gid:roll.gid,noEvent:true});
      addEvent(marker,{at:at(65)});
      eq(nextDue(roll,at(66)),at(75),'real log after early skip restarts clock');
      const old = newGroup('series','Legacy',schedule({changes:[
        {at:at(0),kind:'ignored',to:null,changedAt:at(1)}
      ]}));
      eq(commitReminder(old,'schedule',null,''),true,'remove legacy series');
      eq(calls(old).map(r=>[r.kind,r.at,r.changedAt,r.review]),[['ignored',at(0),at(1),false]],'legacy history survives deletion');
      old.schedule=schedule({endsAfter:1});
      eq(commitReminder(old,'schedule',null,''),true,'remove one-time schedule');
      eq(calls(old).at(-1).kind,'deleted','one-time removal leaves a response');
      eq(save(),true,'stored after all actions');
      return [checks,state.responses.length];
    });
    await page.reload();
    assert.equal(await page.evaluate(()=>state.responses.length),checks[1]);
    assert.deepEqual(errors,[]);
    for (const [timezoneId,start] of [
      ['Australia/Sydney','2026-10-03'], ['America/New_York','2026-03-07'], ['UTC','2026-03-07']
    ]) {
      const zone=await browser.newPage({timezoneId});
      await zone.goto(process.env.TEST_URL);
      const test=await zone.evaluate(start=>{
        closeWalkthrough();
        const day=n=>{
          const d=new Date(start+'T08:00:00');
          d.setDate(d.getDate()+n);
          return d.toISOString();
        };
        const sc=sid=>Jab.clean('schedule',{sid,startAt:day(0),dayClock:'local',
          repeats:[{every:1,unit:'days'}],endsAfter:5});
        const g=newGroup('countdown','Calendar',sc('activity'));
        g.start=4;
        g.followUps.push(Jab.clean('followUp',{rid:'review',title:'Review only',schedule:sc('review')}));
        const review=reminderSources([g])[1];
        const one=answerReminder(g,day(0),'ignored');
        const two=answerReminder(g,day(1),'snoozed',day(2));
        const three=answerReminder(g,day(1),'snoozed',day(3),{when:day(2)});
        const map=mapScheduleTimes(g,day(2),null,true);
        const due=reminderInstances(g,day(3)).due;
        const reviews=reminderInstances(review,day(3)).due;
        return [one,two,three,map.next===day(3),map.due===null,map.missed.length===0,
          due.filter(r=>!r.blocked).map(r=>[r.at===day(1),r.when===day(3)]),
          reviews.length,reviews.some(r=>r.blocked),currentDue(g,day(3))===day(3)];
      },start);
      assert.deepEqual(test,[true,true,true,true,true,true,[[true,true]],4,false,true],timezoneId);
      if (timezoneId !== 'UTC') {
        const before=await zone.evaluate(()=>{
          const g=state.groups.find(g=>g.name==='Calendar');
          const turn=activeReminderStep(g);
          return [turn.at,turn.when,g.schedule.timeZone];
        });
        assert.equal(before[2],timezoneId);
        const travelling=await browser.newPage({timezoneId:'UTC',storageState:await zone.context().storageState()});
        await travelling.goto(process.env.TEST_URL);
        assert.deepEqual(await travelling.evaluate(()=>{
          const g=state.groups.find(g=>g.name==='Calendar');
          const turn=activeReminderStep(g);
          return [turn.at,turn.when,g.schedule.timeZone];
        }),before,'calendar slots keep their answered and snoozed times after travelling');
        await travelling.close();
      } else {
        assert.deepEqual(await zone.evaluate(()=>{
          const slot=(timeZone,startAt,unit='days',index=1)=>slotAt({timeZone,startAt,dayClock:'local'},{every:1,unit},index);
          return [
            slot('Australia/Sydney','2026-10-02T16:30:00.000Z'),
            slot('America/New_York','2026-10-31T05:30:00.000Z'),
            slot('Australia/Sydney','2026-01-30T21:00:00.000Z','months'),
            slot('Australia/Sydney','2026-01-30T21:00:00.000Z','months',3),
            slot('Australia/Sydney','2024-02-28T21:00:00.000Z','years')
          ];
        }),['2026-10-03T16:30:00.000Z','2026-11-01T05:30:00.000Z','2026-02-27T21:00:00.000Z',
          '2026-04-29T22:00:00.000Z','2025-02-27T21:00:00.000Z'],'calendar DST gaps, folds, month end and leap day');
      }
      await zone.close();
    }
    console.log('PASS '+engine.name()+' '+checks[0]+' reply checks and calendar, travel and snooze tests across three time zones');
  } finally { await browser.close(); }
}
(async()=>{await run(chromium); await run(webkit);})().catch(e=>{console.error(e);process.exitCode=1;});
