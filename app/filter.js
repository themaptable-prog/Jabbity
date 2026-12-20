/* ---------- THE FILTER ENGINE ----------
   One filter state serves the ladder, the History list and the body map, so the views can never
   disagree. Session-only; saved views (IDEA-26) persist named copies of it.

   THE FIRST MODULE OUT OF app.js, and it was chosen by measurement rather than by taste: of the
   subsystems considered it reached OUT the least. It reads six names it does not own - $,
   labelOf, reportedAt, HISTORY_DEFAULT, HIST_SORT_KEY, and nothing else - and every one of them
   is a plain reader. Nothing here calls back into rendering, which is what makes the boundary
   true rather than decorative. Twenty-two functions elsewhere depend on it.

   It loads BEFORE app.js, from index.html's own script tag, which is the single list build.js
   inlines from and the harness now reads. Nothing in this file may run at load time against a
   binding app.js owns; `let filter = emptyFilter()` is safe because emptyFilter is here. */
'use strict';

/* ---------- IDEA-22/23/24: the one filter engine ----------
   One filter state serves the ladder, the History list and the body map, so the views can
   never disagree. Session-only; saved views (IDEA-26) persist named copies of it. */
function emptyFilter() {
  return { q: '', from: null, to: null, timeFrom: null, timeTo: null, incActive: true, incArchived: true };
}

let filter = emptyFilter();

function filterIsOn() {
  const f = filter;
  return !!(f.q || f.from || f.to || f.timeFrom || f.timeTo || !f.incActive || !f.incArchived);
}

/* the filter's two halves, NAMED (O5): who a record belongs to, and when it happened. History
   and the ladder keep the whole test on the marker; Reports applies the date half per RECORD. */
function filterStateTextPass(e) {
  const f = filter;
  if (e.archived ? !f.incArchived : !f.incActive) return false;
  if (f.q) {
    /* labelOf, not e.label: the map shows the live group label, so search must find it */
    const hay = (labelOf(e) + ' ' + (e.note || '')).toLowerCase();
    if (!hay.includes(f.q.toLowerCase())) return false;
  }
  return true;
}

function filterDateTimePass(when) {
  const f = filter;
  const d = new Date(when);
  if (f.from && d < new Date(f.from + 'T00:00:00')) return false;
  /* 23:59:59 excluded the last second of the chosen day, so a marker logged at 23:59:59.400 was
     outside a range that named its own date. The day ends when the next one starts.
     AND "THE NEXT ONE STARTS" IS A CALENDAR STEP, NOT 24 ABSOLUTE HOURS. This read
     `+ 86400000`, which is the length of a day only when no transition intervenes. On the day the
     clocks go back the local day is 25 hours long, so the bound landed an hour SHORT and every
     record from 23:00 to 23:59:59.999 fell outside a range that named its own date. On the day
     they go forward it is 23 hours long, so the bound landed an hour LONG and pulled in the first
     hour of the NEXT day. setDate steps the local calendar, which is what the sentence above
     always said. The FROM bound needed nothing: it is local midnight with no arithmetic, and was
     measured right on both transitions in two zones. */
  if (f.to) {
    const end = new Date(f.to + 'T00:00:00');
    end.setDate(end.getDate() + 1);
    if (d >= end) return false;
  }
  if (f.timeFrom || f.timeTo) {
    const mins = d.getHours() * 60 + d.getMinutes();
    const p = t => { const [hh, mm] = t.split(':').map(Number); return hh * 60 + mm; };
    const lo = f.timeFrom ? p(f.timeFrom) : 0;
    const hi = f.timeTo ? p(f.timeTo) : 1439;
    if (lo <= hi ? (mins < lo || mins > hi) : (mins < lo && mins > hi)) return false; // window may wrap midnight
  }
  return true;
}

/* ix reaches here too, and this one hides in plain sight: the date half asks every marker when
   it was last reported, so switching a filter ON used to put the whole scan back whatever the
   style said. Every other row in the suite has the filter OFF, which is how it stayed invisible
   through a first cut of this change. */
function matchesFilter(e, ix) {
  if (!filterStateTextPass(e)) return false;
  /* the filter used to test the MARKER's own date while the ladder showed the event's, so the
     map and the ladder disagreed about which day something happened. One date, one answer. */
  if (!filterDateTimePass(reportedAt(e, ix))) return false;
  /* FEAT-26 / Hu's A2 ruling: the group facet is GONE from the shared filter. Which groups you
     can see is a body-page control now, and History, Reports and every export show them all.
     The three pages share only the active-and-archived choice. */
  return true;
}

/* the chips: one per active facet, each removable on its own */
function filterChips() {
  const f = filter, chips = [];
  if (f.q) chips.push({ k: 'q', label: '\u201c' + f.q + '\u201d' });
  if (f.from || f.to) chips.push({ k: 'range', label: (f.from || 'start') + ' \u2192 ' + (f.to || 'now') });
  if (f.timeFrom || f.timeTo) chips.push({ k: 'time', label: (f.timeFrom || '00:00') + '\u2013' + (f.timeTo || '23:59') });
  if (!f.incActive) chips.push({ k: 'noactive', label: 'archived only' });
  if (!f.incArchived) chips.push({ k: 'noarch', label: 'active only' });
  return chips;   // no group chip: groups are not part of the shared filter any more
}

/* IDEA-26: saved views */
/* HIST_SORT_KEY and HISTORY_DEFAULT stood here and at the History rule. Both are up with the
   limits now, above load() - cleanSavedViews reads them while the store is being read. */
function cleanSavedViews(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  return arr.slice(0, 20).map(v => {
    if (!v || typeof v.name !== 'string' || !v.name.trim()) return null;
    const vid = (typeof v.vid === 'string' && v.vid && !seen.has(v.vid)) ? v.vid : 'v-' + Math.random().toString(36).slice(2, 9);
    seen.add(vid);
    const f = Object.assign(emptyFilter(), v.filter || {});
    delete f.gids;               // Stage 0: History never grew a group facet - shed the stored field
    for (const k of ['q']) f[k] = typeof f[k] === 'string' ? f[k].slice(0, 80) : '';
    for (const k of ['from', 'to']) f[k] = (typeof f[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f[k])) ? f[k] : null;
    for (const k of ['timeFrom', 'timeTo']) f[k] = (typeof f[k] === 'string' && /^\d{2}:\d{2}$/.test(f[k])) ? f[k] : null;
    f.incActive = v.filter ? v.filter.incActive !== false : true;
    f.incArchived = v.filter ? v.filter.incArchived !== false : true;
    /* O1: a view stores the WHOLE rule now. An old save carrying the five-name sort converts
       here, once - cleanSavedViews runs at load, so persisted saves migrate the first time
       they are read and the old shape never travels again. */
    let raw = (v.rule && typeof v.rule === 'object') ? v.rule : null;
    if (!raw && v.sort && HIST_SORT_KEY[v.sort.key]) {
      raw = { key: HIST_SORT_KEY[v.sort.key], dir: v.sort.dir === -1 ? 'desc' : 'asc' };
    }
    const r = Object.assign({}, HISTORY_DEFAULT, raw || {});
    r.key = ['event', 'marker', 'group', 'time'].includes(r.key) ? r.key : 'event';
    r.dir = r.dir === 'asc' ? 'asc' : 'desc';
    for (const k of ['group', 'marker', 'date', 'sum', 'headers']) r[k] = r[k] ? 1 : 0;
    r.timeMode = r.timeMode === 'clock' ? 'clock' : 'stamp';
    r.rep = r.rep === 'recent' ? 'recent' : 'first';
    return { vid, name: v.name.trim().slice(0, 30), filter: f, rule: r, isDefault: !!v.isDefault };
  }).filter(Boolean);
}

/* ---------- AND THE ONE THAT ASKS IT OF AN ORPHAN ----------
   An event whose marker was deleted has no marker to be filtered BY, so it is asked directly: does
   its own date and time pass, and is it wanted at all. It reaches nothing but this file - filter,
   filterIsOn and filterDateTimePass - and it was sitting under THE REPORTS DATA LAYER because
   Reports was the first thing to need it. History asks it too, and app.js says so where the second
   caller stands: "matchesOrphanEvent was built for Reports and is exactly the piece this needs". */

/* the filter, applied to a record that HAS no marker: the state facet cannot apply, the text
   facet reads what the marker was (its dead copy), and the date facets read the record's own
   reported time - the same one-date rule as everywhere else */
function matchesOrphanEvent(v) {
  const f = filter;
  if (!filterIsOn()) return true;
  if (f.q) {
    const label = v.pendingLocation ? 'Location needed ' + (groupById(v.gid)?.name || '') : v.deadCopy?.name;
    const hay = (label || '').toLowerCase();
    if (!hay.includes(f.q.toLowerCase())) return false;
  }
  return filterDateTimePass(v.at);
}
