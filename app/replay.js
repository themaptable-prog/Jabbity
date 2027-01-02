/* ---------- WATCHING THE LOG HAPPEN ----------
   IDEA-34: replay. The pool of moments, the step through them, the bar that scrubs, the flash as
   each marker arrives, and the timer that plays it.

   FIVE NAMES IN THE SHELL: renderStage and flashMarker belong to the body map, heatMode and
   passesHeatFacets to the heat overlay, and movingId is the current interaction. None is replay's
   to take.

   REPLAY IS A VIEW AND WRITES NOTHING, which the gesture layer enforces rather than this file:
   DEBT-01 records that marker gestures stayed fully live over a replay - a tap counted a tally, a
   press opened the editor, a hold opened a menu that could archive or delete - each writing to the
   store and pushing an undo step against a timeline you were only watching. The stage's pointerup
   asks `replay.on` before it does anything, and says so when it refuses.

   THE BANNER IT LEFT WAS THE MOST CROWDED IN THE FILE. app.js filed FIVE separate things under
   IDEA-34: this, the ladder's long-press state, tally placing, `nextDueId`, and `renderStage`
   itself - the body map's renderer. Twelfth banner to name one thing and hold several, and the
   most extreme of them. */
'use strict';

/* ---------- IDEA-34: replay ---------- */
/* IDEA-34: replay owns its settings - historical sets AND groups are chosen here, on the
   replay bar, not by leaving for the app-wide filter. gids [] means every group.

   Hu, 2026-08-15: "the run bar doesn't need to go through time the markers were made, it goes
   through the order they were made" - so the bar steps by INDEX over a time-ordered list. The id
   says WHICH thing; the index says WHEN in the run it happens. That is the whole change: the old
   bar interpolated a timestamp across min..max in 1000 slices, so a log made over a month spent
   nine tenths of its travel on empty afternoons, and two taps a second apart landed in the same
   slice. Stepping by index gives every moment equal weight, which is what watching a log back is
   for. */
let replay = {
  on: false, playing: false, i: 0, steps: [], firstIdx: new Map(),
  rate: 1, incArchived: false, gids: [], timer: null
};

/* one step at Normal speed; the rate divides it, so Slow is 1.2s and Very fast is 120ms */
const REPLAY_STEP_MS = 600;

/* the replay honours the cascade like the map it plays over - it had no visibility term at all,
   only its own gids picker, which is the VIEW half */
function replayPool() {
  return state.entries.filter(e =>
    e.x !== null && (replay.incArchived || !e.archived) &&
    (!replay.gids.length || replay.gids.includes(e.gid || '__none')) &&
    /* the RECORD's visibility, which the replay had no term for at all - only its own gids
       picker, and that is the view half. A replay plays over the body map, so it honours what
       the body map honours. */
    visibleOf(e) &&
    // groups are replay's OWN setting here; every facet of the app-wide filter still applies
    (!filterIsOn() || passesHeatFacets(e)));
}

/* ONE STEP IS ONE MOMENT in the making of the log: a marker being placed, an event firing, or
   both at once. REF-33 keeps markers and events as separate records, and a series tap writes both
   in the same millisecond - replaying that as two steps read as a stutter, the marker appearing
   and then pulsing one press of play later. Same marker, same instant, one step. A tally marker's
   placement and its later presses are genuinely different moments, so they stay separate. */
function replaySteps() {
  const pool = replayPool();
  const ids = new Set(pool.map(e => e.id));
  const raw = [];
  /* Hu 6.1: the run bar orders on the event's reported date, and on the marker's create stamp
     where it has no event. An event may therefore sort BEFORE the marker it belongs to - that is
     real, it is what back-dating from a previous system looks like, and replayFirstIdx already puts
     a marker on the map from its first step whichever kind that step is. */
  for (const e of pool) raw.push({ id: e.id, at: new Date(e.created).getTime(), place: true, fire: false });
  for (const v of state.events) {
    if (ids.has(v.mid)) raw.push({ id: v.mid, at: new Date(v.at).getTime(), place: false, fire: true });
  }
  /* Belt and braces, and worth saying so: a placement sorts ahead of an event sharing its
     millisecond. It is NOT what stops an event firing on an undrawn marker - the merge below
     already collapses a same-marker, same-instant pair, and every placement is pushed before
     every event into a stable sort, so the tie is settled twice over before this runs. A
     mutation flipping it changed nothing in 149 checks. It stays as a statement of the
     intended order, so reordering the pushes above cannot quietly invert it. */
  raw.sort((a, b) => (a.at - b.at) || ((b.place ? 1 : 0) - (a.place ? 1 : 0)));
  const steps = [];
  for (const s of raw) {
    if (!isFinite(s.at)) continue;              // an unparseable date is not a moment
    const last = steps[steps.length - 1];
    if (last && last.id === s.id && last.at === s.at) {
      last.place = last.place || s.place;
      last.fire = last.fire || s.fire;
      continue;
    }
    steps.push(s);
  }
  return steps;
}

/* a marker is on the map from its FIRST step onward - built once per open, because renderStage
   asks it for every marker on every tick */
function replayFirstIdx(steps) {
  const m = new Map();
  steps.forEach((s, i) => { if (!m.has(s.id)) m.set(s.id, i); });
  return m;
}

const replayLast = () => replay.steps.length - 1;

const replayInterval = () => Math.max(60, Math.round(REPLAY_STEP_MS / (replay.rate || 1)));

function updateReplayGroupName() {
  const btn = $('replay-groups');
  const names = replay.gids.map(gid => (groupById(gid) || {}).name).filter(Boolean);
  btn.textContent = !names.length ? 'All medications' : (names.length === 1 ? names[0] : names.length + ' medications');
}

/* The buttons keep focus while a filter change rebuilds the timeline. */
function renderReplayGroups() {
  updateReplayGroupName();
  const pop = $('replay-gpop');
  pop.textContent = '';
  const help = document.createElement('p');
  help.className = 'hint';
  help.textContent = 'Leave all off to replay every medication.';
  pop.appendChild(help);
  const addG = (gid, name) => {
    const cb = statusButton(name, replay.gids.includes(gid));
    cb.addEventListener('change', () => {
      if (cb.checked) replay.gids.push(gid);
      else replay.gids = replay.gids.filter(g => g !== gid);
      updateReplayGroupName();
      if (replay.on) replayOpen();
    });
    pop.appendChild(cb);
  };
  state.groups.forEach(g => addG(g.gid, g.name));
}

function replayOpen() {
  const steps = replaySteps();
  // An empty selection must leave the filters reachable, even on the next
  // visit. Otherwise selecting an empty group locks the user out of replay.
  if (!replay.on && !steps.length && !state.entries.some(e => e.x !== null)) {
    toast('No placed markers to replay');
    return;
  }
  if (replay.playing) replayPause();
  updateReplayGroupName();
  document.body.classList.add('replay-on');
  // DEBT-01 follow-up: the stage is inert during a replay, so a placement left pending would
  // sit behind a banner telling you to tap a body that will not answer
  if (movingId) { cancelMove(true); toast('Placement cancelled — the map is showing a replay'); }
  replay.steps = steps;
  replay.firstIdx = replayFirstIdx(steps);
  replay.i = 0;
  replay.on = true;
  replay.playing = false;
  heatMode = 'none';                      // one lens at a time
  setHidden($('replay-bar'), false);
  renderReplayBar();
  renderStage(); replayFlash();
}

function replayClose() {
  document.body.classList.remove('replay-on');
  replay.on = false; replay.playing = false;
  clearInterval(replay.timer); replay.timer = null;
  replay.steps = []; replay.firstIdx = new Map(); replay.i = 0;
  $('replay-gpop').hidden = true;
  $('replay-groups').setAttribute('aria-expanded', 'false');
  setHidden($('replay-bar'), true);
  renderStage(); renderLadder();
}

/* stopping is its own door: opening the ladder, reaching the end and scrubbing the slider all
   need to stop the clock WITHOUT closing the replay, and each used to do it its own way */
function replayPause() {
  replay.playing = false;
  clearInterval(replay.timer); replay.timer = null;
  renderReplayBar();
}

function replayGoTo(i) {
  replay.i = clamp(Math.round(i), 0, Math.max(0, replayLast()));
  renderReplayBar(); renderStage(); replayFlash();
}

/* Hu: animate a marker when its event fires. A placement needs no flash - the marker arriving IS
   the animation - and Hu has since ruled that BOTH fire on a newly placed marker, because it is
   both: it arrived, and something happened at it. */
/* Hu: two animations, and a newly created marker can trigger both - it IS both. The burst is
   drawn first so the arrow lands into a marker that is already growing, which is the order the two
   things happened in. */
function replayFlash() {
  const s = replay.steps[replay.i];
  if (!s) return;
  if (s.place) flashMarker(s.id, 'create');
  if (s.fire) flashMarker(s.id, 'fire');
}

function replayTick() {
  const last = replayLast();
  if (replay.i >= last) { replayPause(); return; }
  replayGoTo(replay.i + 1);
  if (replay.i >= last) replayPause();
}

function replayPlayPause() {
  if (!replay.on || !replay.steps.length) return;
  if (replay.playing) { replayPause(); return; }
  replay.playing = true;
  if (replay.i >= replayLast()) replayGoTo(0);   // play from the start again
  clearInterval(replay.timer);
  replay.timer = setInterval(replayTick, replayInterval());
  renderReplayBar();
}

function renderReplayBar() {
  if (!replay.on) return;
  const last = replayLast();
  const sl = $('replay-slider');
  sl.disabled = last < 0;
  $('replay-play').disabled = last < 0;
  sl.min = '0';
  sl.max = String(Math.max(0, last));
  sl.value = String(replay.i);
  const s = replay.steps[replay.i];
  /* the position is the reading that matters now, so it leads; the time follows it as context
     rather than standing in for it. fmtFull stood here and spelled out "Sat, 15 Aug 2026,
     11:59:53" - long enough to wrap the bar onto a third line on a phone. The ladder's own two
     formats say the same thing in a third of the width, and they are already on screen beside
     it, so the two now read alike. */
  const when = s ? ' · ' + fmtDay(s.at) + ' ' + fmtClock(s.at) : '';
  $('replay-when').textContent = last < 0 ? 'No matches'
    : (replay.i + 1) + '/' + (last + 1) + when;
  sl.setAttribute('aria-valuetext', last < 0 ? 'No matches'
    : (replay.i + 1) + ' of ' + (last + 1) + when);
  $('replay-play').textContent = replay.playing ? '⏸' : '▶';
}

/* ---------- AND THE BAR'S OWN SIX CONTROLS ----------
   Play and pause, close, the speed, which groups are included, whether archived markers are shown,
   and the slider that scrubs.

   THE SWEEP CAUGHT ALL SIX IN THE SAME PASS THAT MOVED REPLAY, as it has for the gesture layer,
   the group bar and the camera's resize handles. Nine modules have now been split from their own
   controls; the last four were each closed inside the pass that opened them, and the four before
   that took anywhere from one batch to twelve to notice. */

$('replay-play').addEventListener('click', replayPlayPause);

$('replay-close').addEventListener('click', replayClose);

$('replay-rate').addEventListener('change', () => {
  replay.rate = Number($('replay-rate').value) || 1;
  /* the rate divides the INTERVAL now rather than multiplying a time step, so a running clock has
     to be restarted for a speed change to be felt at all */
  if (replay.playing) { clearInterval(replay.timer); replay.timer = setInterval(replayTick, replayInterval()); }
});

$('replay-groups').addEventListener('click', evt => {
  const pop = $('replay-gpop');
  const opening = pop.hidden;
  if (opening) renderReplayGroups();
  pop.hidden = !opening;
  $('replay-groups').setAttribute('aria-expanded', String(opening));
  if (opening && evt.detail === 0) pop.querySelector('button')?.focus();
});

$('replay-gpop').addEventListener('keydown', evt => {
  if (evt.key !== 'Escape') return;
  evt.preventDefault();
  evt.stopPropagation();
  $('replay-groups').click();
  $('replay-groups').focus();
});

$('replay-arch').addEventListener('change', () => {
  replay.incArchived = $('replay-arch').checked;
  if (replay.on) replayOpen();
});

$('replay-slider').addEventListener('input', () => {
  /* scrubbing stops the clock: leaving it running means the next tick drags the handle out from
     under the finger holding it, one step further on than where it was put */
  if (replay.playing) replayPause();
  replayGoTo(Number($('replay-slider').value));
});

/* ---------- AND THE BUTTON THAT OPENS IT ----------
   The toolbar toggle, which was the seventh replay control and the only one still
   wired from the shell. The other six came in C-batches; this one stayed because it
   also shuts the ladder, and a sweep looking for a statement that reaches exactly ONE
   module could not see it. setDrawer is the one name this file borrows for it. */

$('vt-replay').addEventListener('click', () => {
  if (replay.on) replayClose();
  else { setDrawer(false); replayOpen(); }
});
