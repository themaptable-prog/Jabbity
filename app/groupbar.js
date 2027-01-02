/* The Body group button names one recording target. Map visibility is a
   separate, session-only choice. History, reports and alerts ignore it. */
'use strict';

let bodyHidden = new Set();
const groupShown = gid => !bodyHidden.has(gid || '');
const shownGids = () => state.groups.map(g => g.gid).filter(groupShown);

function setDefaultGroup(gid) {
  for (const g of state.groups) g.defaultActive = g.gid === gid;
  save();
}

function setActiveGroup(gid) {
  const g = gid ? groupById(gid) : null;
  // Explicit choices (including starting a layout or pending placement)
  // should always bring the destination back into view.
  if (g) bodyHidden.delete(g.gid);
  state.settings.activeGid = g ? g.gid : null;
  if (tallyPlacing && tallyPlacing !== state.settings.activeGid) {
    tallyPlacing = null;
    cancelMove(false);
  }
  save();
  renderGroupBar(); renderStage(); renderLadder(); renderGroups(); window.requestWidgetSnapshot?.();
}

function setActiveSet(gid) {
  state.settings.activeSetGid = gid || null;
  save();
  renderGroupBar(); renderStage(); renderGroups();
}

function renderGroupBar() {
  ensureAnyGroup();
  ensureStyles();
  if (!groupById(state.settings.activeGid)) state.settings.activeGid = homeGroup().gid;
  for (const gid of bodyHidden) if (!groupById(gid)) bodyHidden.delete(gid);
  renderGroupRow($('gb-row'));
  if (!$('filter-panel').hidden) renderGroupRow($('fp-groups'));
}

function groupControl(label, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

function showGroupDetails(gid) {
  if (appLocked || !groupById(gid)) return;
  window.visitReminderSource({gid});
  $('grp-back').focus({preventScroll:true});
}

function renderGroupRow(host) {
  if (!host) return;
  const g = groupById(state.settings.activeGid) || homeGroup();
  const isBody = host.id === 'gb-row';
  let trigger = host.querySelector('.group-trigger');
  if (!trigger) {
    trigger = groupControl('', 'group-trigger');
    trigger.id = isBody ? 'body-group' : 'filter-group';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-expanded','false');
    if (isBody) wireGroupLongPress(trigger);
    trigger.addEventListener('click', () => openBodyGroupPicker(trigger));
    host.replaceChildren(trigger);
  }
  if (!isBody) {
    trigger.className = 'btn group-trigger';
    trigger.textContent = 'Visible medications · ' + shownGids().length + ' of ' + state.groups.length + ' on';
    return;
  }
  const visible = groupShown(g.gid);
  const tint = groupTint(g);
  trigger.dataset.gid = g.gid;
  trigger.className = 'group-trigger gb-btn active-g ' + (visible ? 'shown' : 'hidden-g');
  trigger.title = g.name + ' · Tap to choose medications. Hold for details.';
  trigger.setAttribute('aria-label', 'Active medication · ' + g.name + (visible ? '' : ' · Hidden') + '. Choose medications');
  trigger.style.setProperty('--gcol', tint || 'var(--accent)');
  trigger.style.color = visible && tint ? textOn(tint) : '';
  const name = document.createElement('span');
  name.textContent = g.name;
  trigger.replaceChildren(name);
}

// The existing chooser slot handles Android Back and document Escape.
// Opening this picker never finishes a circuit or switches a group.
window.bodyGroupPickerOpen = () => chooserEl?.id === 'body-groups';
window.addEventListener('jabbity:view', () => {
  if (window.bodyGroupPickerOpen()) closeChooser();
});
window.addEventListener('jabbity:cleared', () => {
  bodyHidden.clear();
  if (window.bodyGroupPickerOpen()) closeChooser();
});

function openBodyGroupPicker(anchor = $('body-group')) {
  if (appLocked || chooserEl || !$('confirm-overlay').hidden) return;
  closeInfo();
  closeMenu();
  const node = (tag, cls, label) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (label) e.textContent = label;
    return e;
  };
  const overlay = node('div', 'overlay');
  chooserEl = overlay;
  overlay.id = 'body-groups';
  const dialog = node('div', 'card');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'body-groups-title');
  dialog.setAttribute('aria-describedby', 'body-groups-status');
  const header = node('div', 'bg-head');
  const title = node('h2', '', 'Medications');
  title.id = 'body-groups-title';
  const done = groupControl('Done', 'btn primary bg-done', closeChooser);
  header.append(title, infoBtn('groups','medications'), done);
  const status = node('p', 'hint');
  status.id = 'body-groups-status';
  status.setAttribute('role','status');
  const bulk = node('div','bg-bulk');
  const all = groupControl('All on','btn',()=>setShown(()=>true));
  const none = groupControl('All off','btn',()=>setShown(()=>false));
  const solo = groupControl('Active only','btn',()=>setShown(gid=>gid === state.settings.activeGid));
  const add = groupControl('+ Medication','btn bg-add',()=>{
    closeChooser();
    addGroupFromBar();
  });
  bulk.append(all, none, solo, add);
  const list = node('div', 'bg-list');
  const rows = [];
  const names = node('div','bg-cols');
  names.setAttribute('aria-hidden','true');
  for (const label of ['Medication','Show','Info']) names.append(node('span','',label));
  let current;
  for (const g of state.groups) {
    const active = g.gid === state.settings.activeGid;
    const row = node('div', 'bg-choice' + (active ? ' is-active' : ''));
    row.dataset.gid = g.gid;
    const details = groupControl('', 'bg-details', () => {
      closeChooser();
      showGroupDetails(g.gid);
    });
    details.setAttribute('aria-label', g.name + ' · Medication details');
    details.title='Medication details';
    details.append(node('span','bg-info','i'));

    const dot = node('span', 'bg-dot');
    dot.style.backgroundColor = groupTint(g);
    const label = node('span','bg-name',g.name);
    const kind = g.type[0].toUpperCase() + g.type.slice(1);
    label.append(node('span','bg-kind',kind + (g.trackSite===false?' · Sites off':'') + (g.defaultActive ? ' · Startup' : '')));

    const show = statusButton('',groupShown(g.gid),{
      ariaLabel:'Show ' + g.name + ' on the map and Ladder', className:'bg-show', compact:true
    });
    show.addEventListener('change',()=>{
      setShown(gid => gid === g.gid ? show.checked : groupShown(gid));
    });
    const use = groupControl('','bg-use',()=>{
      if (appLocked || !groupById(g.gid)) return;
      closeChooser();
      const layout = placingActiveGroup();
      if (layout && layout.gid !== g.gid) closeCircuit(layout);
      if (movingId && byId(movingId)?.gid !== g.gid) cancelMove(false);
      setActiveGroup(g.gid);
    });
    use.append(dot,label);
    use.setAttribute('aria-pressed', String(active));
    use.setAttribute('aria-label', 'Use ' + g.name + ' as the active medication');
    if (active) current = row;
    row.append(use, show, details);
    rows.push({gid:g.gid, show});
    list.append(row);
  }
  function refresh() {
    for (const {gid,show} of rows) show.checked = groupShown(gid);
    const shown = shownGids();
    const visible = groupShown(state.settings.activeGid);
    status.textContent = shown.length + ' of ' + rows.length + ' shown on Body and Ladder. ' +
      (visible ? 'Tap a name to select it.' : 'The active medication is off. Show it or choose another to add markers.');
    all.disabled = shown.length === rows.length;
    none.disabled = !shown.length;
    solo.disabled = shown.length === 1 && visible;
  }
  function setShown(keep) {
    bodyHidden = new Set(state.groups.map(g => g.gid).filter(gid => !keep(gid)));
    if (hotId && !groupShown(byId(hotId)?.gid)) hotId = null;
    hoverMarkerId = null;
    const focused = document.activeElement;
    refresh();
    if (focused?.disabled) done.focus({preventScroll:true});
    renderGroupBar(); renderStage(); renderLadder(); renderGroups(); window.requestWidgetSnapshot?.();
  }
  refresh();
  const controls = node('div','bg-controls');
  controls.append(header, bulk);
  dialog.append(controls, status, names, list);
  overlay.append(dialog);
  anchor?.setAttribute('aria-expanded','true');
  overlay.addEventListener('chooser-close',()=>{
    closeInfo();
    anchor?.setAttribute('aria-expanded','false');
    if (!appLocked && anchor?.isConnected && !anchor.closest('[hidden]')) anchor.focus({preventScroll:true});
    queueMicrotask(()=>window.dispatchEvent(new Event('jabbity:editor-closed')));
  });
  overlay.addEventListener('keydown', evt => {
    // Keep map shortcuts and arrow-key nudges out of the open dialog.
    if (evt.key === 'Escape') return;
    evt.stopPropagation();
    if (evt.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll('button:enabled')];
    const to = (controls.indexOf(document.activeElement) + (evt.shiftKey ? -1 : 1) + controls.length) % controls.length;
    evt.preventDefault();
    controls[to].focus();
  });
  // A blank-map tap can itself open the picker on pointerup. Ignore its
  // trailing click even if it lands on one of these newly opened buttons.
  let down = null;
  const target = evt => evt.target.closest('button') || evt.target;
  overlay.addEventListener('pointerdown', evt => { down = target(evt); }, true);
  overlay.addEventListener('pointercancel', () => { down = null; }, true);
  overlay.addEventListener('click', evt => {
    const hit = down === target(evt);
    down = null;
    if (appLocked || (evt.detail && !hit)) {
      evt.preventDefault();
      evt.stopImmediatePropagation();
    } else if (evt.target === overlay) closeChooser();
  }, true);
  document.body.append(overlay);
  done.focus({preventScroll:true});
  current?.scrollIntoView({block:'nearest'});
}

// A held tap opens details directly. Pointer capture prevents release over
// an unrelated button on the newly opened group page.
function wireGroupLongPress(btn) {
  let timer = null, press = null, spent = false;
  function stop() {
    clearTimeout(timer);
    press = null;
  }
  function open() {
    if (spent || !btn.isConnected || btn.closest('[hidden]')) return;
    spent = true;
    stop();
    showGroupDetails(btn.dataset.gid);
  }
  btn.addEventListener('contextmenu', evt => {
    evt.preventDefault();
    if (evt.pointerType === 'mouse' || !evt.pointerType) spent = false;
    open();
  });
  btn.addEventListener('pointerdown', evt => {
    stop();
    spent = false;
    if (evt.button !== 0) return;
    press = {x:evt.clientX, y:evt.clientY, gid:btn.dataset.gid};
    try { btn.setPointerCapture(evt.pointerId); } catch (_) {}
    timer = setTimeout(() => {
      if (press && press.gid === btn.dataset.gid) open();
    }, LONG_PRESS_MS);
  });
  btn.addEventListener('pointermove', evt => {
    if (press && Math.hypot(evt.clientX - press.x,evt.clientY - press.y) > DRIFT_PX) {
      spent = true;
      stop();
    }
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) btn.addEventListener(type,stop);
  btn.addEventListener('click', evt => {
    if (evt.detail && (spent || btn.closest('[hidden]'))) {
      evt.preventDefault();
      evt.stopImmediatePropagation();
    }
    spent = false;
  },true);
}

/* Deleting a group has to behave identically wherever it is offered. It used to live only
   inside the card's own button, which is why the long-press menu's red "Delete..." shipped with
   the byte-identical handler to "Edit..." and quietly navigated to Settings instead. */
/* CAN THIS GROUP GO? The one rule left, and it is about the SET rather than the record: no
   group is privileged any more, so the only refusal is the last one. */
const canDeleteGroup = gid => !!groupById(gid) && state.groups.length > 1;

/* WHAT A DELETE WOULD DESTROY, counted before it is offered. The confirm names these, so the
   user is told the size of the thing rather than asked to guess it. */
function deleteGroupCounts(gid) {
  const markers = state.entries.filter(e => e.gid === gid);
  const ids = new Set(markers.map(e => e.id));
  const events = state.events.filter(v => v.gid === gid || ids.has(v.mid)).length;
  return { markers: markers.length, events: events };
}

/* the destroy itself, with no question asked - the question is deleteOrResetGroup's job, and
   splitting them is what lets a check read the outcome without answering a dialog */
function deleteGroupNow(gid) {
  const g = groupById(gid);
  if (!g || !canDeleteGroup(gid)) return false;
  const ids = new Set(state.entries.filter(e => e.gid === gid).map(e => e.id));
  state.groups = state.groups.filter(x => x.gid !== gid);
  state.entries = state.entries.filter(e => e.gid !== gid);
  removeEvents(v => v.gid === gid || ids.has(v.mid));
  state.occurrences = state.occurrences.filter(o => o.gid !== gid);
  state.responses = state.responses.filter(r => r.gid !== gid);
  if (ids.has(movingId)) cancelMove(false);
  if (ids.has(placePopId)) closePlacePop();
  if (ids.has(activeId)) setActive(null);
  /* a ring in another group cannot go on naming markers that no longer exist */
  for (const og of state.groups) {
    if (!og.rotation) continue;
    og.rotation.order = og.rotation.order.filter(id => !ids.has(id));
    if (ids.has(og.rotation.lastId)) og.rotation.lastId = null;
    if (ids.has(og.rotation.skipId)) og.rotation.skipId = null;
  }
  if (state.settings.activeSetGid === gid) state.settings.activeSetGid = null;
  if (state.settings.activeGid === gid) state.settings.activeGid = null;
  /* NOTHING MAY GO ON POINTING AT WHAT THIS DESTROYED. A tally waiting to be placed, a replay
     still holding steps, a ticked selection, a hidden-groups entry: each would otherwise name
     a marker or a group that is gone, and each surfaces as its own small wrongness later. */
  if (tallyPlacing === gid) { tallyPlacing = null; cancelMove(true); }
  if (replay.on && Array.isArray(replay.steps)) {
    replay.steps = replay.steps.filter(st => !ids.has(st && st.id));
    if (replay.i > replay.steps.length) replay.i = replay.steps.length;
  }
  for (const id of ids) selection.delete(id);
  bodyHidden.delete(gid);
  invalidateSlots();
  return true;
}

function groupNotesReady(...groups) {
  groupDetailParts.flushNotes();
  if (!groups.some(g => groupDetailParts.hasDraft(g))) return true;
  toast('Save your medication notes before continuing.');
  return false;
}

async function deleteOrResetGroup(gid) {
  const g = groupById(gid);
  if (!g) return false;
  if (!canDeleteGroup(gid)) {
    /* this used to RESET the flagged group instead - a button labelled Delete that silently
       wiped a group's settings and kept it. One rule, one outcome: the last group stays. */
    toast('Keep at least one medication');
    return false;
  }
  /* THE CONFIRM NAMES THE SIZE OF IT. Moving the markers into another group was the only
     answer available while every marker had to have a home; it gave one group records it never
     made, and - once groups had types - could turn a series marker's placement into a dose.
     They go with their group now, and undo brings the whole thing back. */
  if (!groupNotesReady(g)) return false;
  const c = deleteGroupCounts(gid);
  const before = histSnap;
  const bits = [];
  if (g.notes) bits.push('medication notes');
  if (c.markers) bits.push(c.markers + (c.markers === 1 ? ' marker' : ' markers'));
  /* the records are named even when there are NO markers: a group can hold the kept records
     of markers deleted out of it, and calling that group empty while destroying them was the
     one thing this confirm exists to prevent */
  if (c.events) bits.push(c.events + (c.events === 1 ? ' record' : ' records'));
  const count = g.followUps?.length || 0;
  if (g.schedule) bits.push('main schedule');
  if (count) bits.push(count + (count === 1 ? ' follow-up reminder' : ' follow-up reminders'));
  const responses = state.responses.filter(r => r.gid === gid).length;
  if (responses) bits.push(responses + (responses === 1 ? ' response' : ' responses'));
  const what = bits.join(', ');
  if (!await confirmBox('Delete the medication \u201c' + g.name + '\u201d? '
      + (what ? 'This also removes its ' + what + '. ' : 'It holds nothing. ')
      + 'Its style and rules are not touched.', g.schedule || count || responses || g.notes ? 'Continue' : 'Delete'))
    return false;
  if ((g.schedule || count || responses || g.notes) && await confirmBox('Delete “' + g.name + '” and cancel all its reminders? '
      + 'This removes its ' + what + '.', 'Delete medication') !== 'yes') return false;
  if (histSnap !== before || g !== groupById(gid) || !deleteGroupNow(gid)) return false;
  /* deleting from inside the "+ group" popup used to leave that popup open, editing a group
     that no longer existed */
  groupsChanged();             // D1: one contract - reconcile, save, repaint everything
  toastU('Medication deleted' + (what ? ' \u2014 ' + what + ' with it' : ''));
  return true;
}

/* THE GROUP SHEET IS GONE. Its BODY was never at risk - that was the same groupCard object the
   Settings page shows, one builder in two hosts, nothing origin-gated - and its three unique
   jobs all have homes: the start-up checkbox sits on the Settings card where every other group
   field's writer lives, the four flags are in the chip menu, and making a group goes through
   the one door that can make all four types.
   What it uniquely offered was editing a group WITHOUT leaving the body map: no backdrop, no
   outside-tap dismissal, so you could hold a chip, change a field and keep tapping the body.
   That is what this costs, and it is the honest price of the removal. */
function comeToBody() {
  if (!$('filter-panel').hidden) closeFilterPanel();
  if ($('view-body').hidden) showView('body');
}

/* Merge moves the contents and then removes the source. Both confirmations
   precede any changes, and the whole move is one undo step. */
async function mergeGroupInto(srcGid, dstGid) {
  const src = groupById(srcGid), dst = groupById(dstGid);
  if (!src || !dst || srcGid === dstGid || src.type !== dst.type) return false;
  if (src.type === 'tally' && tallyUnit(src) !== tallyUnit(dst)) {
    toast('Only tallies with the same unit can be merged.');
    return false;
  }
  /* merging a group away deletes it, so the same rule applies: the last one stays. This
     read src.site - a privileged group that no longer exists - so with Site gone the
     guard silently stopped guarding anything. */
  if (!canDeleteGroup(srcGid)) { toast('Keep at least one medication'); return false; }
  if (!groupNotesReady(src, dst)) return false;
  const movers = state.entries.filter(e => e.gid === srcGid);
  if (!checkGroupCapacity(dstGid, movers)) return false;
  const evN = eventsOfGroup(srcGid).length;
  /* the destination has a per-group record cap; refuse out loud (the import Merge precedent)
     rather than seat it past MAX_TALLY for the next load to trim silently */
  if (eventsOfGroup(dstGid).length + evN > MAX_TALLY) {
    toast('\u201c' + dst.name + '\u201d cannot take that many records \u2014 ' + MAX_TALLY + ' per medication is the most');
    return false;
  }
  const before = histSnap;
  const count = src.followUps?.length || 0;
  if (!hasReminderRoom(dst, count + (src.schedule ? 1 : 0))) return false;
  const converted = src.schedule ? scheduleAsFollowUp(src) : null;
  if (src.schedule && !converted) return false;
  // Group notes must survive even when there are no markers to move.
  const notes = src.notes && dst.notes && src.notes !== dst.notes
    ? dst.notes + '\n\n' + src.name + '\n' + src.notes : dst.notes || src.notes;
  const changes = [
    src.notes ? 'Medication notes will be kept in the destination.' : '',
    count ? count + (count === 1 ? ' follow-up moves.' : ' follow-ups move.') : '',
    converted ? 'Its main schedule becomes a separate review reminder. It will not log activities.' : '',
    dst.type === 'countdown' ? 'The destination course keeps its current count.' : '',
    converted?.schedule.pausedAt ? 'That follow-up stays paused.' : '',
    converted?.schedule.anchor === 'rolling' ? 'It will no longer follow medication records.' : '',
    dst.schedule?.anchor === 'rolling' ? 'The destination’s rolling schedule includes the moved records.' : ''
  ].filter(Boolean).join(' ');
  const msg = 'Merge \u201c' + src.name + '\u201d into \u201c' + dst.name + '\u201d? Its ' +
    movers.length + ' marker' + (movers.length === 1 ? '' : 's') + ' and ' +
    evN + ' record' + (evN === 1 ? '' : 's') + ' move there, and \u201c' + src.name + '\u201d is deleted.';
  if (await confirmBox(msg + ' ' + changes, 'Continue') !== 'yes') return false;
  if (await confirmBox('Move everything to “' + dst.name + '” and delete “' + src.name + '”? '
      + changes, 'Merge and delete') !== 'yes') return false;
  if (histSnap !== before || groupById(srcGid) !== src || groupById(dstGid) !== dst ||
      !checkGroupCapacity(dstGid, movers) || !hasReminderRoom(dst, count + (converted ? 1 : 0))) return false;
  if (notes) dst.notes = notes;
  mergeGroupReminders(src, dst, converted);
  state.groups = state.groups.filter(x => x.gid !== srcGid);   // the husk goes first
  for (const e of movers) assignGroup(e, dstGid);              // events, pins, rings - the one door
  for (const v of state.events) if (v.gid === srcGid) v.gid = dstGid;   // kept orphans follow
  if (state.settings.activeSetGid === srcGid) state.settings.activeSetGid = null;
  if (state.settings.activeGid === srcGid) state.settings.activeGid = dstGid;

  groupsChanged();                                             // ONE save - one undo step
  toastU(movers.length + ' marker' + (movers.length === 1 ? '' : 's') + ' now in ' + dst.name +
    ' \u2014 \u201c' + src.name + '\u201d deleted');
  return true;
}

/* FLIPPING THE ORDERING RENUMBERS EVERY MARKER IN THE GROUP (D-4). It touches no record and
   it is undoable, but it changes what every number on the body means, so it says so first and
   names one of them. */
async function changeOrdering(g, want, ctl) {
  if (!g || orderingOf(g) === want) return false;
  const mine = seriesActives().filter(e => e.gid === g.gid);
  if (mine.length) {
    const was = numberOf(mine[0]);
    const willBe = (() => {
      const before = g.ordering;
      g.ordering = want; invalidateSlots();
      const n = numberOf(mine[0]);
      g.ordering = before; invalidateSlots();
      return n;
    })();
    const ok = await confirmBox('Renumber every marker in \u201c' + g.name + '\u201d? '
      + was + ' becomes ' + willBe + '. No record changes.', 'Renumber');
    if (!ok) { if (ctl) ctl.value = orderingOf(g); return false; }
  }
  g.ordering = want;
  invalidateSlots();
  groupsChanged();
  return true;
}

function offerMergeGroup(gid) {
  const src = groupById(gid);
  /* this guarded on src.site - a privileged group that no longer exists - so with Site gone it
     stopped guarding, and a fresh install offered Merge on its only group and opened a chooser
     with nothing in it. Merging a group away deletes it, so it obeys the delete rule. */
  if (!src || !canDeleteGroup(gid)) return;
  /* MERGING ACROSS TYPES CHANGES WHAT THE MARKERS MEAN. A series marker landing in a tally
     has its placement records counted as amounts; a tally marker landing in a series wears a
     position it never had. The destination list says which are safe, and the chooser is built
     from it rather than from every group. */
  const same = state.groups.filter(g => g.gid !== gid && g.type === src.type);
  if (!same.length) {
    toast('There is no other ' + src.type + ' medication to merge “' + src.name + '” into');
    return;
  }
  const rows = same.map(g => ({ gid: g.gid, label: g.name + groupKindLabel(g) }));
  openChooser('Merge \u201c' + src.name + '\u201d into\u2026', rows, dstGid => mergeGroupInto(gid, dstGid));
}

/* FEAT-26: the '+ group' press opens the sheet's create form - name and kind together,
   because the field set a group has depends on its kind. The full editor is a long-press
   away once it exists. */
function addGroupFromBar() {
  /* Q3'S REVERSAL IS ITSELF REVERSED (Hu, 2026-08-26) - and the original objection is answered
     rather than overruled. Creation in place was rolled back because the old mini-form could
     only make a SERIES or a TALLY: half the model, permanently. This chooser offers all four,
     and carries the "with a schedule" choice IN the card - which also closes a latent fault:
     the bar door used to read Settings' own checkbox, a control the user pressing + group had
     never seen. Nothing is created until a type is picked; Cancel and the backdrop make
     nothing, so the group-is-real-from-this-moment rule starts at the pick, where it did. */
  const units=statusButton('With units (except Tally)',false,{id:'chooser-quantity'});
  openChooser('New medication…', [
    { gid: 'series', label: 'Series — spots that take rung order' },
    { gid: 'circuit', label: 'Circuit — a ring of sites with a next one due' },
    { gid: 'countdown', label: 'Countdown — counts a course down to done' },
    { gid: 'tally', label: 'Tally — one spot that counts amounts' }
  ], (type, sched) => { startGroupWithOptions(type,sched,units.checked); },
  { check: { label: 'With a schedule', checked: false } });
  const chooser=$('chooser-overlay');
  chooser.querySelector('.chooser-list').before(chooser.querySelector('button[data-status]'),units);
}

// Ask before creating the group so Cancel never leaves an empty group.
// A circuit can start laying out its sites as soon as this choice is made.
function startGroupWithOptions(type,schedule,withUnits) {
  if (withUnits && type!=='tally') {
    window.setupNewQuantity(type,q=>openNewGroup(type,schedule,q));
  } else openNewGroup(type,schedule);
}

/* The group is made NOW, so the whole field set exists and every control works on a real
   group - Hu: "as soon as + group is pressed the whole set of fields exists; they just aren't
   saved yet". Backing out KEEPS it - the group is real from this moment, and removing it is
   the explicit Delete, never a Cancel. */
async function openNewGroup(type, wantsSched, quantity) {
  // Use the initiating control. A group can also acquire a schedule later.
  const wants = wantsSched === undefined
    ? ($('grp-new-sched') && $('grp-new-sched').checked)   // a caller predating the argument
    : !!wantsSched;
  const g = newGroup(Jab.vocab.TYPES.includes(type) ? type : 'series', null,
    wants ? { sid: 'sch-' + mintId(), repeats: [{ every: 1, unit: 'days' }], anchor: 'grid', dayClock: 'local',
              startAt: new Date(Math.floor(Date.now() / 60000) * 60000 + 3600000).toISOString() } : null);
  if (!g) return;                        // BUG-49: at the cap, newGroup refuses and says so
  if (quantity && g.type!=='tally') g.quantity=quantity;
  setActiveGroup(g.gid);
  groupsChanged();
  /* A CIRCUIT IS BORN PLACING (Hu, 2026-08-26): it goes to the BODY, laying out, instead of to
     its card - the first thing a ring needs is sites, and "press Lay out the sites" was a trip
     through Settings to ask for what creating it already meant. startRotationLayout owns the
     whole move: state placing, activeSetGid, comeToBody, and the one-layout-at-a-time rule.
     Tapping an existing marker still closes the ring (closeCircuit), unchanged. On a fresh
     group its members are zero, so the placement-order confirm inside cannot fire. */
  if (g.type === 'circuit') {
    await startRotationLayout(g.gid);
    return;
  }
  /* straight into the one editor: the group's own page in Settings. It starts on the next
     preset's look and everything is changeable there; backing out keeps it, because the group
     is real from this moment - removing it is the explicit Delete, not a Cancel. */
  showView('settings');
  showSetPage('Groups');   /* S11: the page LABEL - lowercase landed right only via the unknown-label fallback (A10's fault, this call missed the sweep) */
  openGroupDetail(g.gid);
  toast(g.name + ' created \u2014 you are now adding to it');
}

/* ---------- AND THE BUTTONS THAT MAKE A NEW GROUP ----------
   One loop over the four kinds - series, tally, countdown, circuit - wiring each button to open a
   new group of that type.

   THE SWEEP CAUGHT IT MINUTES AFTER C32, exactly as it caught the gesture layer's stragglers
   minutes after C30. Seven modules have now been split from their own controls; the two most
   recent were both closed within the same pass, which is the difference between running the sweep
   after every batch and remembering to. */

/* D3: ONE creation path. The type is chosen here rather than by three buttons, and it
   defaults to series - BUG-03: "the standard group type is a series". */
/* FEAT-26: one create button per type, replacing the type dropdown - the choice and the act
   are the same press now. */
/* FOUR TYPES, FOUR DOORS. There were two, so a circuit and a countdown could only ever arrive
   through a migration - the types shipped without a way to make two of them. */
// The type buttons create immediately, so put their options first on phones.
$('grp-new-row').prepend($('grp-new-sched'),statusButton('With units (except Tally)',false,{id:'grp-new-quantity'}));
for (const [id, type] of [['grp-new-series', 'series'], ['grp-new-circuit', 'circuit'],
                          ['grp-new-countdown', 'countdown'], ['grp-new-tally', 'tally']]) {
  const b2 = $(id);
  /* the checkbox is read AT THE PRESS and handed over - openNewGroup no longer reaches for it,
     so the two doors state their schedule choice the same way */
  if (b2) b2.addEventListener('click', () =>
    startGroupWithOptions(type, $('grp-new-sched').checked, $('grp-new-quantity').checked));
}
