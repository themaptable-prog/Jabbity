/* ---------- HOW A MOMENT IS WRITTEN DOWN ----------
   Five formatters and the one memoised Intl instance behind them. Every surface that shows a time
   goes through these, so they are the reason two views never disagree about what a date says.

   THEY WERE SCATTERED ACROSS FOUR PARTS OF app.js - localDay near the top, fmtShort and fmtFull
   a thousand lines later, fmtDay and fmtClock inside the LADDER's section - and three of them
   were already being called from app/reports.js. Cutting the ladder without lifting these first
   would have put a formatter reports depends on inside the ladder's file, which is a boundary
   that lies about what depends on what.

   A leaf: they reach out to nothing but each other, and fourteen references reach in. */
'use strict';

/* tallyGrouped stood here - the only reader g.tally.window ever had, and nothing called it. A
   saved, editable, per-group setting with a dead reader is a setting that silently does nothing,
   which is worse than not offering it. The window is read by eventRuns now, from the group. */
/* groupEvents stood here and walked the group's MARKERS to reach its events, while eventsOfGroup
   reads the event's own gid. Two answers to one question: a kept orphan was in one and not the
   other, so the tap toast's daily total and the ladder disagreed about the same group on the same
   day. One owner now - eventsOfGroup - and it is the event's own gid that decides, because that is
   the field the record carries. */
/* BUG-22: the local calendar date as YYYY-MM-DD, which is what every date filter in the
   app compares against. Building it from toISOString silently shifted it by the timezone
   offset - an hour before midnight in the east, or after it in the west. */
function localDay(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/* ---------- formatting ---------- */
function fmtShort(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' +
    d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function fmtFull(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
    ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/* THE LADDER'S TWO FORMATTERS, BUILT ONCE. They were built PER CALL, and the ladder calls
   both per row - so a long log paid for thousands of identical formatter constructions to
   print the same shape of date over and over. Measured on 8200 rows: ~880 ms inline against
   ~80 ms hoisted.

   THE TRAP, AND IT IS WHY THIS IS WRITTEN DOWN RATHER THAN JUST DONE. A constructed
   Intl.DateTimeFormat FREEZES ITS TIMEZONE at construction; toLocaleDateString resolves it
   per call. So these are built LAZILY and only once the app is running - and any check about
   dates must boot the sandbox INSIDE its withTimezone block, which is what the suite already
   does. A row that booted outside and formatted inside would be green for the wrong reason.

   Lazy rather than at load, so nothing is constructed before a timezone is settled.

   AND THE isNaN GUARD BECAME LOAD-BEARING. toLocaleDateString on an invalid date returned the
   words "Invalid Date"; a constructed formatter THROWS a RangeError. Measured by removing the
   guard: the whole check suite dies rather than printing something ugly. The guard was already
   here and reads the same, but it is now the difference between a bad date and a broken app. */
let _fmtDayF = null, _fmtClockF = null;

function fmtDay(at) {
  const d = new Date(at);
  if (isNaN(d)) return '';
  if (!_fmtDayF) _fmtDayF = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
  return _fmtDayF.format(d);
}

function fmtClock(at) {
  const d = new Date(at);
  if (isNaN(d)) return '';
  if (!_fmtClockF) _fmtClockF = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  return _fmtClockF.format(d);
}

/* ---------- FOUR MORE, AND THE SAME ARGUMENT AS THE FIRST FIVE ----------
   fmtDate, fmtTime, and the pair that move a moment in and out of a datetime-local input.

   C0 LIFTED FIVE FORMATTERS OUT OF THREE PLACES IN app.js AND MISSED THESE, because they are
   filed a thousand lines away under a banner that says 'model helpers'. They are not model
   helpers. They format a date, which is what every function already in this file does.

   THE COST WAS REAL, not tidiness. app/backup.js and app/ladder.js both call them, and both load
   BEFORE app.js - so two modules were reaching forward into the last script on the page for a
   four-line date formatter. Nothing broke, because the calls happen when a panel is drawn rather
   than when the file loads, but it is the same shape as the boot faults that have cost this
   project a log: a dependency pointing the wrong way, waiting for someone to call it earlier.

   They reach out to nothing at all. */

function fmtDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function fmtTime(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function toLocalInput(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

function fromLocalInput(v) {
  const d = new Date(v);
  return isNaN(d) ? null : d.toISOString();
}
