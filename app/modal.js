/* ---------- THE MARKER'S OWN CARD ----------
   The card that opens on a marker: its label and note, its date and time, its rung, its group and
   style, its own size, the records against it, and the six ways it can be closed - saved,
   cancelled, duplicated, deleted, dismissed by the backdrop, or sent to a Settings page.

   THE BIGGEST SURFACE LEFT, and by far the cheapest it has ever been. It reached out to
   THIRTY-TWO names when this restructure began and reaches SIX: renderAll and renderStage, which
   are the shell's, and closeMenu, crossesType, miniMarkerCell and numberControl, which are shared
   UI still waiting on the surfaces that own them. Everything else it needs is now a module -
   thirteen names from the marker model alone, six from the look, two from the placement popup.

   markerNear DID NOT COME, though app.js files it under this banner. It is the stage's hit test -
   which marker is under this pointer - and its three callers are all gesture code. It goes with
   the body map. Sixth banner in this restructure to name something other than what sits under it.

   IT CARRIES ALL TWELVE OF ITS LISTENERS, including the two that leave the card entirely:
   f-group-page and f-style-page close it and open the matching page in Settings, which is a thing
   the card does rather than a thing done to it.

   LEAVING THE CARD KEEPS THE WORK, AND CANCEL IS THE ONLY WAY TO THROW IT AWAY. That is IDEA-61,
   and paintStyleBlock below leans on it: dismissModal calls commitModal, which applies whatever is
   in the fields and then closes. The backdrop, the group-page button and the style-page button all
   go through it, so wandering off a half-edited card does not lose the edit.

   I WROTE THE OPPOSITE HERE FIRST - that a card dismissed by the backdrop must not write what a
   saved card writes - and the browser said otherwise: typing a label and tapping the backdrop
   stored it. The code was right and the header was invented. Recorded rather than quietly
   corrected, because a file header that lies about the file is worse than no header. */
'use strict';

/* ---------- details modal ---------- */
let modalId = null;

let modalSizeCtl = null;
let modalAllRecords = false;
let modalAllSkips = false;
const RECENT_MARKER_RECORDS = 3;

function revealModalRecord(eid) {
  if (!modalId || modalAllRecords || [...$('f-events').children].some(li => li.dataset.eid === eid)) return;
  modalAllRecords = true;
  renderModalEvents(modalId);
}

$('f-all-records').addEventListener('click', () => {
  if (!modalId) return;
  modalAllRecords = !modalAllRecords;
  renderModalEvents(modalId);
  const target = modalAllRecords ? $('f-events').children[RECENT_MARKER_RECORDS]?.querySelector('.ev-when') : $('f-all-records');
  target?.focus({ preventScroll:true });
  target?.scrollIntoView({ block:'nearest' });
});

function renderMarkerSkips(mid) {
  const host = $('f-skip-history');
  const skips = (state.responses || []).filter(r => r.mid === mid && r.kind === 'ignored')
    .sort((a,b) => Date.parse(b.changedAt)-Date.parse(a.changedAt));
  host.replaceChildren();
  host.hidden = !skips.length;
  if (!skips.length) return;
  const label = document.createElement('strong');
  label.textContent = 'Skipped · ' + skips.length;
  host.appendChild(label);
  for (const skip of (modalAllSkips ? skips : skips.slice(0,RECENT_MARKER_RECORDS))) {
    const row = document.createElement('div');
    row.className = 'marker-skip';
    row.dataset.skipId = skip.id;
    const text = document.createElement('span');
    text.textContent = [skip.lap ? 'Lap '+skip.lap : '', skip.pos ? 'Site '+skip.pos : '',
      'Due '+fmtShort(skip.at), 'Skipped '+fmtShort(skip.changedAt)].filter(Boolean).join(' · ');
    const visit = document.createElement('button');
    visit.className = 'btn small';
    visit.type = 'button';
    visit.textContent = skip.review ? 'Review skip' : 'View history';
    visit.addEventListener('click', () => {
      if (!dismissModal()) return;
      window.openReminders({gid:skip.gid, responseId:skip.id, mode:skip.review ? 'review' : 'history'});
    });
    row.append(text,visit);
    host.appendChild(row);
  }
  if (skips.length > RECENT_MARKER_RECORDS) {
    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'btn small';
    all.setAttribute('aria-expanded',String(modalAllSkips));
    all.textContent = modalAllSkips ? 'Show recent skips' : 'View all skips';
    all.addEventListener('click', () => {
      modalAllSkips = !modalAllSkips;
      renderMarkerSkips(mid);
      host.scrollIntoView({block:'start'});
    });
    host.appendChild(all);
  }
}

function revealModalSkip(id) {
  if (!modalId) return false;
  modalAllSkips = true;
  renderMarkerSkips(modalId);
  const row = [...$('f-skip-history').children].find(el => el.dataset.skipId === id);
  if (!row) return false;
  row.classList.add('reminder-source');
  row.querySelector('button')?.focus({preventScroll:true});
  row.scrollIntoView({block:'center'});
  return true;
}

/* The size control stays usable while dimmed — touching it is how you claim an own size. */
function syncSizeCtl() {
  $('f-size').classList.toggle('dimmed', !$('f-size-own').checked);
}

/* THE MARKER'S RECORDS, drawn at the end of its edit page. Hu: since a marker's own date became
   an immutable create stamp this is the only place an event's date can be corrected, and for an
   orphan it is the only place it can be given a marker at all.

   A date here opens the SAME quick popup the map uses, with its details button suppressed - that
   button is what opened this page, and offering it again would go in circles. */
function renderModalEvents(id) {
  const host = $('f-events');
  if (!host) return;
  host.textContent = '';
  const m = byId(id);
  renderMarkerTiming(id);
  $('record-reminder-actions')?.remove();
  $('marker-quantity')?.remove();
  const member=m && groupOf(m);
  if (member && member.type!=='tally') {
    host.parentElement.before(window.markerQuantityControls(m,member));
  }
  if (m?.gid) {
    const actions = document.createElement('div');
    actions.id = 'record-reminder-actions';
    actions.append(recordReminderButton({ gid: m.gid, mid: m.id }),
      recordReminderButton({ gid: m.gid }));
    host.parentElement.before(actions);
  }
  const evs = eventsOfMarker(id).slice().sort((a, b) => new Date(b.at) - new Date(a.at));
  const head = $('f-events-head');
  renderMarkerSkips(id);
  const expand = $('f-all-records');
  const many = evs.length > RECENT_MARKER_RECORDS;
  expand.hidden = !many;
  expand.textContent = modalAllRecords ? 'Show recent records' : 'View all records (' + evs.length + ')';
  expand.setAttribute('aria-expanded', String(modalAllRecords));
  if (head) head.textContent = many && !modalAllRecords ? 'Latest ' + RECENT_MARKER_RECORDS + ' of ' + evs.length + ' records'
    : evs.length === 1 ? '1 record' : evs.length + ' records';
  if (!evs.length) {
    const none = document.createElement('li');
    none.className = 'ev-none';
    none.textContent = 'No records yet — pressing this marker on the map makes one.';
    host.appendChild(none);
    return;
  }
  const g = m ? groupOf(m) : null;
  for (const v of (modalAllRecords ? evs : evs.slice(0,RECENT_MARKER_RECORDS))) {
    const li = document.createElement('li');
    li.className = 'ev-row';
    li.dataset.eid = v.eid;
    const when = document.createElement('button');
    when.type = 'button'; when.className = 'ev-when';
    when.textContent = fmtDay(v.at) + ' · ' + fmtClock(v.at);
    when.title = 'Change when this happened';
    when.addEventListener('click', () => openQuickWhen(v, when, { details: false }));
    const recorded=recordedQuantity(v,g);
    const amt = document.createElement(g ? 'button' : 'span');
    if (g?.type === 'tally') {
      amt.type = 'button';
      amt.title = 'Edit this record’s amount';
      amt.className = 'btn small';
      amt.addEventListener('click', () => openEventEditor(ladderRun([v], 'run'), g, m));
    } else if (g) {
      amt.type='button';
      amt.className='btn small';
      amt.title=recorded?'Edit record amount':'Add record amount';
      amt.setAttribute('aria-label',amt.title+' · '+quantityText(recorded)+' · '+fmtShort(v.at));
      amt.addEventListener('click',()=>window.editRecordQuantity(v));
    }
    amt.classList.add('ev-amount');
    amt.textContent = (g && g.type === 'tally') ? (v.amount + ' ' + (v.unit || tallyUnit(g))) :
      recorded || g?.quantity ? quantityText(recorded) : g ? '+ Amount' : '';
    const drop = document.createElement('button');
    drop.type = 'button'; drop.className = 'ev-drop';
    drop.textContent = '\u00d7';
    drop.title = 'Delete this record';
    drop.setAttribute('aria-label', 'Delete record from ' + fmtDay(v.at) + ' ' + fmtClock(v.at));
    /* A RECORD IS A LOGGED FACT - the same category as the marker it hangs on, which has asked
       before deleting since it existed. It went on the first click, with no question and no way
       back offered, on a row whose OTHER control opens a popup on a plain click. */
    drop.addEventListener('click', async () => {
      const ok = await confirmEventDeletion([v], 'Delete the record from ' + fmtDay(v.at) + ' · ' + fmtClock(v.at) + '?');
      if (!ok) return;
      /* RE-READ AFTER THE AWAIT. The confirm is raised over a page that stays live underneath it:
         the quick popup can write a date and call renderAll while the question is up, and undo is
         reachable from the toast. The record this row was built for may not be there any more. */
      if (!state.events.some(x => x.eid === v.eid)) return;
      removeEvents(x => x.eid === v.eid);
      save(); renderModalEvents(id); renderAll();
      toastU('Deleted');
    });
    li.append(when, amt, recordReminderButton(v, true), drop);
    host.appendChild(li);
  }
}

/* THE QUICK POPUP FOR ONE RECORD'S DATE AND TIME. One popup, two callers - the ladder's date and
   time cells, and the records list above - so the gesture means the same thing in both places.
   opts.details adds the way through to the marker's edit page; the records list suppresses it,
   because that page is where the click came from.

   LEAVING KEEPS THE WORK, and Cancel is the way back - the same rule the marker page states
   as IDEA-61, and Hu's ruling: "escape commits, a button to cancel". Escape and a tap away
   both keep the edit; the named button is what puts the old value back.
   The old note here called cancel the sole way back, which is a statement
   about MECHANISM - there is no un-write, so reverting means writing the old value back -
   and it read as a claim about which exits revert. Two of the four did not. */

/* IT HOLDS THE EID, NOT THE OBJECT. An undo replaces the store wholesale, so an event object
   captured when the popup opened stops being the one in the store the moment a step is taken
   - and every later write, including Cancel's own revert, then lands on an orphan in silence.
   Ctrl+Z was deliberately not gated behind the popup even when the keyboard system existed to
   gate it, so that path is live rather than theoretical - and it OUTLIVED that system (2.189.0):
   undo's own handler is a convention an external keyboard expects, not a binding of ours.
   Looked up on each use, the popup can only ever write to what is really there. */
function openQuickWhen(evIn, anchorEl, opts) {
  const eid = evIn && evIn.eid;
  const live = () => state.events.find(v => v.eid === eid) || null;
  const ev = evIn;
  const pop = $('tally-value-pop');
  const was = ev.at;
  /* where it was opened from decides how high it sits, and showValuePop below decides it for
     all three openers of this element - see the note on that function */
  pop.textContent = '';
  const head = document.createElement('div');
  head.className = 'menu-head';
  const m = ev.mid ? byId(ev.mid) : null;
  head.textContent = (m ? markerName(m) : 'Record') + ' · when';
  pop.appendChild(head);

  const when = document.createElement('input');
  when.type = 'datetime-local'; when.className = 'btn small'; when.step = '1';
  when.setAttribute('aria-label', 'Record date and time');
  when.value = toLocalInput(ev.at);
  when.addEventListener('change', () => {
    const t = fromLocalInput(when.value);
    if (t) {
      const cur = live();
      if (!setEventTime(cur, t)) { when.value = toLocalInput(cur?.at || was); return; }
      save(); renderAll();
      /* AND THE LIST THIS POPUP MAY BE STANDING ON. renderAll does not repaint it - all five of
         renderModalEvents' call sites are inside the page's own flows - so the row kept its old
         time while the field above it showed the new one. That was invisible for as long as the
         popup was, and stopped being invisible the moment the popup was raised. Cancel and Done
         already did this; the write that happens BETWEEN them did not. */
      if (modalId) renderModalEvents(modalId);
    }
  });
  pop.appendChild(when);
  if (ev.gid) pop.appendChild(recordReminderButton(ev));

  const row = document.createElement('div');
  row.className = 'tvp-row';
  const cancel = document.createElement('button');
  cancel.type = 'button'; cancel.className = 'btn small'; cancel.textContent = 'Cancel';
  cancel.title = 'Put it back to ' + fmtDay(was) + ' ' + fmtClock(was);
  cancel.addEventListener('click', () => {
    const cur = live();
    if (cur && !setEventTime(cur, was)) return;
    save(); renderAll();
    if (modalId) renderModalEvents(modalId);
    pop.hidden = true;
  });
  row.appendChild(cancel);
  /* A RECORD WITH NO MARKER OFFERS NO WAY INTO ONE. This asked `if (ev.mid)` inside the click,
     and an orphan's mid is the string 'm-none' - truthy - while the row and the selection button beside
     it guard on `it.m.id !== NO_MARKER_ID`. Two pieces of code answering "is this a real marker"
     differently, and the app already owns the answer: isOrphanEvent covers both a missing mid and
     the sentinel, so asking IT removes an answer rather than adding a fourth.
     WHAT IT COST: opening that card and merely dismissing it spliced the sentinel into
     state.entries as a real marker. It took the top rung of the home group so every real marker
     there renumbered, assignGroup rewrote every kept record's gid, History drew each kept record
     twice, and save() persisted all of it - a reload kept it and a backup exported it.
     The button is not disabled, it is not BUILT: a control that refuses to do anything is still a
     promise the row cannot keep. An orphan row's ways out stay Attach and Delete. */
  if ((!opts || opts.details !== false) && !isOrphanEvent(ev)) {
    const det = document.createElement('button');
    det.type = 'button'; det.className = 'btn small'; det.textContent = 'Details';
    det.title = 'Open the marker, and its records';
    det.addEventListener('click', () => { pop.hidden = true; openModal(ev.mid); });
    row.appendChild(det);
  }
  const done = document.createElement('button');
  done.type = 'button'; done.className = 'btn small primary'; done.textContent = 'Done';
  done.addEventListener('click', () => {
    pop.hidden = true;
    if (modalId) renderModalEvents(modalId);
  });
  row.appendChild(done);
  pop.appendChild(row);
  showValuePop();
  tallyValueId = null;
  /* anchored to what was CLICKED, not to the marker: opened from the ladder the marker may be off
     screen or on the other side, and this popup is about the record rather than the place */
  if (anchorEl && anchorEl.getBoundingClientRect && pop.style) {
    const r = anchorEl.getBoundingClientRect();
    const f = fixedPlacer(pop);
    const below = r.bottom + 6;
    const top = below + f.h + 8 <= f.vh ? below : r.top - f.h - 6;
    f.cap(Math.max(60, f.vh - 16));
    f.put(clamp(r.left, 8, Math.max(8, f.vw - f.w - 8)),
      clamp(top, 8, Math.max(8, f.vh - f.h - 8)));
  }
}

function openModal(id) {
  /* AND THE PLACE EVERY DOOR ARRIVES AT. byId resolves 'm-none' to the shared NO_MARKER constant,
     so a caller that asks for the sentinel gets a truthy object and applyModal then writes it into
     the log. Every present and future caller is one typo from that, and the constant is a
     module-level singleton besides - editing it through the card corrupts what every orphan row
     reads. The sentinel is not a marker anyone can open. */
  if (id === NO_MARKER_ID) return;
  const e = byId(id); if (!e) return;
  /* THE CRUX OF THE PIN. openModal is called WHILE THE CARD IS OPEN, by both size controls -
     each does commitModal() then openModal(e.id) to rebuild the size control on the new mode.
     So a pin restore at the end of this function would snap the card back to its pin in the
     middle of an edit, which is the same fault the clear-side avoids, from the other side.
     A pin says where the page OPENS, not where it must stay while you work in it. */
  const wasShut = $('modal-overlay').hidden;
  if (wasShut || modalId!==id) {
    modalAllRecords = modalAllSkips = false;
    $('marker-sections').querySelector('.field-extra').open = false;
  }
  $('modal-title').textContent = [groupOf(e)?.name,markerName(e) || 'Marker details'].filter(Boolean).join(' · ');
  $('modal-title').title = $('modal-title').textContent;
  closeMenu();
  setActive(id);
  modalId = id;
  $('f-id').textContent = e.id;
  $('f-side').value = e.side;
  $('f-x').value = e.x === null ? '' : String(e.x);
  $('f-y').value = e.y === null ? '' : String(e.y);
  $('f-label').value = e.label || '';
  $('f-note').value = e.note;
  $('f-archived').checked = e.archived;
  renderModalEvents(id);
  /* the five look controls left this page with the model behind them: a marker's appearance is
     a STYLE now, so the page says which one and where it came from rather than offering four
     different grammars for overriding one field at a time. */
  fillStylePicker(e);
  paintStyleBlock(e);

  /* the marker's own place in the cascade - the level Stage 3 built and could not offer a
     control for, because this page had not been rebuilt yet */
  $('f-visible').value = Jab.vocab.VIS.includes(e.visible) ? e.visible : 'auto';

  const gsel = $('f-group');
  gsel.textContent = '';
  /* BUG-11: this picker offered "None", which wrote gid null and left the marker genuinely
     ungrouped - the one thing the always-a-group rule forbids, and the History bulk action
     had already been fixed to send its "Remove from group" to Site instead. An ungrouped
     marker has no group style, is absent from every group filter, is never a tally member,
     and is only rescued by homeOrphans() on a RESTORE, so it stays that way until you happen
     to restore a backup. The option now names where the marker actually goes. */
  /* ONLY THE GROUPS THIS MARKER MAY JOIN - see crossesType. This listed every group, so the card
     offered a tally group to a series marker and applyModal took it. "No group" sends the marker
     to the home group, so it is offered only when THAT would not cross either. */
  if (!crossesType(e, homeGroup().gid)) {
    const none = document.createElement('option');
    none.value = '__site'; none.textContent = 'No medication (' + homeGroup().name + ')';
    gsel.appendChild(none);
  }
  state.groups.filter(g => !crossesType(e, g.gid)).forEach(g => {
    const o = document.createElement('option');
    o.value = g.gid; o.textContent = g.name + groupKindLabel(g);
    gsel.appendChild(o);
  });
  // BUG-11: a marker left ungrouped by an older version shows the fallback by name rather than
  // showing nothing at all - and committing the popup heals it into Site
  gsel.value = e.gid || '__site';

  const dl = $('label-options');
  dl.textContent = '';
  knownLabels().forEach(l => { const o = document.createElement('option'); o.value = l; dl.appendChild(o); });

  const slot = slotOf(id);
  const fixedNumber = isTallyEntry(e) || isCircuit(groupOf(e));
  $('f-pin').hidden = fixedNumber;
  $('f-add-record').textContent = isTallyEntry(e)
    ? '+ Record ' + tallyAmountOf(e) + ' ' + tallyUnit(groupOf(e))
    : isCircuit(groupOf(e)) ? '+ Add a one-off record' : '+ Add a record';
  $('f-pin').checked = e.pin !== null;
  $('f-pin-num').textContent = e.pin !== null ? String(e.pin) : (slot ? String(slot.num) : '–');
  $('f-size-own').checked = e.size !== null && e.size !== undefined;
  $('f-size-mode').value = Jab.vocab.SIZEMODES.includes(e.sizeMode) ? e.sizeMode : 'static';
  const sb0 = sizeBounds(e);
  modalSizeCtl = numberControl($('f-size'), {
  name: 'Size for this marker',
    /* the control shows what this marker HOLDS when it has an opinion, and what it is drawn at
       when it has none - a dynamic 150 must read 150, not the 75 it comes out as - and it
       offers the range its MODE allows, or the slider stops at 100 and the dynamic mode can
       only ever shrink, which is the one thing it was built not to do */
    min: sb0.min, max: sb0.max,
    value: (e.size !== null && e.size !== undefined) ? e.size : sizeOf(e),
    onChange: () => { $('f-size-own').checked = true; syncSizeCtl(); }
  });
  syncSizeCtl();

  $('f-rung').value = ''; // never carry a previous entry's rung into this open
  syncRungField();
  $('modal-overlay').hidden = false;
  if (wasShut) {
    $('toast').hidden = true;
    $('marker-sections').scrollTop = 0;
    fitMarkerCard(state.settings.markerCardPin || {x:0, y:0});
  }
  syncMarkerCardStrip();
}

function syncRungField() {
  const rung = $('f-rung');
  const arch = $('f-archived').checked;
  const max = seriesActives().length;
  const e = byId(modalId);
  const wasActive = e && !e.archived;
  // Tally markers have no rung. Setting the value to 0 on a min=1 field
  // made the browser reject every save on their details page.
  rung.closest('label').hidden = isTallyEntry(e);
  rung.disabled = arch || isTallyEntry(e);
  if (rung.disabled) { rung.value = ''; return; }
  const cap = wasActive ? max : max + 1;
  rung.max = String(Math.max(cap, 1));
  if (!rung.value) rung.value = String(wasActive ? rungOf(modalId) : cap);
}

/* WHERE THE MARKER PAGE SITS. The store is the DOM: the card is hidden and never destroyed,
   so its own inline transform IS the session position and no second copy of it can drift.
   That is also why "unpinned it doesn't reset until it's closed" (Hu) is one line in closeModal
   rather than a flag anybody has to maintain. */
function placeMarkerCard(x, y) {
  const card = $('marker-card');
  if (!card) return;
  card.style.transform = (x || y) ? 'translate(' + x + 'px, ' + y + 'px)' : '';
  syncMarkerCardStrip();
}

// A pin saved on a landscape tablet can be entirely off a phone's screen.
// Limit restored positions to the available space, preserving the pin itself.
function fitMarkerCard(offset) {
  const card = $('marker-card');
  if (!card || !modalId || card.classList.contains('dragging')) return;
  const scale = uiScaleFactor();
  card.classList.add('dragging');
  card.style.transform = '';
  const rect = card.getBoundingClientRect();
  const dx = clamp(offset.x * scale, -rect.left, Math.max(0, window.innerWidth - rect.right));
  const dy = clamp(offset.y * scale, -rect.top, Math.max(0, window.innerHeight - rect.bottom));
  placeMarkerCard(dx / scale, dy / scale);
  card.classList.remove('dragging');
}

window.addEventListener('resize', () => { if (modalId) fitMarkerCard(markerCardOffset()); });

function markerCardOffset() {
  const card = $('marker-card');
  const m = card && /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(card.style.transform || '');
  return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : { x: 0, y: 0 };
}

/* THE STRIP SAYS WHAT IS TRUE OF THE CARD. The reset appears the moment there is anywhere to go
   back FROM - a live offset or a stored pin - because Hu's reason for it is that a pinned card
   must not become lost, and a control that only appeared once it was already lost would be
   no use. */
function syncMarkerCardStrip() {
  const pin = state.settings.markerCardPin;
  const off = markerCardOffset();
  const pinBtn = $('marker-card-pin');
  if (pinBtn) {
    pinBtn.classList.toggle('on', !!pin);
    pinBtn.setAttribute('aria-pressed', String(!!pin));
    pinBtn.title = pin ? 'Stop opening here' : 'Keep this page here';
  }
  const rst = $('marker-card-reset');
  if (rst) rst.hidden = !pin && !off.x && !off.y;
}

/* ONE PRESS DOES BOTH, because either alone leaves the card somewhere: unpinning a card that
   is off-screen keeps it off-screen this time, and recentring a pinned one brings it straight
   back on the next open. */
function resetMarkerCard() {
  state.settings.markerCardPin = null;
  save();
  placeMarkerCard(0, 0);
}

function closeModal() {
  $('modal-overlay').hidden = true;
  modalId = null;
  /* HU: "unpinned it doesn't reset until it's closed." This is that, and it is the whole of it -
     closeModal is the sole close, measured: the only writer of hidden = true and of
     modalId = null, and every dismissal route funnels through it.
     It clears UNCONDITIONALLY. A first cut guarded this with "unless it is pinned", which reads
     as a distinction and is not one: openModal puts a pinned card back on its pin every time it
     opens, so the guard could never change what anyone saw. A condition that cannot change an
     outcome is a claim the next reader has to disprove. */
  placeMarkerCard(0, 0);
}

/* IDEA-61: leaving the popup keeps the work. Backdrop and Escape SAVE (the change is
   undoable, losing it is not); the explicit Cancel button is the only way to throw
   edits away. Returns false only when the form cannot be saved as it stands. */
function commitModal() {
  if (modalId === null) return true;
  const e = byId(modalId);
  if (!e) { closeModal(); return true; }
  return applyModal(e);
}

function dismissModal() {
  if (!commitModal()) return false;
  closeModal();
  return true;
}

/* THE SENTENCE AND THE SAMPLE, painted from whatever style is CHOSEN rather than from whatever
   is stored. The picker sits directly above them, which made the disagreement a centimetre wide:
   choose a style and the select said one thing while the line beneath it named the old one and
   the face beside that drew the old one too.

   It takes an OVERRIDE rather than writing, because writing here would take the choice away from
   Cancel - IDEA-61 says leaving the page keeps the work and the Cancel button is the only way
   to throw it away, so the preview must be able to show a choice the record has not accepted yet.
   The override rides on a shallow copy: every resolver below reads fields off the record, and the
   id it copies is what keeps rungOf and the group lookups honest. */
function paintStyleBlock(e, sidOverride) {
  const view = sidOverride === undefined ? e
    : Object.assign({}, e, { styleId: sidOverride || null });
  /* one hop, not an investigation: which style, and which of its rules took this marker */
  const ex = explainLook(view);
  $('m-style-src').textContent = 'Style \u2014 ' + ex.style.name + ' (' + ex.style.source + ')'
    + ' \u00b7 drawn by \u201c' + ex.rule.name + '\u201d';
  /* AND WHAT IT DRAWS FOR THIS MARKER, at this marker's own position - through the same
     resolver the body map uses, because a preview drawn by different code from the thing it
     previews is a preview that can lie. */
  const sampleHost = $('m-style-sample');
  sampleHost.textContent = '';
  /* the sample and the line above it must agree. miniFaceEl asks OFF the map, which skips a
     hidden rule and draws whatever is under it - so for a marker taken by a hide rule the page
     named the hidden rule in words and drew a different rule's face beside it. When the rule
     that actually won hides this marker, the page says so instead of drawing a face that is
     nowhere on the body. */
  if (ex.rule && resolveLook(view).form === 'hidden') {
    const none = document.createElement('span');
    none.className = 'grp-status';
    none.textContent = 'not drawn on the body \u2014 \u201c' + ex.rule.name + '\u201d hides it';
    sampleHost.appendChild(none);
  } else {
    sampleHost.appendChild(miniMarkerCell(view, rungOf(e.id) || 1));
  }
}

/* THE PICKER'S OPTIONS. The first is the INHERIT and it names what would be inherited:
   styleFor falls through marker -> group -> the default, so a bare "as its group says" reads as
   a lie whenever the group is wearing the default by falling through rather than by choosing.
   Naming the resolved style makes the option true in both cases. */
function fillStylePicker(e) {
  const sel = $('f-style');
  if (!sel) return;
  sel.textContent = '';
  const g = groupOf(e);
  /* what it WOULD resolve to with no style of its own - asked WITHOUT the marker's own field,
     because otherwise it would name the very style we are offering to stop using */
  const viaGroup = (g && g.styleId && styleById(g.styleId)) || defaultStyle(g?.type);
  const inherit = document.createElement('option');
  inherit.value = '';
  inherit.textContent = 'As its medication says \u2014 ' + (viaGroup ? viaGroup.name : 'the default');
  sel.appendChild(inherit);
  for (const st of state.styles) {
    /* the marker's own fit is its group's type; what it already wears is always offered */
    if (g && !fitsType(st, g.type) && st.sid !== e.styleId) continue;
    const o = document.createElement('option');
    o.value = st.sid;
    o.textContent = st.name;
    sel.appendChild(o);
  }
  sel.value = e.styleId || '';
  /* and the two elements immediately beneath it follow it, so the page never says two things */
  if (!sel.__wired) {
    sel.__wired = true;
    sel.addEventListener('change', () => {
      const cur = byId(modalId);
      if (cur) paintStyleBlock(cur, sel.value);
    });
  }
}

function applyModal(e) {
  const before = JSON.stringify(e) + '|' + rungOf(e.id);
  const xs = String($('f-x').value).trim(), ys = String($('f-y').value).trim();
  if (!$('detail-form').reportValidity()) return false;
  if ((xs === '') !== (ys === '')) {
    toast('Set both coordinates or clear both to leave the marker unplaced.');
    $(xs === '' ? 'f-x' : 'f-y').focus();
    return false;
  }
  const wantGid = $('f-group').value === '__site' || !$('f-group').value
    ? homeGroup().gid : $('f-group').value;
  const wantArchived = $('f-archived').checked;
  if (wantGid !== e.gid && (crossesType(e, wantGid)
      || !checkGroupCapacity(wantGid, [{...e, archived: wantArchived}]))) return false;
  if (wantGid === e.gid && e.archived && !wantArchived && !canRestoreMarkers([e])) return false;
  e.side = $('f-side').value === 'back' ? 'back' : 'front';
  if (xs === '' && ys === '') { e.x = null; e.y = null; } // IDEA-10: still unplaced
  else {
    e.x = round2(clamp(parseFloat(xs) || 0, 0, 100));
    e.y = round2(clamp(parseFloat(ys) || 0, 0, 100));
  }
  e.label = $('f-label').value.trim().slice(0, 60);
  e.note = $('f-note').value.trim();
  /* the select no longer offers a crossing, and this refuses one anyway - a filtered control is
     a courtesy, not a guard, and applyModal is where the write actually happens */
  if (wantGid !== e.gid && !crossesType(e, wantGid)) assignGroup(e, wantGid);
  e.size = $('f-size-own').checked ? modalSizeCtl.get() : null;
  /* ITS OWN STYLE, OR ITS GROUP'S. The empty option is null, which is what the record already
     meant by it - so "an option to set it to the group's style" needed no new field, only a way
     to write the one that was already there. A style chosen and later deleted resolves back
     through the group by itself: deleteStyle nulls this on the way out. */
  const wantSid = $('f-style') ? $('f-style').value : '';
  e.styleId = (wantSid && styleById(wantSid)) ? wantSid : null;
  /* BUG-59/68: the number lock USED to be resolved here, before the group move and the
     archived change below - so it read a slot map built for the old group, or found no slot at
     all because the marker was still archived, and the tick was silently discarded. It now
     happens after both, on a freshly built map. */
  /* the marker's own place in the cascade, and how its size is measured */
  e.visible = Jab.vocab.VIS.includes($('f-visible').value) ? $('f-visible').value : 'auto';
  e.sizeMode = Jab.vocab.SIZEMODES.includes($('f-size-mode').value)
    ? $('f-size-mode').value : 'static';
  if (!$('f-size-own').checked) e.size = null;

  if (!e.archived && wantArchived) archiveEntry(e.id);
  else if (e.archived && !wantArchived) unarchiveEntry(e.id);
  if (!wantArchived) {
    const v = parseInt($('f-rung').value, 10);
    if (Number.isFinite(v)) moveToRung(e.id, v); // reorders every other entry
  }
  /* the group, the archived state and the rung are all settled now, so the number this marker
     would take is finally knowable. Rebuild the map before asking for it. */
  invalidateSlots();
  if ($('f-pin').checked) { if (e.pin === null) lockEntry(e.id); }
  else e.pin = null;
  const saved = save();
  renderAll();
  if (saved && JSON.stringify(byId(e.id)) + '|' + rungOf(e.id) !== before) toastU('Saved');
  return true;
}

/* ADDING A RECORD FROM THE MARKER'S OWN PAGE. This has never existed: a record could only ever
   be made by tapping the body, so a dose taken away from the app could not be entered afterwards
   at all - the log could only be written forwards, in the moment. It lands NOW, and its date is
   corrected from the row it just made, which is the one place an event's time is editable. */
function addRecordFromModal() {
  const e = byId(modalId);
  if (!e) return false;
  const g = groupOf(e);
  if (($('f-group').value==='__site' ? homeGroup().gid : $('f-group').value)!==g?.gid) {
    toast('Save your medication change before adding a record.');
    return false;
  }
  return recordWithQuantity(g,e,quantity=>{
    const record=choice=>{
      const opts={...quantity,...choice};
      if (modalId!==e.id || byId(e.id)!==e) return false;
      const commit = g ? beginMapActivity(g) : save;
      const v = addEvent(e,{...opts,noMatch:isCircuit(g)});
      if (!v || !commit()) return false;
      renderModalEvents(e.id);
      renderAll();
      toastU('Record added · Open it to correct the time');
      return true;
    };
    return isCircuit(g)?record({}):recordTiming.map(g,e,record);
  },true);
}

function saveModal(ev) {
  ev.preventDefault();
  const e = byId(modalId); if (!e) { closeModal(); return; }
  if (applyModal(e)) closeModal();
}

/* ---------- modal wiring ---------- */
$('detail-form').addEventListener('submit', saveModal);

$('f-cancel').addEventListener('click', closeModal);

$('f-duplicate').addEventListener('click', () => {
  const e = byId(modalId);
  if (!e) return;
  if (!commitModal()) return; // the copy should carry what is on screen, so save first
  const copy = copyEntryInto(e, e.gid, {});     // PASS H: one engine for every copy
  if (!copy) return;
  pulseId = copy.id;
  setActive(copy.id);
  save(); renderAll(); closeModal();
  toastU('Duplicated \u2014 the copy is rung 1');
});

$('f-delete').addEventListener('click', async () => {
  const id = modalId;
  if (!await deleteEntryAsking(id)) return;
  closeModal();
  save(); renderAll(); toastU('Deleted');
});

$('f-size-own').addEventListener('change', () => {
  syncSizeCtl();
});

$('f-archived').addEventListener('change', () => { $('f-rung').value = ''; syncRungField(); });

$('modal-overlay').addEventListener('pointerdown', evt => {
  /* WITH THE RECORD POPUP OPEN, THE BACKDROP BELONGS TO THE POPUP. The global capture handler
     closes the popup on any tap outside it; this one committed and closed the whole page on the
     same tap. So dismissing a date you had opened by mistake threw away the page you were
     editing - one gesture, two layers, and the destructive one was the one you did not ask for.
     It asks the TAP, not the popup: the capture handler has already run by now and has already
     hidden it, so reading `.hidden` here read the answer to a question about the past. */
  if (evt.__valuePopAte) return;
  if (evt.target === $('modal-overlay')) dismissModal();
});

$('f-add-record').addEventListener('click', () => addRecordFromModal());

$('f-size-mode').addEventListener('change', () => {
  const e = byId(modalId);
  if (!e) return;
  /* the two modes have different ranges, so the control has to be rebuilt on the new one. The
     commit is what keeps the rest of the page's unsaved work, per IDEA-61. */
  if (!commitModal()) return;
  openModal(e.id);
});

$('f-size-reset').addEventListener('click', () => {
  const e = byId(modalId);
  if (!e) return;
  /* COMMIT FIRST. Reopening repaints every field from the stored record, so without this the
     label, the note, the position and the visibility a user had just typed were silently
     reverted - and IDEA-61 says only Cancel may throw work away. Duplicate does exactly this,
     for exactly this reason. */
  if (!commitModal()) return;
  resetMarkerSize(e.id);
  openModal(e.id);                       // the page reopens on the style's own number
});

/* THROUGH TO THE GROUP. A marker names a group and until now there was no way from one to the
   other - the group's page had to be found again by hand. */
$('f-group-page').addEventListener('click', () => {
  const e = byId(modalId);
  if (!e) { toast('This marker has no medication'); return; }
  /* the same IDEA-61 fix as its twin above, and for the same reason: two doors off one page
     must not disagree about whether walking through them keeps your work */
  if (!dismissModal()) return;
  const g = groupOf(e);
  if (!g) { toast('This marker has no medication'); return; }
  openGroupDetail(g.gid);
  showView('settings');
  showSetPage('Groups');
});

/* THE TWIN OF "Its group...". showView closes the group sheet on any non-body view, so the
   same pair on the group card is safe to fire from its OTHER host too - no origin gating, which
   the one-builder rule forbids. */
$('f-style-page').addEventListener('click', () => {
  const e = byId(modalId);
  if (!e) { toast('This marker has no style'); return; }
  /* IDEA-61: "leaving the popup keeps the work ... the explicit Cancel button is the only way
     to throw edits away". closeModal does NOT commit, so this button - ten pixels to the right
     of the picker, and the most natural way to say "let me go and look at that" - threw away the
     very choice just made in it. It commits first, which is also why the style it opens is the
     one you chose rather than the one you were leaving. */
  if (!dismissModal()) return;
  const st = styleFor(e);
  if (!st) { toast('This marker has no style'); return; }
  openStyleDetail(st.sid);
  showView('settings');
  showSetPage('Styles');
});

/* ---------- AND THE BUTTON THAT PUTS A MARKER'S SIZE BACK ----------
   resetMarkerSize has exactly one caller in the whole program, and it is the f-size-reset listener
   twenty lines above this. app.js filed it four thousand lines away under a style banner. */

/* HANDING THE SIZE BACK. Null is "whatever my style says", so giving it back is forgetting the
   opinion rather than writing the style's number down - which would freeze it. */
function resetMarkerSize(id) {
  const e = byId(id);
  if (!e) return false;
  e.size = null;
  e.sizeMode = 'static';
  save(); renderAll();
  return true;
}

/* ---------- AND DRAGGING THE CARD AROUND ----------
   The marker card can be moved off whatever it is covering. This keeps it on screen while it is
   dragged, and converts between page pixels and the card's own, which the interface-scale
   transform makes different numbers.

   THEY REACH NOTHING AT ALL - the two names that looked like reaches, `dy` and `rect`, are local
   variables. They were filed under 'backup / restore / erase', which is the fourteenth banner
   in this restructure to hold something it does not name, and the least related yet: a panel
   drag has nothing to do with exporting a file.

   uiScaleFactor MEASURES, AND IS ALLOWED TO. THE LAW forbids layout that depends on a JS-measured
   number; this measures to keep a floating panel under the finger that is dragging it, which is
   the camera-and-pointer exception, and it publishes nothing. */

/* BUG-55/66: the interface scale is a zoom on body (via the scale classes above). Everything
   inside body therefore lays out in its OWN pixels, which are uiScale/100 viewport pixels
   across. clientX/clientY and getBoundingClientRect speak viewport; offsetHeight/offsetWidth,
   a transform length and a CSS length all speak the scaled subtree's own. Measure in one and
   write in the other without this divisor and the object runs away from the finger by exactly
   the scale factor. fixedPlacer probes the number by layout because it must work on an element
   it is about to move; here the app simply knows what it set. */
/* HOW FAR A MOVED PANEL MAY GO - a PURE function of numbers. It reads nothing and writes
   nothing, which is the only shape a row can drive honestly: the harness returns a constant
   100x40 rect for every element, so a clamp that asked the document could only ever be checked
   against that constant.

   PARTIAL, on Hu's ruling. The card may leave the screen, but `keep` pixels of it stay on along
   each edge. A strict clamp would have made the whole feature desktop-only - a 430px card in a
   16px-padded overlay has ZERO horizontal slack on a 390px phone, so "keep it all on screen"
   means "you may not move it". Partial is also what makes the reset necessary rather than
   decorative, which is the shape Hu asked for.

   The TOP is the exception and never gives: the strip is the way back, and a strip above the
   viewport cannot be grabbed. Every other edge can be caught by the part still showing. */
function clampPanelMove(rect, vw, vh, dx, dy, keep) {
  const k = Number.isFinite(keep) ? keep : 56;
  const minX = k - rect.left - rect.width;   // its right edge comes in to k from the left
  const maxX = vw - k - rect.left;           // its left edge goes out to k from the right
  const minY = -rect.top;                    // the strip never rises above the top
  const maxY = vh - k - rect.top;
  return {
    dx: Math.max(minX, Math.min(maxX, dx)),
    dy: Math.max(minY, Math.min(maxY, dy)),
  };
}

function uiScaleFactor() {
  const sc = state.settings && state.settings.uiScale;
  return (Number.isFinite(sc) && sc > 0 ? sc : 100) / 100;
}

/* MOVING THE MARKER PAGE. The group sheet's handle gave the shape - pointer capture, a RAW
   6px threshold, .dragging to kill the transition, a transform on the dragged element - and
   the drawer's handle gives the half it lacks: a position that SURVIVES the release.
   THE LAW permits this. Its own wording exempts exactly this: "JS measures only for the
   camera and for pointer input, and publishes nothing." The rect below is read to decide a
   gesture and is consumed by the same gesture; nothing else reads it and nothing is published
   for CSS to lay anything out with. */
(function wireMarkerCardMove() {
  const strip = $('marker-card-strip'), card = $('marker-card');
  if (!strip || !card) return;
  let from = null, base = null, rect = null, moved = false;

  strip.addEventListener('pointerdown', evt => {
    if (evt.target.closest && evt.target.closest('.strip-btn')) return;   // the buttons are theirs
    from = { x: evt.clientX, y: evt.clientY };
    base = markerCardOffset();
    rect = card.getBoundingClientRect ? card.getBoundingClientRect() : null;
    moved = false;
    if (strip.setPointerCapture && evt.pointerId !== undefined) strip.setPointerCapture(evt.pointerId);
  });
  strip.addEventListener('pointermove', evt => {
    if (!from) return;
    const sc = uiScaleFactor();
    const dx = (evt.clientX - from.x) / sc, dy = (evt.clientY - from.y) / sc;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
    if (!moved) return;
    card.classList.add('dragging');
    const c = rect ? clampPanelMove(rect, window.innerWidth, window.innerHeight, dx * sc, dy * sc)
                   : { dx: dx * sc, dy: dy * sc };
    placeMarkerCard(base.x + c.dx / sc, base.y + c.dy / sc);
  });
  const done = () => {
    if (!from) return;
    from = null;
    card.classList.remove('dragging');
    /* A PINNED CARD FOLLOWS THE CARD. Moving a pinned page and leaving the pin behind would
       make the next open jump somewhere the user had already rejected. */
    if (moved && state.settings.markerCardPin) {
      state.settings.markerCardPin = markerCardOffset();
      save();
    }
    syncMarkerCardStrip();
  };
  strip.addEventListener('pointerup', done);
  strip.addEventListener('pointercancel', done);

  $('marker-card-pin').addEventListener('click', () => {
    state.settings.markerCardPin = state.settings.markerCardPin ? null : markerCardOffset();
    save();
    syncMarkerCardStrip();
  });
  $('marker-card-reset').addEventListener('click', resetMarkerCard);
})();
