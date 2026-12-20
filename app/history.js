/* ---------- THE HISTORY PAGE ----------
   The list of everything recorded: its sort rule, its selection, the toolbar that acts on that
   selection, and the Recent button that cycles through the last few markers.

   IT DRAWS THE SAME ROWS THE LADDER DRAWS, through buildRows in app/rows.js - which is why that
   builder became its own module in C12 rather than going with the ladder. This is the other
   surface it was waiting for.

   THREE NAMES IN THE SHELL, and all three are the SELECTION: `selection`, `recents` and
   `recentIdx`. The ladder and the group bar read them too, so they stay until the surface that
   owns selecting moves. Everything else this page needs is a module.

   setHistoryRule WRITES historyRule, WHICH LIVES IN app/rows.js. C1 left that binding behind
   deliberately when the ladder moved, with the reason written down: it is History's sort rule and
   filing it in the ladder's file would have been a boundary that lies. It went to the shared row
   model in C12, which is where both readers can see it. */
'use strict';

/* ---------- history ---------- */
/* WHAT IS TICKED IS WHAT IS ON SCREEN. This dropped an id only when its marker was GONE, so
   narrowing the filter after ticking left the hidden markers selected and Delete, Archive and Move
   all still reached them - the exact loss sel-all's I3 guard was written to stop, arriving one
   moment later. The sharpest case is not the search box: with "archived only" set the list shows
   ZERO rows while the toolbar reads "2 selected" with Delete enabled.
   ix is optional and passed by the caller that already has one - renderHistory builds an index for
   the page anyway, and matchesFilter without one sends reportedAt down its whole-list scan per
   marker, which is the cost item 3 exists to remove. */
function pruneSelection(ixIn) {
  if (!selection.size) return;
  /* renderAll calls this on the branch where History is HIDDEN and has no index to hand, and
     matchesFilter without one sends reportedAt down its whole-list scan once per ticked marker -
     the cost item 3 exists to remove. Built here only when there is a filter to apply and nobody
     supplied one. */
  const ix = ixIn || (filterIsOn() ? eventIndex() : null);
  for (const id of [...selection]) {
    const e = byId(id);
    if (!e) { selection.delete(id); continue; }
    if (filterIsOn() && !matchesFilter(e, ix)) selection.delete(id);
  }
}

/* the one door for History's rule, as setLadderRule is the ladder's (O1) */
function setHistoryRule(patch) {
  Object.assign(historyRule, patch);
  renderHistory();
}

function renderHistory() {
  const list = $('history-list');
  list.textContent = '';

  /* ONE INDEX FOR THE WHOLE PAGE, and this page asks for it four times over: buildRows twice
     (the live list and the archived section), renderRows twice, and the filter's date half once
     per marker on top. A third render surface, missed by the first cut of this change entirely. */
  const ix = eventIndex();
  const pass = e => !filterIsOn() || matchesFilter(e, ix);
  /* AFTER the index and before the rows: the ticked set has to be reconciled against the same
     test the rows are, and it has to happen before updateToolbar reads it at the end. */
  pruneSelection(ix);
  const rows = buildRows({
    rule: historyRule,
    markers: actives().filter(pass),
    /* O3 (Hu, 2026-08-19): the orphan row obeys the filter like every other row - its text
       facet reads what the marker WAS (the dead copy), its date facets read its own time.
       matchesOrphanEvent was built for Reports and is exactly the piece this line lacked. */
    /* the index already holds the sentinel's records, grouped - asking it costs nothing where
       a fresh filter over every record costs a pass */
    orphans: eventsOfMarker(NO_MARKER_ID, ix)
      .filter(v => !filterIsOn() || matchesOrphanEvent(v)),
    window: 0
  }, ix);
  /* O1: the shared header, driving History's own rule - the axes and the four-way time sort
     reach this page at last */
  list.appendChild(buildLadHead(historyRule, setHistoryRule, rows));
  renderRows(list, rows, { selectable: true, onOpen: id => openModal(id), ix: ix });

  /* ITEM 25: archived stays a SECTION rather than becoming a fifth axis. It is orthogonal to
     grouping and folding - a thing is archived or it is not, whatever the rows are gathered by. */
  const arch = archivedList().filter(pass);
  const empty = $('history-empty');
  empty.hidden = Boolean(rows.length || arch.length);
  empty.textContent = filterIsOn() ? 'No markers or records match this filter.' : 'Nothing recorded yet.';
  if (arch.length) {
    const h = document.createElement('h2');
    h.className = 'panel-title archived-header';
    h.textContent = 'Archived';
    list.appendChild(h);
    renderRows(list, buildRows({ rule: historyRule, markers: arch, orphans: [], window: 0 }, ix),
      { selectable: true, onOpen: id => openModal(id), ix: ix });
  }
  updateToolbar();
}

function updateToolbar() {
  const n = selection.size;
  $('sel-count').textContent = n + (n === 1 ? ' marker selected' : ' markers selected');
  let hasActive = false, hasArchived = false;
  for (const id of selection) {
    const e = byId(id);
    if (e) (e.archived ? hasArchived = true : hasActive = true);
  }
  $('bulk-delete').disabled = n === 0;
  $('bulk-archive').disabled = !hasActive;
  $('bulk-unarchive').disabled = !hasArchived;
}

/* selection memory — "temp stores the most recent ticked items" */
function snapshotSelection() {
  if (!selection.size) return;
  const arr = [...selection].sort();
  const key = arr.join(',');
  recents = recents.filter(r => r.join(',') !== key);
  recents.unshift(arr);
  if (recents.length > MAX_RECENTS) recents.length = MAX_RECENTS;
}

function cycleRecent() {
  if (!recents.length) { snapshotSelection(); if (!recents.length) { toast('No recent selections yet'); return; } }
  if (recentIdx === -1) {
    snapshotSelection();
    const currentKey = [...selection].sort().join(',');
    recentIdx = (recents.length > 1 && recents[0].join(',') === currentKey) ? 1 : 0;
  } else {
    recentIdx = (recentIdx + 1) % recents.length;
  }
  selection = new Set(recents[recentIdx].filter(id => byId(id)));
  renderHistory();
}

/* ---------- history toolbar ---------- */
$('sel-all').addEventListener('click', () => {
  snapshotSelection();
  // I3: only what you can actually SEE. It used to tick every entry in the store, so a
  // bulk delete destroyed rows the filter was hiding from you.
  const ix = filterIsOn() ? eventIndex() : null;
  selection = new Set(state.entries.filter(e => !ix || matchesFilter(e, ix)).map(e => e.id));
  recentIdx = -1;
  renderHistory();
});

$('sel-none').addEventListener('click', () => {
  snapshotSelection();
  selection = new Set();
  recentIdx = -1;
  renderHistory();
});

$('sel-recent').addEventListener('click', cycleRecent);
