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
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('pageerror', err => errors.push(String(err)));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8765/');
    const checks = await page.evaluate(() => {
      const iso = local => new Date(local).toISOString();
      const rep = (unit, every = 1) => ({ every, unit });
      const g = { gid: 'test', type: 'series' };
      const schedule = (start, unit, extra) => {
        g.schedule = Jab.clean('schedule', {
          dayClock: 'local', startAt: iso(start), repeats: [rep(unit)], ...extra
        });
        return g.schedule;
      };
      let checks = 0;
      function eq(got, expected, name) {
        if (JSON.stringify(got) !== JSON.stringify(expected)) {
          throw Error(name + ' | got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(expected));
        }
        checks++;
      }
      // Local repeats recover the original hour after the spring clock gap.
      const d = schedule('2026-10-03T08:00', 'days');
      eq(nextDue(g, d.startAt), iso('2026-10-04T08:00'), 'spring +1 day');
      eq(slotAt(d, rep('weeks'), 1), iso('2026-10-10T08:00'), 'spring +1 week');
      eq(slotAt(d, rep('hours', 24), 1), iso('2026-10-04T09:00'), 'elapsed hours');
      eq(slotsBy(d, rep('days'), iso('2026-10-04T07:59')), 1, 'just before spring slot');
      eq(slotsBy(d, rep('days'), iso('2026-10-04T08:00')), 2, 'at spring slot');
      const legacy = Jab.clean('schedule', { startAt: d.startAt });
      eq(slotAt(legacy, rep('days'), 1), iso('2026-10-04T09:00'), 'legacy elapsed day');
      const autumn = schedule('2026-04-04T08:00', 'days');
      eq(slotAt(autumn, rep('days'), 1), iso('2026-04-05T08:00'), 'autumn +1 day');
      eq(slotAnswered(g, iso('2026-04-05T07:59')), autumn.startAt, 'late within 25-hour day');
      const gap = schedule('2026-10-03T02:30', 'days');
      eq(upcomingSlots(g, gap.startAt, 2), [iso('2026-10-04T03:30'), iso('2026-10-05T02:30')], 'DST gap');
      const m = schedule('2026-01-31T08:00', 'months');
      eq(upcomingSlots(g, m.startAt, 3), ['2026-02-28T08:00', '2026-03-31T08:00', '2026-04-30T08:00'].map(iso), 'month clamping');
      eq(slotAnswered(g, iso('2026-03-31T07:59')), iso('2026-02-28T08:00'), '31-day interval');
      eq(slotsBy(m, rep('months'), '2026-02-28T07:59:00+11:00'), 1, 'offset comparison');
      const y = schedule('2024-02-29T08:00', 'years');
      eq(slotAt(y, rep('years'), 1), iso('2025-02-28T08:00'), 'leap day');
      eq(slotAt(y, rep('years'), 4), iso('2028-02-29T08:00'), 'leap day returns');
      const end = schedule('2026-05-01T08:00', 'minutes', { endsAfter: 2, allowance: 25 });
      const at = iso('2026-05-01T08:01');
      eq(currentDue(g, at), at, 'last occurrence still due');
      eq(scheduleEnded(g, at), false, 'last occurrence inside grace');
      eq(currentDue(g, iso('2026-05-01T08:01:16')), null, 'grace elapsed');
      eq(scheduleEnded(g, iso('2026-05-01T08:01:16')), true, 'now ended');
      eq(slotAnswered(g, iso('2026-05-01T08:02')), null, 'no phantom actions past endsAfter');
      end.endsAfter = null;
      end.endsOn = at;
      eq(missedFor(g, iso('2026-06-01T00:00')), [end.startAt, at], 'long-ended grid remains accessible');
      eq(slotAnswered(g, iso('2026-05-01T08:02')), null, 'no phantom actions past endsOn');
      end.neverAsk = true;
      eq(missedFor(g, iso('2026-06-01T00:00')), [], 'missed prompts disabled');
      eq(currentDue(g, at), at, 'disable missed only');
      const multi = schedule('2026-05-01T08:00', 'hours', {
        repeats: [rep('hours', 3), rep('hours', 2)], allowance: 0
      });
      eq(upcomingSlots(g, multi.startAt, 5), [10, 11, 12, 14, 16].map(h => iso('2026-05-01T' + h + ':00')), 'merge unique intervals');
      const backlog = missedFor(g, iso('2026-06-01T10:20'));
      eq(backlog.length, Jab.limits.MAX_MISSED_SHOWN, 'missed cap');
      eq(backlog.at(-1), iso('2026-06-01T10:00'), 'most recent across intervals');
      eq(upcomingSlots(g, multi.startAt, 1, new Set([iso('2026-05-01T10:00')])), [iso('2026-05-01T11:00')], 'future handled slot');
      multi.pausedAt = multi.startAt;
      eq(upcomingSlots(g, multi.startAt, 5), [], 'paused alerts');
      eq(missedFor(g, iso('2026-06-01T00:00')), [], 'paused missed queue');
      multi.pausedAt = null;
      multi.pauses = [{ from: iso('2026-05-01T10:00'), to: iso('2026-05-01T14:00') }];
      eq(missedFor(g, iso('2026-05-01T14:01')), [multi.startAt, iso('2026-05-01T14:00')], 'pause skips its interval only');
      schedule('2026-05-01T08:00', 'hours', {
        repeats: [rep('hours', 12), rep('hours')], allowance: 25
      });
      eq(currentDue(g, iso('2026-05-01T09:35')), null, 'shared slots cannot be due and missed');
      eq(missedFor(g, iso('2026-05-01T09:35')).length, 2, 'shared slots count once');
      const rolling = schedule('2026-05-01T08:00', 'hours', { anchor: 'rolling' });
      state.events.push({ gid: g.gid, at: iso('2026-05-01T09:42') });
      eq(nextDue(g, rolling.startAt), iso('2026-05-01T10:42'), 'rolling first slot');
      eq(missedFor(g, iso('2026-06-01T00:00')), [], 'rolling no missed');
      state.events.pop();
      const ancient = schedule('1970-01-01T00:00', 'minutes');
      eq(nextDue(g, iso('2026-05-01T10:01')), iso('2026-05-01T10:02'), 'old fast schedule');
      ancient.startAt = new Date(8640000000000000).toISOString();
      eq(nextDue(g, ancient.startAt), null, 'date overflow safely handled');
      return checks;
    });
    await page.evaluate(() => {
      closeWalkthrough();
      showView('settings');
      showSetPage('Groups');
      openGroupDetail(state.groups[0].gid);
    });
    const checkExtraLink = async () => {
      await page.locator('.sch-extra').click();
      assert.equal(await page.locator('#reminder-group').inputValue(),
        await page.evaluate(() => state.groups[0].gid));
      assert.equal(await page.locator('#reminder-target').inputValue(), 'group');
      await page.locator('#reminder-cancel').click();
      await page.evaluate(() => {
        showView('settings'); showSetPage('Groups'); openGroupDetail(state.groups[0].gid);
      });
    };
    assert.equal(await page.locator('.sch-device').isVisible(), true);
    await checkExtraLink();
    await page.locator('.sch-add').click();
    const schedule = () => page.evaluate(() => state.groups[0].schedule);
    assert.equal((await schedule()).dayClock, 'local');
    const sid = (await schedule()).sid;
    assert.ok(sid);
    const accept = () => page.locator('#confirm-yes').click();
    await page.locator('.sch-start').fill('2031-08-03T10:30');
    await accept();
    assert.equal((await schedule()).startAt, '2031-08-03T00:30:00.000Z');
    await page.locator('.sch-ends').selectOption('after');
    await page.locator('.sch-ends-after').fill('3');
    await page.locator('.sch-ends-after').blur();
    await accept();
    assert.equal((await schedule()).endsAfter, 3);
    await page.locator('.sch-ends').selectOption('on');
    await page.locator('.sch-ends-on').fill('2031-08-09');
    await accept();
    assert.equal((await schedule()).endsOn, '2031-08-09T13:59:59.999Z');
    assert.equal((await schedule()).endsAfter, null);
    await page.locator('.sch-pause').click();
    await accept();
    assert.ok((await schedule()).pausedAt);
    await page.reload();
    assert.ok((await schedule()).pausedAt);
    await page.evaluate(() => {
      showView('settings'); showSetPage('Groups'); openGroupDetail(state.groups[0].gid);
    });
    await page.locator('.sch-pause').click();
    await accept();
    assert.equal((await schedule()).pausedAt, null);
    assert.equal((await schedule()).pauses.length, 1);
    await checkExtraLink();
    await page.locator('.sch-device').click();
    assert.equal(await page.locator('#view-reminders').isVisible(), true);
    await page.locator('[data-agenda=schedules]').click();
    await page.locator('.agenda-series .edit-schedule').first().click();
    assert.equal(await page.evaluate(() => state.settings.setPage), 'Groups');
    // A changed grid keeps historical slot IDs and offers a way out before editing.
    const original = await page.evaluate(() => {
      const g = state.groups[0];
      const prior = new Date(Date.now() - 86400000).toISOString();
      handleOccurrence(g, prior, 'ignored');
      return JSON.stringify(state.occurrences);
    });
    await page.locator('.sch-unit').selectOption('weeks');
    await page.locator('#confirm-no').click();
    assert.equal((await schedule()).repeats[0].unit, 'days');
    await page.locator('.sch-unit').selectOption('weeks');
    await page.locator('#confirm-yes').click();
    assert.equal((await schedule()).repeats[0].unit, 'weeks');
    assert.equal(await page.evaluate(() => JSON.stringify(state.occurrences)), original);
    assert.equal((await schedule()).sid, sid);
    // A movement attached to a now absent slot must not fire as a phantom.
    await page.evaluate(() => {
      const g = state.groups[0];
      const first = g.schedule.startAt;
      changeReminderInstance(g, first, 'snoozed', new Date(Date.parse(first) + 3600000).toISOString());
    });
    await page.locator('.sch-start').fill('2031-08-04T10:30');
    await accept();
    assert.equal((await schedule()).changes.length, 1);
    assert.equal(await page.evaluate(() => nextDue(state.groups[0])), '2031-08-04T00:30:00.000Z');
    await page.locator('.sch-delete').click();
    await accept();
    await page.locator('#confirm-no').click();
    assert.equal((await schedule()).sid, sid);
    await page.locator('.sch-delete').click();
    await accept(); await accept();
    assert.equal(await schedule(), null);
    assert.equal(await page.locator('.sch-extra').isVisible(), true);
    await page.locator('.sch-add').click();
    assert.notEqual((await schedule()).sid, sid);
    assert.equal(await page.evaluate(() => JSON.stringify(state.occurrences)), original);
    await page.evaluate(() => {
      const g = state.groups[0];
      g.schedule = Jab.clean('schedule', {
        startAt: new Date(Date.now() + 500).toISOString(), repeats: [{ unit: 'minutes', every: 1 }], endsAfter: 1
      });
      showView('body');
      renderSchedBanner();
    });
    await page.waitForFunction(() => document.getElementById('sched-banner').textContent.includes('Due now'), null, {timeout:3000});
    assert.deepEqual(errors, []);
    console.log('Schedule checks passed (' + checks + ' engine cases and mobile editor, reload and foreground timer).');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
