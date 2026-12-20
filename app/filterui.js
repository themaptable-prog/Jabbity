/* ---------- THE FILTER PANEL ----------
   The panel itself: the date and time boxes, the include switches, the quick ranges, the group and
   marker chips, the search boxes on both lists, and the saved views row.

   THE ENGINE HAS BEEN IN app/filter.js SINCE BATCH 1 AND ITS UI NEVER FOLLOWED. `filter`,
   `emptyFilter`, `matchesFilter` and `filterChips` moved out first because they are pure - they
   answer whether a record passes - and everything that lets a person SAY what to filter by stayed
   behind. Splitting an engine from its only controls is not a boundary, it is an unfinished move.

   IT WAS SPLIT ACROSS TWO BANNERS, which is why it took this long to see. Four of these -
   `dropChip`, `renderFilterGroups`, `filterChanged`, `applyView2` - sit four thousand lines away
   under a banner reading THE RESOLVER, and the actual resolver left for app/look.js in A1. The
   other seven are under 'Set 4 UI wiring'. Measured as one set they are eleven declarations and
   sixteen listeners reaching out to four names in the shell.

   IT DOES NOT LIVE IN app/filter.js, and that is a load-order fact rather than a preference. The
   engine loads ABOVE the store, because `cleanSavedViews` runs inside `let state = load()`. This
   file calls `renderAll`, wires DOM at load, and reads `historyRule` from app/rows.js - all of
   which sit below the store. Appending it to the engine would drag the panel above the store to
   sit beside a function that has to be there.

   filterChanged IS THE ONE WAY THE PANEL SPEAKS: every control above ends by calling it, and it is
   the single place that saves and repaints. Sixteen listeners and one exit. */
'use strict';

function dropChip(k) {
  if (k === 'q') filter.q = '';
  else if (k === 'range') { filter.from = null; filter.to = null; }
  else if (k === 'time') { filter.timeFrom = null; filter.timeTo = null; }
  else if (k === 'noactive') filter.incActive = true;
  else if (k === 'noarch') filter.incArchived = true;
  filterChanged();
}

/* D1/D2: its own function, so a group change can repaint it. It was built once when the
   panel opened and never resynced - which is how ticking a box after using a bar chip
   pushed a DUPLICATE id into the filter. */
function renderFilterGroups() {
  // A3: exactly the same row of group buttons, at a relative size, so you never have to close
  // the filter to change which groups you are looking at
  renderGroupRow($('fp-groups'));
}

function filterChanged() {
  renderFilterUI();
  renderAll();
}

function applyView2(v) {
  filter = Object.assign(emptyFilter(), JSON.parse(JSON.stringify(v.filter)));
  Object.assign(historyRule, v.rule || HISTORY_DEFAULT);
  filterChanged();
}

/* ---------- Set 4 UI wiring: filter panel, chips, sort, saved views, view tools ---------- */
function renderFilterUI() {
  // the two search boxes mirror one state
  if ($('lad-search').value !== filter.q) $('lad-search').value = filter.q;
  if ($('hist-search').value !== filter.q) $('hist-search').value = filter.q;
  // chips in both homes
  for (const hostId of ['chips-ladder', 'chips-history']) {
    const host = $(hostId);
    host.textContent = '';
    filterChips().forEach(c => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = c.label + ' ';
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '\u00d7';
      x.setAttribute('aria-label', 'Remove this filter');
      x.addEventListener('click', () => dropChip(c.k));
      chip.appendChild(x);
      host.appendChild(chip);
    });
  }
  renderViewsRow();
}

function renderViewsRow() {
  const host = $('views-row');
  host.textContent = '';
  state.settings.savedViews.forEach(v => {
    const chip = document.createElement('span');
    chip.className = 'chip view';
    const name = document.createElement('button');
    name.type = 'button';
    name.textContent = v.name;
    name.addEventListener('click', () => { applyView2(v); toast('View \u201c' + v.name + '\u201d applied'); });
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'star' + (v.isDefault ? ' on' : '');
    star.textContent = '\u2605';
    star.setAttribute('aria-pressed', String(!!v.isDefault));
    star.setAttribute('aria-label', v.isDefault
      ? 'History opens with \u201c' + v.name + '\u201d \u2014 stop that'
      : 'Open History with \u201c' + v.name + '\u201d');
    star.addEventListener('click', () => {
      const was = v.isDefault;
      state.settings.savedViews.forEach(x => { x.isDefault = false; });
      v.isDefault = !was;
      save(); renderViewsRow();
    });
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = '\u00d7';
    x.setAttribute('aria-label', 'Delete this view');
    x.addEventListener('click', async () => {
      if (!await confirmBox('Delete the view \u201c' + v.name + '\u201d?')) return;
      state.settings.savedViews = state.settings.savedViews.filter(x2 => x2.vid !== v.vid);
      save(); renderViewsRow();
    });
    chip.append(name, star, x);
    host.appendChild(chip);
  });
  /* A35: this function cleared its host a moment ago, taking the (i) mounted there at boot with
     it. mountInfoIcons is idempotent now that attachInfo asks whether the button is present
     rather than trusting a flag, so any (i) a repaint destroyed comes back here. */
  mountInfoIcons();
}

function openFilterPanel(anchorEl, withSave) {
  const fp = $('filter-panel');
  $('fp-from').value = filter.from || '';
  $('fp-to').value = filter.to || '';
  $('fp-tfrom').value = filter.timeFrom || '';
  $('fp-tto').value = filter.timeTo || '';
  $('fp-active').checked = filter.incActive;
  $('fp-arch').checked = filter.incArchived;
  renderFilterGroups();
  $('fp-save-row').hidden = !withSave;
  $('fp-clear-row').hidden = withSave;      // Clear all lives in the save row when there is one
  fp.hidden = false;
  const r = anchorEl.getBoundingClientRect();
  const f = fixedPlacer(fp);                                   // BUG-19: scale-proof
  f.put(clamp(r.left, 8, Math.max(8, f.vw - f.w - 8)),
        clamp(r.bottom + 6, 8, Math.max(8, f.vh - f.h - 8)));
}

function closeFilterPanel() { $('filter-panel').hidden = true; }

$('fp-close').addEventListener('click', closeFilterPanel);

$('fp-from').addEventListener('change', () => { filter.from = $('fp-from').value || null; filterChanged(); });

$('fp-to').addEventListener('change', () => { filter.to = $('fp-to').value || null; filterChanged(); });

$('fp-tfrom').addEventListener('change', () => { filter.timeFrom = $('fp-tfrom').value || null; filterChanged(); });

$('fp-tto').addEventListener('change', () => { filter.timeTo = $('fp-tto').value || null; filterChanged(); });

$('fp-active').addEventListener('change', () => { filter.incActive = $('fp-active').checked; filterChanged(); });

$('fp-arch').addEventListener('change', () => { filter.incArchived = $('fp-arch').checked; filterChanged(); });

const clearFilterAll = () => { filter = emptyFilter(); filterChanged(); closeFilterPanel(); };

$('fp-clear').addEventListener('click', clearFilterAll);

$('fp-clear-alt').addEventListener('click', clearFilterAll);

document.querySelectorAll('#filter-panel [data-range]').forEach(btn =>
  btn.addEventListener('click', () => {
    const v = btn.getAttribute('data-range');
    // BUG-22: toISOString gives the UTC calendar date, but the filter compares against
    // LOCAL midnight - so near either end of the day "Today" selected the wrong one.
    const day = d => localDay(d);
    const today = new Date();
    if (v === 'all') { filter.from = null; filter.to = null; }
    else if (v === 'today') { filter.from = day(today); filter.to = day(today); }
    else {
      const from = new Date(today.getTime() - (Number(v) - 1) * 864e5);
      filter.from = day(from); filter.to = day(today);
    }
    filterChanged();
    openFilterPanel($('hist-filter-btn').offsetParent ? $('hist-filter-btn') : $('vt-filter'), !$('fp-save-row').hidden);
  }));

$('fp-view-save').addEventListener('click', () => {
  const name = $('fp-view-name').value.trim().slice(0, 30);
  if (!name) { toast('Give the view a name'); return; }
  const v = cleanSavedViews([{ name, filter, rule: Object.assign({}, historyRule), isDefault: $('fp-view-default').checked }])[0];
  if (v.isDefault) state.settings.savedViews.forEach(x => { x.isDefault = false; });
  state.settings.savedViews.push(v);
  save();
  $('fp-view-name').value = '';
  closeFilterPanel();
  renderViewsRow();
  toast('View \u201c' + name + '\u201d saved');
});

let searchDebounce = null;

function wireSearch(id) {
  $(id).addEventListener('input', () => {
    clearTimeout(searchDebounce);
    const v = $(id).value;
    searchDebounce = setTimeout(() => { filter.q = v.trim(); filterChanged(); }, 250);
  });
}

wireSearch('lad-search');

wireSearch('hist-search');

$('hist-filter-btn').addEventListener('click', () => openFilterPanel($('hist-filter-btn'), true));

$('vt-filter').addEventListener('click', () => openFilterPanel($('vt-filter'), true));

$('view-save').addEventListener('click', () => openFilterPanel($('hist-filter-btn'), true));

/* ---------- CLOSING THE PANEL BY TAPPING AWAY FROM IT ----------
   A capture-phase pointerdown that closes the filter panel unless the tap was inside it or on one
   of the three buttons that open it. The three exceptions are the reason this cannot be a generic
   dismissal in the shell: they are this panel's own openers, named here beside the panel.

   ANCHORED ON A LINE INSIDE THE BLOCK. app.js has two top-level pointerdown listeners opening with
   the identical line - this one and the placement popup's - so the extractor's uniqueness assert
   refused the prefix and the inner: form names the right one. Same shape as the four keydown
   handlers in C9. */

/* the filter panel dismisses like the other popovers */
document.addEventListener('pointerdown', evt => {
  const fp = $('filter-panel');
  if (!fp.hidden && !fp.contains(evt.target) &&
      !evt.target.closest('#hist-filter-btn') && !evt.target.closest('#vt-filter') && !evt.target.closest('#view-save')) {
    closeFilterPanel();
  }
}, true);
