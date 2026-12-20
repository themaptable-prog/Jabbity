/* The map strip is an in-app status display. Device notifications are scheduled
   independently and don't rely on this visible-page refresh timer. */
'use strict';

function ignoreMissed(g, nowIso, shown) {
  const list = missedFor(g, nowIso);
  // Never skip a different time if a reminder changed as the user tapped.
  if (!list.length || (shown && !list.includes(shown))) { renderSchedBanner(); return false; }
  const o = handleOccurrence(g, shown || list[0], 'ignored', null);
  if (!o) { toast('That is the most handled occurrences the store can keep'); return false; }
  save(); renderAll();
  return true;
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

function renderSchedBanner(nowIso) {
  const host = $('sched-banner');
  if (!host) return;
  const now = nowIso || new Date().toISOString();
  const nowMs = Date.parse(now);
  const rows = schedGroups(now);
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
      if (r.due) delay = Math.min(delay, scheduleExpiry(r.g.schedule, r.due) - nowMs + 1);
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

  const { g, missed, due, next } = rows[0];
  const activate = group => { setActiveGroup(group.gid); renderAll(); };
  const count = slots => slots.length + (slots.length === Jab.limits.MAX_MISSED_SHOWN ? '+' : '');
  if (state.occurrences.length >= Jab.limits.MAX_OCCURRENCES) {
    say('Schedule history full · cannot mark times complete');
  }
  chip('g' + g.gid, g.name, '', () => activate(g));
  if (due) say('Due now · ' + fmtTime(due));
  if (missed.length) {
    chip('m' + g.gid, count(missed) + ' missed', 'is-late', () => activate(g));
    chip('s' + g.gid + missed[0], 'Skip ' + fmtShort(missed[0]), '',
      () => ignoreMissed(g, new Date().toISOString(), missed[0]));
  } else if (!due && next) {
    say('Next ' + fmtShort(next) + ' · in ' + spanText(Date.parse(next) - nowMs));
  }
  const last = lastActionAt(g);
  if (last && Date.parse(last) <= nowMs) say('Last ' + spanText(nowMs - Date.parse(last)) + ' ago');
  for (const r of rows.slice(1)) {
    const label = r.due ? 'Due now' : r.missed.length ? count(r.missed) + ' missed' : fmtShort(r.next);
    chip('g' + r.g.gid, r.g.name + ' · ' + label, r.missed.length ? 'is-late' : '', () => activate(r.g));
  }
  host.scrollLeft = scroll;
}
