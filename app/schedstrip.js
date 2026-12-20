/* The map strip is an in-app status display. Device notifications are scheduled
   independently and don't rely on this visible-page refresh timer. */
'use strict';

function ignoreMissed(g, schedule, shown, target) {
  // Two reminders can have the same displayed time after a move. Verify
  // both times and the saved schedule, then answer only the original slot.
  if (liveReminder(g)?.schedule !== schedule ||
      !mapScheduleTimes(g).missedInstances.some(v => v.at === shown.at && v.when === shown.when)) {
    renderSchedBanner();
    return false;
  }
  return window.answerReminder(g, shown.at, 'ignored', null,
    { when:shown.when, sid:schedule.sid, mid:target?.mid, step:target?.step, pos:target?.pos, lap:target?.lap });
}

let schedRefreshTimer;
function refreshScheduleStrip() {
  clearTimeout(schedRefreshTimer);
  if (!document.hidden) {
    renderSchedBanner();
    refreshGroupScheduleStatus();
  }
}
document.addEventListener('visibilitychange', refreshScheduleStrip);
window.addEventListener('pageshow', refreshScheduleStrip);
window.addEventListener('pagehide', () => clearTimeout(schedRefreshTimer));

function renderSchedBanner(nowIso) {
  const host = $('sched-banner');
  if (!host) return;
  const now = nowIso || new Date().toISOString();
  const nowMs = Date.parse(now);
  const rows = schedGroups(now, reminderSources());
  const scroll = host.scrollLeft;
  const focus = host.contains(document.activeElement) ? document.activeElement.dataset.scheduleKey : null;
  host.textContent = '';
  host.hidden = rows.length === 0;
  document.body.classList.toggle('sched-on', rows.length > 0);
  clearTimeout(schedRefreshTimer);
  if (!rows.length) return;

  // Refresh at the next boundary, or when the displayed age can change.
  // Avoid a full renderAll() here as it rebuilds an in-progress editor.
  if (!document.hidden) {
    let delay = 30000;
    for (const r of rows) {
      if (r.next) delay = Math.min(delay, Date.parse(r.next) - nowMs);
      if (r.due) delay = Math.min(delay, r.expiry - nowMs + 1);
    }
    schedRefreshTimer = setTimeout(refreshScheduleStrip, Math.max(50, delay));
  }

  const say = txt => {
    const el = document.createElement('span');
    el.className = 'sched-say';
    el.textContent = txt;
    host.appendChild(el);
  };
  const chip = (key, txt, cls, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sched-chip' + (cls ? ' ' + cls : '');
    b.dataset.scheduleKey = key;
    b.textContent = txt;
    b.addEventListener('click', fn);
    host.appendChild(b);
    if (focus === key) b.focus({ preventScroll: true });
    return b;
  };

  const { g, missed, missedInstances, due, next } = rows[0];
  const review = row => window.openReminders({
    gid: row.g.gid, mid: row.g.mid, eid: row.g.eid,
    mode: row.due || row.missed.length ? 'due' : 'upcoming'
  });
  const key = group => JSON.stringify([group.gid, group.rid || null]);
  const count = slots => slots.length + (slots.length === Jab.limits.MAX_MISSED_SHOWN ? '+' : '');
  const name = chip('g' + key(g), g.name, 'sched-name', () => { setActiveGroup(g.gid); renderAll(); });
  name.title = 'Select group · ' + g.name;
  if (due) say('Due now · ' + fmtTime(due));
  chip('r' + key(g), missed.length ? 'Review · ' + count(missed) + ' missed' : 'Review',
    missed.length ? 'is-late' : '', () => review(rows[0]));
  if (missed.length) {
    const schedule = g.schedule, shown = missedInstances[0];
    const target = isActivityReminder(g) && activityTarget(g, shown.at);
    chip('s' + key(g) + shown.at, 'Skip ' + fmtShort(shown.when), '',
      () => ignoreMissed(g, schedule, shown, target));
  } else if (!due && next) {
    say('Next ' + fmtShort(next) + ' · in ' + spanText(Date.parse(next) - nowMs));
  }
  const last = lastActionAt(g);
  if (last && Date.parse(last) <= nowMs) say('Last ' + spanText(nowMs - Date.parse(last)) + ' ago');
  for (const r of rows.slice(1)) {
    const label = r.due ? 'Due now' : r.missed.length ? count(r.missed) + ' missed' : fmtShort(r.next);
    chip('r' + key(r.g), r.g.name + ' · ' + label, r.missed.length ? 'is-late' : '', () => review(r));
  }
  host.scrollLeft = scroll;
}
