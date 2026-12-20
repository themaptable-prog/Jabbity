'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  try {
    const page = await browser.newPage({ timezoneId: 'Australia/Sydney' });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    const checks = await page.evaluate(() => {
      let checks = 0;
      function eq(got, expected, where) {
        if (JSON.stringify(got) !== JSON.stringify(expected)) {
          throw new Error(where + ' | got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(expected));
        }
        checks++;
      }
      const at = hour => new Date(Date.UTC(2029, 0, 7, 0, Math.round(hour * 60))).toISOString();
      const schedule = (extra = {}) => Jab.clean('schedule', {
        startAt: at(0), anchor: 'grid', repeats: [{ every: 1, unit: 'hours' }],
        allowance: 25, ...extra
      });
      const main = state.groups[0];
      const extra = { type: 'reminder', gid: main.gid, rid: 'extra', name: 'Additional' };
      const change = (g, i, kind, to) => changeReminderInstance(g, at(i), kind, to == null ? null : at(to));
      const rows = (g, h, n) => reminderInstances(g, at(h), n);
      const dto = (i, j = i, kind = 'scheduled') => ({ at: at(i), when: at(j), kind });
      main.schedule = schedule({ endsAfter: 1 });
      eq(main.schedule.changes, [], 'legacy schedules start without exceptions');
      eq(rows(main, -1), { upcoming: [dto(0)], due: [] }, 'upcoming one-off');
      eq(rows(main, 0), { upcoming: [], due: [dto(0)] }, 'exact instant is due');
      eq(change(main, 1, 'deleted'), false, 'past endAfter is not an instance');
      eq(change(main, 0.5, 'ignored'), false, 'off-grid identity');
      eq(change(main, 0, 'unknown'), false, 'reject unknown changes');
      eq(change(main, 0, 'snoozed'), false, 'snooze must have a destination');
      eq(change(main, 0, 'ignored', 2), false, 'manual actions cannot move');
      eq(change(main, 0, 'snoozed', 2), true, 'snooze one-off');
      eq(rows(main, 1), { upcoming: [dto(0, 2, 'snoozed')], due: [] }, 'past last base slot');
      eq(scheduleEnded(main, at(1)), false, 'snooze beyond the original end still pending');
      eq(nextDue(main, at(1)), at(2), 'effective next time');
      eq(currentDue(main, at(2.1)), at(2), 'grace follows snooze');
      eq(slotAnswered(main, at(0.1)), null, 'early event cannot consume snooze');
      eq(slotAnswered(main, at(2.1)), at(0), 'effective event matches original ID');
      eq(slotAnswered(main, at(3.1)), null, 'event outside effective interval');
      eq(missedFor(main, at(3)), [at(2)], 'missed follows snooze');
      const strip = schedGroups(at(3), [main])[0];
      eq(strip.missedInstances[0].at, at(0), 'strip skip uses original time');
      eq(strip.missed, [at(2)], 'strip displays new time');
      eq(change(main, 0, 'snoozed', 1), false, 'snooze cannot bring time forward');
      eq(change(main, 0, 'snoozed', 2), false, 'snooze cannot duplicate a time');
      eq(change(main, 0, 'snoozed', 3), true, 'repeat snooze');
      eq(main.schedule.changes.length, 1, 'one change per original instant');
      main.schedule = Jab.clean('schedule', JSON.parse(JSON.stringify(main.schedule)));
      eq(upcomingSlots(main, at(2), 4), [at(3)], 'schema round trip');
      const answer = satisfySchedule(main.gid, at(3.1), 'actual-log');
      eq(answer.at, at(0), 'record keeps original identity');
      eq(rows(main, 3.1), { upcoming: [], due: [] }, 'event removes effective alert');
      eq(change(main, 0, 'moved', 4), false, 'do not revive an auto-answered reminder');
      extra.schedule = schedule({ endsAfter: 1 });
      eq(rows(extra, 0).due, [dto(0)], 'extra reminder ignores matching primary log');
      eq(slotAnswered(extra, at(0.1)), null, 'extra cannot auto-answer');
      eq(handleOccurrence(extra, at(0), 'actioned'), null, 'follow-up does not append event answers');
      eq(change(extra, 0, 'actioned'), true, 'manual completion');
      eq(rows(extra, 1).due, [], 'completed one-off clears');
      eq(change(extra, 0, 'ignored'), false, 'stale buttons cannot overwrite an answer');
      eq(change(extra, 0, 'snoozed', 1), false, 'stale buttons cannot reschedule an answer');
      eq(state.occurrences.length, 1, 'manual completion does not append to event answers');
      main.schedule = schedule({ sid:'replacement', endsAfter:1 });
      eq(rows(main, 0).due, [dto(0)], 'replacement ignores legacy answers');
      eq(schedGroups(at(0), [main])[0].due, at(0), 'replacement strip ignores legacy answers');
      eq(scheduleHistoryKey(main) === scheduleHistoryKey(answer), false, 'history keys include schedule ID');
      eq(satisfySchedule(main.gid, at(0.1), 'new-log').sid, 'replacement', 'new schedule owns new answer');
      eq(state.occurrences.length, 2, 'both historical answers kept');
      eq(cleanOccurrences(state.occurrences, [main], [])[1].sid, 'replacement', 'ID survives reload');
      main.schedule = schedule({ sid:'again', endsAfter:4, endsOn:at(2.2) });
      eq(change(main, 3, 'deleted'), false, 'earliest of both bounds wins');
      eq(change(main, 2, 'moved', 4), true, 'move final before date cutoff to later');
      eq(change(main, 0, 'ignored'), true, 'ignore one time');
      eq(change(main, 1, 'deleted'), true, 'delete one time');
      eq(rows(main, 2.5), { upcoming:[dto(2, 4, 'moved')], due:[] }, 'other slots remain silent');
      eq(currentDue(main, at(4)), at(4), 'moved slot survives end date');
      eq(slotAnswered(main, at(1.1)), null, 'no match on deleted slot');
      eq(slotAnswered(main, at(4.1)), at(2), 'match after end date');
      extra.schedule = schedule({ neverAsk: true });
      eq(rows(extra, 5.5, 3).due, [dto(3), dto(4), dto(5)], 'recent due, sorted, even with map misses hidden');
      eq(missedFor(extra, at(5.5)), [], 'map misses hidden');
      eq(change(extra, 105, 'moved', 5.25), true, 'bring far-future slot forward');
      eq(change(extra, 1, 'moved', 5.75), true, 'bring old slot forward');
      eq(rows(extra, 5.5, 2), {
        upcoming:[dto(1, 5.75, 'moved'), dto(6)], due:[dto(5), dto(105, 5.25, 'moved')]
      }, 'exception candidates outside both normal windows');
      eq(change(extra, 1, 'moved', 6), true, 'move to coincide with another slot');
      eq(rows(extra, 5.5, 2).upcoming, [dto(1, 6, 'moved'), dto(6)], 'independent actions at a shared time');
      eq(upcomingSlots(extra, at(5.5), 2), [at(6), at(7)], 'one alert per instant with full lookahead');
      extra.schedule.pausedAt = at(5.5);
      eq(rows(extra, 6), { upcoming:[], due:[] }, 'paused suppresses all alerts');
      extra.schedule.pausedAt = null;
      extra.schedule.pauses = [{from:at(5.5),to:at(6.5)}];
      eq(rows(extra, 7, 2).due, [dto(105, 5.25, 'moved'), dto(7)], 'pause uses effective times');
      main.schedule = schedule({sid:'rolling', anchor:'rolling'});
      state.events.push({gid:main.gid, at:at(3.5)});
      eq(rows(main, 6.8, 4).due, [dto(6.5)], 'rolling exposes only latest');
      eq(change(main, 6.5, 'snoozed', 7.25), true, 'rolling snooze');
      eq(rows(main, 6.8, 2), {upcoming:[dto(6.5, 7.25, 'snoozed'),dto(7.5)],due:[]}, 'no old rolling slot resurfaces');
      eq(rows(main, 7.3, 2).due, [dto(6.5, 7.25, 'snoozed')], 'snoozed rolling slot due');
      eq(change(main, 6.5, 'actioned'), true, 'manual rolling completion');
      eq(rows(main, 7.3, 2).due, [], 'rolling completion clears backlog');
      eq(rows(main, 7.5, 2).due, [dto(7.5)], 'rolling advances');
      extra.schedule = schedule({anchor:'rolling'});
      eq(rows(extra, 1.2, 1).due, [dto(1)], 'merged rolling follow-up uses pinned anchor');
      state.events.pop();
      main.schedule = schedule({sid:'stopped'});
      eq(rows({...main, type:'circuit', loop:'complete'}, 0), {upcoming:[],due:[]}, 'completed circuit');
      extra.schedule = schedule({ startAt:'1970-01-01T00:00:00.000Z', repeats:[{every:1,unit:'minutes'}] });
      eq(rows(extra, 1, 3).due.length, 3, 'bounded old minute schedule');
      eq(rows(extra, 1, 0), {upcoming:[], due:[]}, 'zero means none');
      return checks;
    });
    assert.deepEqual(errors, []);
    console.log('Reminder instance checks passed (' + checks + ' cases).');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
