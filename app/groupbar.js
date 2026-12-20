/* ---------- THE ROW OF GROUPS UNDER THE MAP ----------
   Which group is taking taps, which groups are shown on the body, the long press that opens a
   group, adding one from the bar, merging two, changing the order, and the three ways a group can
   be taken away - reset, delete, or refuse because something still points at it.

   THE MEASUREMENT REFUSED THIS TWICE. In C25 and again in C27 it reached SIXTEEN names in the
   shell - LONG_PRESS_MS, DRIFT_PX, groupLpUntil, circuitPlacing, tallyPlacing, openGroupMenu and
   the rest - and both times the honest answer was that it waits for the stage's gestures. The
   gestures left in C30. It reaches FIVE.

   THE TWO LONG-PRESS BINDINGS CAME WITH IT, and adding them is what took seven to five:
   groupLpUntil and groupLpJust are this bar's own press state, filed under the REPLAY banner
   because that is where they were typed. groupsChanged was tried too and made it worse - it drags
   in reconcileGroupRefs and renderReplayGroups, so seven stayed seven. Adding code only helps when
   it removes crossings, and the test is worth running rather than assuming.

   THE FIVE THAT REMAIN: groupsChanged, renderStage and showView are the shell's repainting and
   navigating; `selection` is shared with History and the ladder; `replay` is a module that has not
   moved. None of them is the group bar's to take.

   IT BUILDS ITS OWN CONTROLS INSIDE renderGroupBar, which is why this module has no listener
   block: the chips are made and wired each time the bar is drawn, not registered once at load. */
'use strict';

/* FEAT-26: WHICH GROUPS ARE ON THE BODY PAGE.
   Session-only on purpose, so every group is shown when you open the app - "they're all on by
   default" - and, per Hu's A2 ruling, HIDING IS BODY-PAGE ONLY: this never reaches History,
   Reports or an export. Those share only the active-and-archived choice with this page. */
let bodyHidden = new Set();

const groupShown = gid => !bodyHidden.has(gid || '');

const shownGids = () => state.groups.map(g => g.gid).filter(groupShown);

/* only one group may be the start-up default; the newest claim wins */
function setDefaultGroup(gid) {
  for (const g of state.groups) g.defaultActive = g.gid === gid;
  save();
}

/* THE PRESS RULE, stated by the button's state so it holds from any starting point.
   Hu's spec, and his own worked example of five groups is the test. */
function pressGroup(gid) {
  if (groupLpJust()) return;           // that press opened the menu, it was not a tap
  if (!groupById(gid)) return;
  /* Hu: "i think we can make it that clicking any group ends the cycle". Any group, including
     the one laying out - leaving the group row is leaving the layout. */
  const layingOut = state.groups.find(g => circuitPlacing(g));
  if (layingOut) closeCircuit(layingOut);
  const hidden = bodyHidden.has(gid);
  const active = state.settings.activeGid === gid;

  if (hidden) {                          // hidden -> shown again, and it becomes active
    bodyHidden.delete(gid);
    state.settings.activeGid = gid;
  } else if (!active) {                  // shown, not active -> it becomes active
    state.settings.activeGid = gid;
  } else {                               // shown AND active -> hide it, active passes on
    const shown = shownGids();
    if (shown.length <= 1) return;       // the last one displayed cannot be hidden
    const i = shown.indexOf(gid);
    // to the next group along, wrapping - which is how it carries back up the list once you
    // are at the right-hand end
    state.settings.activeGid = shown[(i + 1) % shown.length];
    bodyHidden.add(gid);
  }
  // A30: the badge saying which group is taking taps lives on the Groups page, and this is the
  // path that moves the taps. setActiveGroup repaints it; the chip press never went through it.
  save(); renderGroupBar(); renderStage(); renderLadder(); renderGroups();
}

function showAllGroups() {               // "all" - and it does NOT change the active group
  bodyHidden.clear();
  renderGroupBar(); renderStage(); renderLadder();
}

function showActiveOnly() {              // "active" - hides all but the active group
  bodyHidden = new Set(state.groups.map(g => g.gid).filter(x => x !== state.settings.activeGid));
  renderGroupBar(); renderStage(); renderLadder();
}

/* a group long-press must not also fire the button's click */
let groupLpUntil = 0;

const groupLpJust = () => Date.now() < groupLpUntil;

/* ---------- FEAT-26: the ladder, the map and groups ----------
   Two controls, exactly as specified. "Adding to" is a SINGLE choice - only one group can
   be active while setting markers, so it is a select, not a set of ticks - and every new
   marker joins it. The shown-groups switches drive the one filter that already governs the
   map and the ladder, so choosing here narrows both at once. It does NOT reach History.
   A rotation set that is made the active group also becomes the set being guided: one
   active group means one, not one per feature. */
/* Two separate choices, deliberately: activeGid is the ONE group new markers join
   (FEAT-26), activeSetGid is the set whose rotation is being followed (IDEA-20). Merging
   them made "use this set" silently swallow every new marker into the rotation order, and
   made picking a different add-to group switch the rotation off. */
function setActiveGroup(gid) {
  const g = gid ? groupById(gid) : null;
  state.settings.activeGid = g ? g.gid : null;
  save();
  renderGroupBar(); renderStage(); renderGroups();
}

function setActiveSet(gid) {
  state.settings.activeSetGid = gid || null;
  save();
  renderGroupBar(); renderStage(); renderGroups();
}

function renderGroupBar() {
  ensureAnyGroup();                   // there is always a group, before anything is drawn
  ensureStyles();                     // and always a style, before anything resolves
  if (!state.groups.some(g => g.gid === state.settings.activeGid)) {
    state.settings.activeGid = homeGroup().gid;
  }
  for (const gid of [...bodyHidden]) if (!groupById(gid)) bodyHidden.delete(gid);
  renderGroupRow($('gb-row'));
  if (!$('filter-panel').hidden) renderGroupRow($('fp-groups'));   // A3: the same row, in the panel
}

/* one row, drawn wherever it is asked for - the body page and the filter panel show the SAME
   control rather than two views of it, which is Hu's A3 ruling: you should not have to close
   the filter to change which groups you are looking at. */
function renderGroupRow(host) {
  if (!host) return;
  host.textContent = '';
  const groups = state.groups;
  // with only one group there is nothing to choose between: just the way to add another
  const solo = groups.length < 2;
  $('group-bar').hidden = false;

  /* the row explains itself, once, at the end - see INFO.groups */
  const rowInfo = () => {
    // A44: a 'gb-info' class was added here that no stylesheet has ever defined.
    host.appendChild(infoBtn('groups', 'groups'));
  };
  const mk = (label, cls, fn, gid) => {
    const b2 = document.createElement('button');
    b2.type = 'button';
    b2.className = 'gb-btn ' + cls;
    b2.textContent = label;
    if (gid) {
      const g = groupById(gid);
      /* once, not twice - the same test-then-use idiom, and the same fix. Per group here, so it
         needs no index of its own. */
      const gt = groupTint(g);
      if (gt) {
        b2.style.setProperty('--gcol', gt);
        if (groupShown(gid)) b2.style.color = textOn(gt);
      }
      b2.setAttribute('aria-pressed', String(groupShown(gid)));
      if (state.settings.activeGid === gid) b2.setAttribute('aria-current', 'true');
      wireGroupLongPress(b2, gid);
    }
    b2.addEventListener('click', fn);
    host.appendChild(b2);
    return b2;
  };

  /* SOLO HIDES THE CHOOSING, NOT THE GROUP (Hu, 2026-08-26). `all` and `active` pick between
     shown-sets, so with one group they choose between nothing and go. The group's own chip
     STAYS: on a fresh store the bar showed only "+ group" while Site sat active and working
     invisibly, and the row's spacing promised a chip that never came. A control that is the
     current target of every tap has to be on screen. */
  if (!solo) {
    mk('all', 'util', showAllGroups);
    mk('active', 'util', showActiveOnly);
  }
  for (const g of groups) {
    const cls = (groupShown(g.gid) ? 'shown' : 'hidden-g') +
                (state.settings.activeGid === g.gid ? ' active-g' : '');
    mk(g.name + groupKindLabel(g), cls, () => pressGroup(g.gid), g.gid);
  }
  /* no argument: addGroupFromBar takes none and has taken none since it stopped anchoring a menu
     to the press. The event was still being handed over, which reads as a dependency it does not
     have and would have hidden a real one if it ever grew a parameter. */
  mk('+ group', 'util add', () => addGroupFromBar());
  rowInfo();
  // Keep the active target in sight without jumping back on every edit.
  if (host.id === 'gb-row' && host.dataset.focusGroup !== state.settings.activeGid) {
    host.dataset.focusGroup = state.settings.activeGid;
    host.dispatchEvent(new Event('groupchange'));
  }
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

async function deleteOrResetGroup(gid) {
  const g = groupById(gid);
  if (!g) return false;
  if (!canDeleteGroup(gid)) {
    /* this used to RESET the flagged group instead - a button labelled Delete that silently
       wiped a group's settings and kept it. One rule, one outcome: the last group stays. */
    toast('Keep at least one group');
    return false;
  }
  /* THE CONFIRM NAMES THE SIZE OF IT. Moving the markers into another group was the only
     answer available while every marker had to have a home; it gave one group records it never
     made, and - once groups had types - could turn a series marker's placement into a dose.
     They go with their group now, and undo brings the whole thing back. */
  const c = deleteGroupCounts(gid);
  const before = histSnap;
  const bits = [];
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
  if (!await confirmBox('Delete the group \u201c' + g.name + '\u201d? '
      + (what ? 'This also removes its ' + what + '. ' : 'It holds nothing. ')
      + 'Its style and rules are not touched.', g.schedule || count || responses ? 'Continue' : 'Delete'))
    return false;
  if ((g.schedule || count || responses) && await confirmBox('Delete “' + g.name + '” and cancel all its reminders? '
      + 'This removes its ' + what + '.', 'Delete group') !== 'yes') return false;
  if (histSnap !== before || g !== groupById(gid) || !deleteGroupNow(gid)) return false;
  /* deleting from inside the "+ group" popup used to leave that popup open, editing a group
     that no longer existed */
  groupsChanged();             // D1: one contract - reconcile, save, repaint everything
  toastU('Group deleted' + (what ? ' \u2014 ' + what + ' with it' : ''));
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
  if (!canDeleteGroup(srcGid)) { toast('Keep at least one group'); return false; }
  const movers = state.entries.filter(e => e.gid === srcGid);
  if (!checkGroupCapacity(dstGid, movers)) return false;
  const evN = eventsOfGroup(srcGid).length;
  /* the destination has a per-group record cap; refuse out loud (the import Merge precedent)
     rather than seat it past MAX_TALLY for the next load to trim silently */
  if (eventsOfGroup(dstGid).length + evN > MAX_TALLY) {
    toast('\u201c' + dst.name + '\u201d cannot take that many records \u2014 ' + MAX_TALLY + ' per group is the most');
    return false;
  }
  const before = histSnap;
  const count = src.followUps?.length || 0;
  if (!hasReminderRoom(dst, count + (src.schedule ? 1 : 0))) return false;
  const converted = src.schedule ? scheduleAsFollowUp(src) : null;
  if (src.schedule && !converted) return false;
  const changes = [
    count ? count + (count === 1 ? ' follow-up moves.' : ' follow-ups move.') : '',
    converted ? 'Its main schedule becomes a separate review reminder. It will not log activities.' : '',
    dst.type === 'countdown' ? 'The destination course keeps its current count.' : '',
    converted?.schedule.pausedAt ? 'That follow-up stays paused.' : '',
    converted?.schedule.anchor === 'rolling' ? 'It will no longer follow group records.' : '',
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
    toast('There is no other ' + src.type + ' group to merge “' + src.name + '” into');
    return;
  }
  const rows = same.map(g => ({ gid: g.gid, label: g.name + groupKindLabel(g) }));
  openChooser('Merge \u201c' + src.name + '\u201d into\u2026', rows, dstGid => mergeGroupInto(gid, dstGid));
}

/* long press or right-click a group chip opens its sheet - the old menu's three items live
   in the sheet now (Edit IS the sheet; start-up is a sheet control; Delete is on the card) */
function wireGroupLongPress(btn, gid) {
  let t = null, at = null;
  /* ONE DESTINATION FOR BOTH GESTURES, and that is a safety rule rather than a taste. A touch
     engine fires contextmenu for a very long press - app.js records that as a third route to
     the marker menu - so a single held finger can produce the 500ms timer AND a contextmenu.
     Harmless only while both point at the same place. */
  const open = () => openGroupMenu(gid, btn);
  btn.addEventListener('contextmenu', evt => { evt.preventDefault(); open(); });
  btn.addEventListener('pointerdown', evt => {
    if (evt.pointerType === 'mouse') return;
    at = { x: evt.clientX, y: evt.clientY };
    t = setTimeout(() => { t = null; groupLpUntil = Date.now() + 400; open(); }, LONG_PRESS_MS);
  });
  const kill = evt => {
    if (t && at && evt && evt.clientX !== undefined &&
        (Math.abs(evt.clientX - at.x) > DRIFT_PX || Math.abs(evt.clientY - at.y) > DRIFT_PX)) { clearTimeout(t); t = null; }
    else if (t && (!evt || evt.type !== 'pointermove')) { clearTimeout(t); t = null; }
  };
  btn.addEventListener('pointermove', kill);
  btn.addEventListener('pointerup', kill);
  btn.addEventListener('pointercancel', kill);
}

/* FEAT-26: the '+ group' press opens the sheet's create form - name and kind together,
   because the field set a group has depends on its kind. The full editor is a long-press
   away once it exists. */
function addGroupFromBar() {
  if (groupLpJust()) return;
  /* Q3'S REVERSAL IS ITSELF REVERSED (Hu, 2026-08-26) - and the original objection is answered
     rather than overruled. Creation in place was rolled back because the old mini-form could
     only make a SERIES or a TALLY: half the model, permanently. This chooser offers all four,
     and carries the "with a schedule" choice IN the card - which also closes a latent fault:
     the bar door used to read Settings' own checkbox, a control the user pressing + group had
     never seen. Nothing is created until a type is picked; Cancel and the backdrop make
     nothing, so the group-is-real-from-this-moment rule starts at the pick, where it did. */
  const units=statusButton('With units (except Tally)',false,{id:'chooser-quantity'});
  openChooser('New group…', [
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
