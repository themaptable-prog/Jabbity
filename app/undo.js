/* Undo stores changes to the records as one step, including their events
   and schedule answers. Only a full restore also snapshots portable settings. */
'use strict';

/* ---------- FEAT-18: undo / redo ----------
   Steps are taken from the markers themselves, so every way of changing one — tapping, the
   marker menu, the edit popup, bulk actions, a restore — makes exactly one step, while
   settings and zoom (which are not marker changes) never clutter the stack. */
const HISTORY_MAX = 50;
const HISTORY_MEMORY_BYTES = 24 * 1024 * 1024;

function pushSnapshot(stack, snapshot) {
  stack.push(snapshot);
  let bytes = stack.reduce((total, text) => total + text.length * 2, 0);
  while (stack.length > 1 && (stack.length > HISTORY_MAX || bytes > HISTORY_MEMORY_BYTES)) {
    bytes -= stack.shift().length * 2;
  }
}

const UNDO_KEY = 'jabbity.undo.v1';

let histPast = [], histFuture = [], histSnap = null, histApplying = false;

/* BUG-23: a slider fires on every step. Each step saved, and with any marker carrying its
   own size each step CHANGED the entries - so one drag pushed fifty undo steps and threw
   away everything before it. While suspended the state still saves; only the history step
   waits, and one is recorded when the drag settles. */
let histSuspend = false, histSuspendTimer = null;

function saveCoalesced() {
  histSuspend = true;
  save();
  clearTimeout(histSuspendTimer);
  histSuspendTimer = setTimeout(finishHistoryDrag, 700);
}

function finishHistoryDrag() {
  if (!histSuspend) return;
  clearTimeout(histSuspendTimer);
  histSuspend = false;
  save();
}

// Retain the most recent steps that fit in both the user budget and
// the actual browser quota. Never leave an old stack for a different log.
function persistUndo() {
  if (storeRefused() || storageWarned || !storeCurrent()) return;
  try {
    const room = Math.max(0, storageBudgetBytes() - storageUsed(UNDO_KEY));
    const prefix = '{"v":' + SCHEMA + ',"stack":[';
    const suffix = ']}';
    const tail = [];
    let remaining = Math.floor(room / 2) - prefix.length - suffix.length;
    // Encode each step once. Rebuilding every possible tail in turn used to
    // allocate dozens of copies of large logs in quick succession.
    for (let i = histPast.length - 1; i >= 0 && tail.length < 12; i--) {
      if (histPast[i].length > remaining) break;
      const item = JSON.stringify(histPast[i]);
      remaining -= item.length + (tail.length ? 1 : 0);
      if (remaining < 0) break;
      tail.unshift(item);
    }
    while (tail.length) {
      try { localStorage.setItem(UNDO_KEY, prefix + tail.join(',') + suffix); return; }
      catch (err) { if (err.name !== 'QuotaExceededError') return; }
      tail.shift();
    }
    localStorage.removeItem(UNDO_KEY);
  } catch (err) { /* The log has already been saved. */ }
}

function loadUndo() {
  if (storeRefused() || !storedBaseline) return;
  try {
    const raw = localStorage.getItem(UNDO_KEY);
    const o = raw ? JSON.parse(raw) : null;
    const arr = (o && acceptsStoreVersion(o.v) && Array.isArray(o.stack)) ? o.stack : null;
    if (arr && arr.every(x => typeof x === 'string')) histPast = arr.slice(-HISTORY_MAX);
  } catch (err) { /* start with an empty stack */ }
}

/* C5: the snapshot is no longer entries-only. Groups and the two group-bearing settings
   ride with it, because an entries-only stack is what made undo resurrect markers whose
   group had gone, lose a rotation on a move, and split one change into two steps. */
function snapNow() {
  return JSON.stringify({
    /* v is the record list. Without it undo restored the markers and left the events where they
       were: undoing a placement kept its event, pointing at a marker that no longer existed, and
       undoing a delete brought the marker back with nothing attached. An event is a record in its
       own right, so the stack has to hold it exactly as it holds markers and groups. */
    // Groups own their primary schedule, follow-ups and changes to individual times.
    e: state.entries, g: state.groups, y: state.styles, l: state.rules, v: state.events,
    /* snapNow is also the CHANGE DETECTOR - it compares serialised text - so a collection
       left out of it means handling an occurrence is not a change and pushes no undo step */
    o: state.occurrences, r: state.responses,
    a: state.settings.activeGid || null, s: state.settings.activeSetGid || null
  });
}

function snapshotWithSettings(snapshot, settings) {
  return JSON.stringify({ ...JSON.parse(snapshot), p: portableSettings(settings) });
}

function recordHistory(now = snapNow(), beforeRestore) {
  if (histSnap === null) { histSnap = now; return; }
  if (histApplying || histSuspend || (now === histSnap && !beforeRestore)) return;
  pushSnapshot(histPast, beforeRestore ? snapshotWithSettings(histSnap, beforeRestore) : histSnap);
  histFuture.length = 0;
  histSnap = now;
  persistUndo();
  renderHistoryButtons();
}

function applyHistory(from, to) {
  finishHistoryDrag();
  closePlacePop();
  if (!$('tally-value-pop').hidden) closeTallyValuePop(true);
  closeMenu();
  if (!from.length) return false;
  if (storeRefused()) { syncSaveBanner(); return false; }
  const current = state;
  let target, reverse;
  try {
    const o = JSON.parse(from[from.length - 1]);
    target = decodeRecords({ entries: o.e, groups: o.g, rules: o.l, styles: o.y, events: o.v, occurrences: o.o, responses: o.r });
    target.schema = SCHEMA;
    target.settings = o.p ? restoreSettings(o.p, current.settings) : JSON.parse(JSON.stringify(current.settings));
    target.settings.activeGid = typeof o.a === 'string' ? o.a : null;
    target.settings.activeSetGid = typeof o.s === 'string' ? o.s : null;
    reverse = o.p ? snapshotWithSettings(histSnap, current.settings) : histSnap;
  } catch (err) {
    from.pop();
    renderHistoryButtons();
    persistUndo();
    toast('Could not read that undo step. The log is unchanged.');
    return false;
  }
  histApplying = true;
  let committed = false;
  try {
    state = target;
    ensureAnyGroup();
    ensureStyles();
    normalize();
    reconcileGroupRefs();
    committed = save({ transactional: true });
    if (!committed) {
      toast('Could not save that step. The log is unchanged.');
      return false;
    }
    from.pop();
    pushSnapshot(to, reverse);
    // The cleaner, normalisation and dead-copy refresh can change property
    // order. Compare the next edit to the state actually written.
    histSnap = snapNow();
    persistUndo();
  } finally {
    if (!committed) { state = current; invalidateSlots(); }
    histApplying = false;
  }
  cancelMove(false);
  applyTheme(); applyAnimSpeed(); applyUiScale(); applyReadingComfort(); applyHandMode();
  applyView(); renderAll();
  if (modalId) renderModalEvents(modalId);
  return true;
}

const undo = () => { if (applyHistory(histPast, histFuture)) toast('Undone'); };
const redo = () => { if (applyHistory(histFuture, histPast)) toast('Redone'); };

function renderHistoryButtons() {
  $('btn-undo').disabled = $('hb-undo').disabled = !histPast.length;
  $('btn-redo').disabled = !histFuture.length;
  $('hist-undo').disabled = !histPast.length;
  $('hist-redo').disabled = !histFuture.length;
}

$('hist-undo').addEventListener('click', undo);

$('hist-redo').addEventListener('click', redo);


$('btn-undo').addEventListener('click', undo);

$('btn-redo').addEventListener('click', redo);

$('hb-undo').addEventListener('click', undo);
