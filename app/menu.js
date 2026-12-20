/* ---------- THE MENU THAT OPENS ON A MARKER ----------
   The action menu: where it is anchored, what it does when a choice is taken, the buttons it is
   built from, and the chooser it raises when an orphan record needs a marker to belong to.

   IT REACHES ONE NAME IN THE SHELL - renderStage - once it takes the element it opens. `menu` is
   `const menu = $('menu')`, read at load, and it was in app.js while everything that opened,
   closed and positioned it moved out around it.

   ITS DISMISSAL DID NOT COME, and that is measured rather than forgotten. app.js has one
   capture-phase pointerdown that closes the value pad, the placement popup AND this menu, and
   assigns menuDismissId - the shell's flag for a tap that has been spent. C17 tried to move it into
   app/placepop.js on a sweep that had truncated the statement at a brace inside its own comment,
   and the suite caught half a listener at load. One listener serving three surfaces belongs to none
   of them; it stays in the shell until the stage's gestures move. */
'use strict';

const menu = $('menu');

/* ---------- marker action menu ---------- */
/* A47: a menuId was declared here and written on every open and close, and read by nobody. The
   menu's own handlers close over the id they were built with, so nothing ever needed to ask. */
let menuAnchorX = 0, menuAnchorY = 0; // the original tap point — Back re-opens here, not at the drifted corner

let menuCommit = null; // IDEA-61: an inline editor's pending change, applied on any dismissal

function closeMenu() {
  const c = menuCommit; menuCommit = null;
  if (c) c(); // dismissing an inline edit keeps the work — the change is undoable, losing it is not
  menu.hidden = true;
}

function menuButton(label, fn, danger) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'item' + (danger ? ' danger' : '');
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}

/* a plain list chooser. It builds its OWN overlay: an earlier version reused the confirm
   overlay's card, which detached the confirm buttons from the one-time listeners bound at
   boot and killed every confirm dialog in the app from then on. */
/* GIVING AN ORPHAN A MARKER BACK. The sentinel is a state you could enter and not leave: a record
   whose marker was deleted could be seen in the ladder and thrown away, and nothing could put it
   somewhere. Attaching is the other half of the choice the delete offered.

   It takes the whole RUN, not one record - the row you pressed is a run of taps, and attaching one
   of four to a marker while its neighbours stay orphaned is not a thing anyone means to do. The
   group follows the marker, because gid is a maintained copy of the marker's. */
function attachOrphans(run) {
  const evs = (run && run.all) ? run.all : [];
  if (!evs.length) return;
  if (offerPendingPlacement(evs)) return;
  const rows = actives().filter(m => orphanTarget(evs, m)).map(m => ({
    id: m.id,
    label: markerName(m) + ' \u00b7 ' + ((groupOf(m) || {}).name || 'no group')
  }));
  const count = evs.length + (evs.length === 1 ? ' record' : ' records');
  const choices = rows.map(r => ({ gid: r.id, label: r.label }));
  choices.push({gid: null, label: 'Delete ' + count + '…', danger: true});
  openChooser(rows.length ? 'Attach ' + count + ' to a marker' : 'No compatible marker for ' + count,
    choices, async pick => {
      if (pick !== null) { attachOrphansTo(evs, pick); return; }
      if (!await confirmEventDeletion(evs, 'Delete ' + count + ' without a marker?')) return;
      const targets = new Set(evs);
      if (state.events.filter(v => targets.has(v) && isOrphanEvent(v)).length !== targets.size) {
        toast('Those records changed. Review them before deleting.');
        return;
      }
      removeEvents(v => targets.has(v));
      save(); renderAll(); toastU('Deleted ' + count);
    });
}

/* THE MOVE ITSELF, split from the picker so one path does it however the marker was chosen - and so
   a check can exercise it without driving a modal. The stale deadCopy is cleared here and save()
   writes the NEW marker's name into it on the way out, which is Hu's rule: every event may carry
   the copy, it is current while the reference resolves, and it only stops being updated when the
   marker stops existing. The name is a misnomer for a live record and always was. */
function orphanTarget(evs, m) {
  const target = groupOf(m);
  if (!m || m.archived || m.id === NO_MARKER_ID || !target) return false;
  return evs.every(v => {
    const from = groupById(v.gid);
    const tally = from ? from.type === 'tally' : Boolean(v.unit);
    if (tally !== (target.type === 'tally')) return false;
    return !tally || (v.unit || tallyUnit(from)) === tallyUnit(target);
  });
}

// A pending position belongs to exactly one completion, even when History
// has combined several nearby records into one visible row.
function offerPendingPlacement(evs) {
  const pending = evs.filter(v => v.pendingLocation);
  if (!pending.length) return false;
  if (pending.length === 1) placePendingRecord(pending[0].eid);
  else openChooser('Which record needs a position?', pending.map(v => ({
    gid: v.eid, label: (groupById(v.gid)?.name || 'Record') + ' · ' + fmtDay(v.at) + ' · ' + fmtClock(v.at)
  })), eid => placePendingRecord(eid));
  return true;
}

function attachOrphansTo(evs, mid) {
  if (evs?.length && offerPendingPlacement(evs)) return false;
  const m = byId(mid);
  if (!evs?.length || !orphanTarget(evs, m)) return false;
  const events = new Map(state.events.map(v => [v.eid, v]));
  if (evs.some(v => events.get(v.eid) !== v || !isOrphanEvent(v))) {
    toast('Those records changed. Review them before attaching.');
    return false;
  }
  if (evs.filter(v => v.gid !== m.gid).length > groupEventRoom(m.gid)) {
    toast('There is no room for these records in that group.');
    return false;
  }
  const links = linkedFollowUps(new Set(), evs);
  const target = groupOf(m);
  if (!hasReminderRoom(target, links.filter(link => link.g !== target).length)) return false;
  moveLinkedFollowUps(links, target, m.id);
  for (const v of evs) { v.mid = m.id; v.gid = m.gid; delete v.deadCopy; }
  save(); renderAll();
  toastU(evs.length + (evs.length === 1 ? ' record is' : ' records are') + ' now on ' + markerName(m));
  return true;
}

let chooserEl = null;   // the open chooser, tracked so Escape and the overlay gate see it

function closeChooser() { if (chooserEl) { chooserEl.remove(); chooserEl = null; } }

/* opts.check adds a toggle. Its state is passed to onPick as the second argument. */
function openChooser(title, rows, onPick, opts) {
  closeChooser();
  const ov = document.createElement('div');
  chooserEl = ov;
  ov.id = 'chooser-overlay';
  ov.className = 'overlay';
  const card = document.createElement('div');
  card.className = 'card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  const h = document.createElement('h2');
  h.id = 'chooser-title';
  card.setAttribute('aria-labelledby', h.id);
  h.textContent = title;
  card.appendChild(h);
  const list = document.createElement('div');
  list.className = 'chooser-list';
  const close = () => { ov.remove(); if (chooserEl === ov) chooserEl = null; };
  let checkEl = null;
  for (const r of rows) {
    const b2 = document.createElement('button');
    b2.type = 'button'; b2.className = r.danger ? 'btn danger' : 'btn';
    b2.textContent = r.label;
    b2.addEventListener('click', () => {
      const on = !!(checkEl && checkEl.checked);
      close(); onPick(r.gid, on);
    });
    list.appendChild(b2);
  }
  card.appendChild(list);
  if (opts && opts.check) {
    checkEl = statusButton(opts.check.label, opts.check.checked);
    card.appendChild(checkEl);
  }
  const act = document.createElement('div');
  act.className = 'card-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button'; cancel.className = 'btn';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', close);
  act.appendChild(cancel);
  card.appendChild(act);
  ov.appendChild(card);
  // A map pointerup can open this overlay before the browser dispatches
  // its follow-up click. Only accept a pointer click that started here.
  // Keyboard and assistive activations have detail zero.
  let pressed = null;
  const target = evt => evt.target.closest('button') || evt.target;
  ov.addEventListener('pointerdown', evt => { pressed = target(evt); }, true);
  ov.addEventListener('pointercancel', () => { pressed = null; }, true);
  ov.addEventListener('click', evt => {
    const startedHere = target(evt) === pressed;
    pressed = null;
    if (evt.detail && !startedHere) {
      evt.preventDefault();
      evt.stopImmediatePropagation();
      return;
    }
    if (evt.target === ov) close();
  }, true);
  document.body.appendChild(ov);
}

/* ---------- AND THE THINGS THAT OPEN IT ----------
   The marker menu itself, the group menu, where a menu is placed, the rung editor it raises, and
   the picker for choosing a group to copy or move into.

   C25 MOVED THE MENU AND LEFT ITS OPENERS, because they sit four hundred lines away under 'PASS
   H: copy, copy-to, and change group'. That banner held three unrelated things: these five menu
   functions, the two ways a marker changes group (now in app/markers.js), and markerNear, the
   stage's hit test (now in app/camera.js). Tenth banner in this restructure holding more than it
   names.

   groupStatusText CAME WITH THEM and has exactly one caller: openGroupMenu, twenty lines below.

   FIVE SHELL NAMES REMAIN - groupsChanged, movingId, renderAll, renderStage and showView - and
   three of those are repainting and navigating, which are the shell's. movingId and groupsChanged
   belong to the group bar, which the measurement has twice refused to cut. */

/* the picker both Copy to... and Change group... use. The marker's own group is included,
   and the origin is named so you can always see where it is coming from. */
function openGroupPicker(e, title, onPick) {
  const from = groupOf(e);
  /* IT OFFERS ONLY WHAT IT WILL ACCEPT - the same shape offerMergeGroup uses, and for the same
     reason. Listing a destination the endpoint then refuses is a control that lies. */
  const rows = state.groups.filter(g => !crossesType(e, g.gid)).map(g => ({
    gid: g.gid,
    label: g.name + groupKindLabel(g) + (from && g.gid === from.gid ? '  \u2190 where it is now' : '')
  }));
  if (!rows.length || (rows.length === 1 && from && rows[0].gid === from.gid)) {
    toast('There is no other group that ' +
      (from && from.type === 'tally' ? 'counts amounts' : 'records placements') +
      ' to put this marker in');
    return;
  }
  openChooser(title, rows, onPick);
}

function menuSection(title) {
  const label = document.createElement('div');
  label.className = 'menu-section-label';
  label.textContent = title;
  menu.appendChild(label);
}

function openMenu(id, cx, cy) {
  const e = byId(id); if (!e) return;
  setActive(id);
  menuCommit = null;
  menuAnchorX = cx; menuAnchorY = cy;
  menu.textContent = '';
  const head = document.createElement('div');
  head.className = 'menu-head';
  const gT = groupOf(e);
  const isTally = !!(gT && gT.type === 'tally');
  head.textContent = isTally ? gT.name : ('Rung ' + rungOf(id) + ' · ' + fmtShort(reportedIso(e)));
  menu.appendChild(head);
  menuSection('Record');
  menu.appendChild(menuButton('Details…', () => { closeMenu(); openModal(id); }));
  if (!isTally) {
    const latest = markerEditRecord(id);
    if (latest && (gT?.quantity || latest.quantity)) {
      const amount = menuButton('Latest amount · ' + quantityText(latest.quantity), () => {
        closeMenu();
        window.editRecordQuantity(latest);
      });
      amount.classList.add('menu-quantity');
      menu.appendChild(amount);
    }
  }

  /* B1, Hu's ruling: no popup when the marker is placed - the value is pre-filled, and the
     quick way to raise or lower it is here, on the long press that already opens this menu.
     "Details..." below is the way to the full edit page, as it always was. */
  if (isTally) {
    const row = document.createElement('div');
    row.className = 'menu-step';
    const cur = () => Number.isFinite(e.tallyAmount) ? e.tallyAmount
      : ((gT.tally && Number.isFinite(gT.tally.amount)) ? gT.tally.amount : 1);
    const val = document.createElement('span');
    val.className = 'menu-step-val';
    const paint = () => { val.textContent = cur() + ' ' + tallyUnit(gT); };
    const step = (label, d) => {
      const b2 = document.createElement('button');
      b2.type = 'button'; b2.className = 'btn small';
      b2.textContent = label;
      b2.setAttribute('aria-label', d > 0 ? 'More' : 'Less');
      b2.addEventListener('click', ev2 => {
        ev2.stopPropagation();
        e.tallyAmount = clamp(cur() + d, 1, TALLY_MAX);
        paint(); save(); renderStage(); renderLadder();
      });
      return b2;
    };
    paint();
    row.append(step('−', -1), val, step('+', 1));
    menu.appendChild(row);
  }

  if (e.gid) {
    menuSection('Reminders');
    menu.appendChild(recordReminderButton({ gid: e.gid, mid: id }));
  }
  menuSection('Position');
  menu.appendChild(menuButton('Move', () => {
    movingId = id;
    $('move-banner-text').textContent = 'Tap the new spot for this marker';
    $('move-banner').hidden = false;
    stage.classList.add('moving');
    setDrawer(false);
    closeMenu();
  }));
  if (!isTally) menu.appendChild(menuButton('Ladder position…', () => menuEditRung(e)));
  const slot = slotOf(id);
  if (!isTally && !isCircuit(gT)) menu.appendChild(menuButton(
    e.pin !== null ? 'Unlock number ' + e.pin : 'Lock number' + (slot ? ' ' + slot.num : ''),
    () => {
      if (e.pin !== null) unlockEntry(id); else lockEntry(id);
      save(); renderAll(); closeMenu();
      toast(e.pin !== null ? 'Number ' + e.pin + ' locked to this marker' : 'Number unlocked');
    }));
  menuSection('Copy or change group');
  menu.appendChild(menuButton('Create from copy', () => {
    const c = copyEntryInto(e, e.gid, {});
    if (!c) return;
    setActive(c.id);
    save(); renderAll(); closeMenu();
    toastU('Copied \u2014 the copy is the newest marker');
  }));
  menu.appendChild(menuButton('Copy to\u2026', () => {
    closeMenu();
    openGroupPicker(e, 'Copy this marker to', gid => {
      const c = copyEntryInto(e, gid, {});
      if (!c) return;
      setActive(c.id);
      groupsChanged();
      toastU('Copied into ' + (groupById(gid) || {}).name);
    });
  }));
  menu.appendChild(menuButton('Change group\u2026', () => {
    closeMenu();
    openGroupPicker(e, 'Move this marker to', gid => {
      if (moveEntryToGroup(id, gid)) {
        groupsChanged();
        toastU('Moved to ' + (groupById(gid) || {}).name);
      }
    });
  }));
  menuSection('Archive or remove');
  menu.appendChild(menuButton('Archive', () => {
    archiveEntry(id);
    save(); renderAll(); closeMenu();
    toastU('Archived — restore from History');
  }));
  menu.appendChild(menuButton('Delete', async () => {
    closeMenu();
    if (!await deleteEntryAsking(id)) return;
    save(); renderAll(); toastU('Deleted');
  }, true));
  placeMenu(cx, cy);
}

/* Keep the popover inside the viewport. Measured AFTER the content is in place, and clamped
   with an explicit low bound so a popover wider than the screen pins to the left edge rather
   than being pushed off it by a negative upper bound. */
/* THE GROUP CHIP'S MENU. It READS and it NAVIGATES; it writes nothing, and that is not
   restraint but arithmetic: the chip's own tap already cycles hidden -> active -> hidden, and
   bodyHidden is a session Set rather than a stored field, so every state a body-map user wants
   is one tap away already. A second door to it would be the shape this project keeps paying for.
   The start-up flag went to the Settings card, where every other group field's writer lives.

   What is left is the one thing with no other home - the four flags in words - and the way
   through to everything else. Small, and honestly so. */
/* THE FOUR FLAGS, IN WORDS. This is the only place the app says what a chip says in colour: the
   chip's own tap cycles hidden -> active -> hidden, so what it IS at any moment is otherwise
   readable only by decoding its fill, its ring and whether it is hollow. It lived inside the
   group sheet and moved out with its one remaining reader when the sheet went. */
function groupStatusText(g) {
  const bits = [];
  bits.push(state.settings.activeGid === g.gid ? 'taking taps' : 'not taking taps');
  bits.push(groupShown(g.gid) ? 'shown on the body' : 'hidden on the body');
  if (g.rotation) bits.push(state.settings.activeSetGid === g.gid ? 'rotation followed' : 'rotation not followed');
  if (g.defaultActive) bits.push('start-up group');
  return bits.join(' · ');
}

function openGroupMenu(gid, anchorEl) {
  const g = groupById(gid);
  if (!g) return;
  closeMenu();
  menuCommit = null;
  menu.textContent = '';

  const head = document.createElement('div');
  head.className = 'menu-head';
  head.textContent = g.name + groupKindLabel(g);
  menu.appendChild(head);

  const status = document.createElement('div');
  status.className = 'menu-step';
  status.textContent = groupStatusText(g);
  menu.appendChild(status);
  menuSection('Reminders');
  menu.appendChild(recordReminderButton({ gid }));
  menuSection('Group');

  menu.appendChild(menuButton('Its settings\u2026', () => {
    /* no closeMenu() here: showView does it for every non-body view, and a mutant proved a
       call of my own could be deleted with nothing noticing. A line that cannot change an
       outcome is a claim the next reader has to disprove. */
    showView('settings');
    showSetPage('Groups');
    openGroupDetail(gid);
  }));

  const r = anchorEl && anchorEl.getBoundingClientRect
    ? anchorEl.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
  placeMenu(r.left, r.top + r.height);
}

function placeMenu(cx, cy) {
  closeInfo();          // the mirror of openInfo's closeMenu(): one popover on screen at a time
  menu.hidden = false;
  menu.scrollTop = 0;
  const f = fixedPlacer(menu);
  const maxL = Math.max(8, f.vw - f.w - 8);
  const maxT = Math.max(8, f.vh - f.h - 8);
  f.put(clamp(cx + 8, 8, maxL), clamp(cy + 8, 8, maxT));
}

function menuEditRung(e) {
  menu.textContent = '';
  const max = actives().length;
  const wrap = document.createElement('div');
  wrap.className = 'inline-edit';
  const stepper = document.createElement('div');
  stepper.className = 'stepper';
  const minus = menuButton('−', () => { input.value = String(clamp((parseInt(input.value, 10) || 1) - 1, 1, max)); });
  minus.classList.add('btn', 'small');
  const input = document.createElement('input');
  input.type = 'number'; input.min = '1'; input.max = String(max); input.value = String(rungOf(e.id));
  const rung0 = input.value;
  menuCommit = () => {
    if (input.value === rung0) return;
    const v = parseInt(input.value, 10);
    if (!Number.isFinite(v)) return;
    moveToRung(e.id, v);
    save(); renderAll(); toastU('Moved to rung ' + rungOf(e.id));
  };
  const plus = menuButton('+', () => { input.value = String(clamp((parseInt(input.value, 10) || 1) + 1, 1, max)); });
  plus.classList.add('btn', 'small');
  stepper.append(minus, input, plus);
  const row = document.createElement('div');
  row.className = 'inline-row';
  const back = menuButton('Back', () => { menuCommit = null; openMenu(e.id, menuAnchorX, menuAnchorY); });
  back.classList.add('btn', 'small');
  const apply = menuButton('Apply', () => {
    const v = parseInt(input.value, 10);
    if (!Number.isFinite(v)) { toast('Enter a rung number'); return; }
    menuCommit = null;
    moveToRung(e.id, v);
    save(); renderAll(); closeMenu(); toastU('Moved to rung ' + rungOf(e.id));
  });
  apply.classList.add('btn', 'small', 'primary');
  row.append(back, apply);
  wrap.append(stepper, row);
  menu.appendChild(wrap);
  placeMenu(menuAnchorX, menuAnchorY);
}
