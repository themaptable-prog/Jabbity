/* ---------- THE POPUP THAT OPENS ON A MARKER ----------
   What appears when a marker is placed or tapped: the panel beside it, the quick-time picker, the
   tally value pad, and the arithmetic that keeps the panel clear of its own marker and on screen.

   IT BUILDS ITS OWN DOM AND WIRES NOTHING AT LOAD, which is why this module has no listener block
   while backup, the covers, the keyboard and the filter panel all did. Everything here is created
   when the popup opens and thrown away when it closes.

   IT MOVES WHEN THE MARKER MOVES, and app.js records why: repositionPlacePop was called faithfully
   from the three places a marker moves, and it stays a shell call from those places - dragging a
   marker is the stage's business, and this file answers rather than watches.

   IT REACHES FIVE NAMES IN THE SHELL. Two are renderAll and renderStage, which stay there because
   repainting is the shell's job. The other three - closeMenu, fixedPlacer and numberControl - are
   shared UI: the marker menu's dismissal, the helper that pins a panel to an anchor, and the
   stepper control. fixedPlacer and numberControl are used by surfaces that have not moved, so they
   wait; filing them here because this popup happens to use them would be the mistake this
   restructure has now made four times with section banners.

   positionPlacePop IS THE ONLY MEASURING IN THE FILE AND IT IS ALLOWED. THE LAW says no element's
   LAYOUT may depend on a JS-measured number; this measures to place a floating panel against the
   viewport, which is the camera-and-pointer exception, and it publishes nothing. */
'use strict';

/* ---------- IDEA-07: the placement popup ----------
   Appears beside a just-placed marker with its recorded date and time. Tapping either opens
   an inline editor; the quick-times strip applies a configured moment in one press. The
   dropdown keeps whatever expanded state the user last chose. */
let placePopId = null;
let placeEventId = null;  // keep editing the same record if a correction changes the sort order

/* Hu (2026-08-19): which quick option was last pressed, so the strip can wear the mark. A
   session pick rather than a recomputed comparison - quickISO drifts between press and
   re-render for the ago modes. null means untouched, which reads as Now while the record
   still sits at its placement moment. */
let placeQuickPick = null;

/* The marker is provisional until the amount picker confirms it. */
let tallyValueId = null;

/* CANCEL REMOVES THE MARKER, and that is the whole point of the word. Hu's three options are
   "cancel the pop up", "click anywhere else on the screen to cancel", and "choose the settings to
   make a new marker" - so the popup is the step that MAKES the marker, not an edit applied after
   one already exists. A cancel that left the marker standing would make the word mean nothing.
   The marker is drawn while the popup is open so you can see where it will land; cancelling takes
   it away again. */
/* THE ONE PLACE THIS POPUP IS REVEALED. Three functions build into this single element - a
   record's date, a tally's "how much?", and the replay editor - and the RAISE is a fact about
   where it was opened, not about the element. Setting the class in the one opener that needed it
   left it on the element for the next opener that did not, so a raise taken over the marker page
   followed the next popup out onto the body map and sat at 55 over things it belongs under. */
function showValuePop() {
  const pop = $('tally-value-pop');
  pop.classList.toggle('over-modal', !$('modal-overlay').hidden);
  pop.hidden = false;
  return pop;
}

function closeTallyValuePop(keep) {
  const id = tallyValueId;
  $('tally-value-pop').hidden = true;
  tallyValueId = null;
  if (!keep && id && byId(id)) { deleteEntry(id); save(); renderAll(); }
}

function openTallyValuePop(m, g) {
  const pop = $('tally-value-pop');
  tallyValueId = m.id;
  pop.textContent = '';
  const head = document.createElement('div');
  head.className = 'menu-head';
  head.textContent = g.name + ' — how much?';
  pop.appendChild(head);
  const host = document.createElement('div');
  pop.appendChild(host);
  numberControl(host, {
    min: 1, max: TALLY_MAX, value: tallyAmountOf(m), name: 'Amount for this marker',
    onChange: v => { m.tallyAmount = clamp(Math.round(v), 1, TALLY_MAX); save(); renderStage(); renderLadder(); }
  });
  const row = document.createElement('div');
  row.className = 'tvp-row';
  const make = document.createElement('button');
  make.type = 'button'; make.className = 'btn small primary';
  make.textContent = 'Make marker';
  make.addEventListener('click', () => closeTallyValuePop(true));
  const cancel = document.createElement('button');
  cancel.type = 'button'; cancel.className = 'btn small';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', () => closeTallyValuePop(false));
  row.appendChild(make); row.appendChild(cancel);
  pop.appendChild(row);
  showValuePop();
  positionPlacePop(m, pop);
}

function closePlacePop() { $('place-pop').hidden = true; placePopId = placeEventId = null; }

// A quick default still belongs to the individual record. Keep Undo and
// offer an immediate correction without having to find the latest site.
function mapRecordToast(v, message) {
  if (!v || !groupById(v.gid)?.quantity) return toastU(message);
  toastU(message + ' · ' + quantityText(v.quantity));
  const host = $('toast');
  const summary = document.createElement('span');
  summary.className = 'toast-quantity-summary';
  summary.appendChild(host.firstChild);
  host.prepend(summary);
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'toast-btn toast-quantity';
  edit.textContent = v.quantity ? 'Edit amount' : 'Add amount';
  edit.addEventListener('click', () => {
    host.hidden = true;
    if (appLocked || !state.events.includes(v)) return;
    window.editRecordQuantity(v);
  });
  host.appendChild(edit);
}

function renderPlacePop() {
  const pop = $('place-pop');
  const e = placePopId && byId(placePopId);
  if (!e) { closePlacePop(); return; }
  pop.textContent = '';

  const head = document.createElement('div');
  head.className = 'pp-head';
  const title = document.createElement('span');
  // G2/G15: it opens on a press now, so it describes the marker rather than an event
  title.textContent = markerName(e);
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'pp-x'; x.textContent = '\u00d7';
  x.setAttribute('aria-label', 'Close');
  x.addEventListener('click', closePlacePop);
  head.append(title, x);
  pop.appendChild(head);

  const when = document.createElement('div');
  when.className = 'pp-when';
  const dateB = document.createElement('button');
  /* THE CHIPS EDIT THE RECORD, NOT THE MARKER. They used to write e.at, which is a create stamp
     now and immutable. The date worth correcting is the marker's most recent record, so that is
     what they show and what they set; a marker with no record has no date to correct, and they
     hide rather than offer one. */
  /* O8. A THIRD hand-rolled walk of "this marker's records" stood here, returning the event
     object rather than its time - reportedAt and lastRecordAt were the other two, and the second
     of those is gone. One walk either way, so this is not about speed: it is that the question
     has one answer and eventsOfMarker is where it lives. */
  const liveEv = markerEditRecord(e.id, placeEventId);
  if (placeEventId && !liveEv) { closePlacePop(); return; }
  placeEventId = liveEv?.eid || null;
  const showAmount = liveEv && !isTallyEntry(e) && (groupOf(e)?.quantity || liveEv.quantity);
  title.textContent += !liveEv ? ' · No records yet' : showAmount ? ' · Edit record' : ' · Edit record time';
  dateB.type = 'button'; dateB.className = 'pp-chip';
  dateB.textContent = liveEv ? fmtDate(liveEv.at) : '';
  const timeB = document.createElement('button');
  timeB.type = 'button'; timeB.className = 'pp-chip';
  timeB.textContent = liveEv ? fmtTime(liveEv.at) : '';
  setHidden(dateB, !liveEv); setHidden(timeB, !liveEv);
  const editAt = () => {
    when.textContent = '';
    const input = document.createElement('input');
    input.type = 'datetime-local'; input.step = '1';
    input.setAttribute('aria-label', 'Record date and time');
    input.style.maxWidth = '100%';
    input.value = toLocalInput(liveEv ? liveEv.at : '');
    input.addEventListener('change', () => {
      const iso = fromLocalInput(input.value);
      placeQuickPick = null;    // a hand-set date is neither Now nor any quick option
      if (iso && setEventTime(liveEv, iso)) { save(); renderAll(); renderPlacePop(); }
    });
    when.appendChild(input);
    input.focus();
  };
  dateB.addEventListener('click', editAt);
  timeB.addEventListener('click', editAt);
  when.append(dateB, timeB);
  pop.appendChild(when);

  if (showAmount) {
    const row = document.createElement('div');
    row.className = 'pp-quick';
    const amount = document.createElement('button');
    amount.type = 'button';
    amount.className = 'pp-chip pp-quantity';
    amount.textContent = (liveEv.quantity ? 'Edit amount' : 'Add amount') + ' · ' + quantityText(liveEv.quantity);
    amount.addEventListener('click', () => {
      closePlacePop();
      window.editRecordQuantity(liveEv);
    });
    row.appendChild(amount);
    pop.appendChild(row);
  }

  const enabled = state.settings.quickTimes.filter(q => q.on);
  if (liveEv) {
    const strip = document.createElement('div');
    strip.className = 'pp-quick';
    /* Return to the creation timestamp, which can itself be days in the past. */
    const atNow = placeQuickPick === 'now' || (placeQuickPick === null && liveEv.at === liveEv.created);
    const nowB = document.createElement('button');
    nowB.type = 'button';
    nowB.className = 'pp-chip quick now' + (atNow ? ' picked' : '');
    nowB.textContent = 'Original time';
    nowB.title = 'Restore the time this record was created';
    nowB.addEventListener('click', () => {
      if (!setEventTime(liveEv, liveEv.created)) return;
      placeQuickPick = 'now';
      save(); renderAll(); renderPlacePop();
    });
    strip.appendChild(nowB);
    const showAll = state.settings.quickExpanded;
    const shown = showAll ? enabled : enabled.slice(0, 3);
    shown.forEach(q => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pp-chip quick' + (placeQuickPick === q.label ? ' picked' : '');
      b.textContent = q.label;
      b.addEventListener('click', () => {
        /* the quick times set the RECORD's date, for the same reason the chips do */
        if (!setEventTime(liveEv, quickISO(q))) return;
        placeQuickPick = q.label;
        save(); renderAll(); renderPlacePop();
      });
      strip.appendChild(b);
    });
    if (enabled.length > 3) {
      const more = document.createElement('button');
      more.type = 'button'; more.className = 'pp-chip more';
      more.textContent = showAll ? 'Fewer \u25b4' : 'More times \u25be';
      more.addEventListener('click', () => {
        state.settings.quickExpanded = !state.settings.quickExpanded; // remembered until changed
        save(); renderPlacePop();
      });
      strip.appendChild(more);
    }
    pop.appendChild(strip);
  }

  const actions = document.createElement('div');
  actions.className = 'pp-quick';
  if (!isCircuit(groupOf(e))) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'btn small primary';
    add.textContent = '+ Record now';
    add.addEventListener('click', () => {
      const group = groupOf(e);
      if (needsQuantityPrompt(group, e)) closePlacePop();
      recordWithQuantity(group, e, quantity => recordTiming.map(group,e,choice=>{
        const opts={...quantity,...choice};
        const commit = group ? beginMapActivity(group) : save;
        const v = addEvent(e, opts);
        if (!v || !commit()) return;
        closePlacePop();
        renderAll();
        mapRecordToast(v, 'Record added to ' + markerName(e));
      }));
    });
    actions.appendChild(add);
  }
  const details = document.createElement('button');
  details.type = 'button';
  details.className = 'btn small';
  details.textContent = 'Details';
  details.addEventListener('click', () => { closePlacePop(); openModal(e.id); });
  actions.appendChild(details);
  pop.appendChild(actions);
  if (e.gid) {
    const reminders = document.createElement('div');
    reminders.className = 'pp-quick pp-reminders';
    reminders.appendChild(recordReminderButton({ gid: e.gid, mid: e.id }));
    if (liveEv) reminders.appendChild(recordReminderButton(liveEv));
    pop.appendChild(reminders);
  }
  pop.hidden = false;
  positionPlacePop(e);
}

/* FEAT-27: the popup keeps its distance from the marker it belongs to - above it or below
   it, whichever side of the marker has more room, and always fully on screen. */
/* the placer takes the popup now, because the tally value popup needs exactly the same rules -
   above or below the marker, never over it, never off the edge, with a scrolling cap when the
   room on that side is short. It was hardcoded to #place-pop, so the tally popup fell back to
   the fixed default and sat in the top-left corner. */
function positionPlacePop(e, popEl) {
  const pop = popEl || $('place-pop');
  const g = document.querySelector('#markers .marker[data-id="' + CSS.escape(e.id) + '"]');
  const m = g ? g.getBoundingClientRect() : null;
  // BUG-19: measured and placed in viewport pixels, whatever the interface scale is. The
  // placer also clears the cap left by the previous opening, which used to under-measure the
  // popup's height on every opening after the first and let it overhang the screen.
  const f = fixedPlacer(pop);
  const vw = f.vw, vh = f.vh;
  const maxL = Math.max(8, vw - f.w - 8), maxT = Math.max(8, vh - f.h - 8);
  if (!m) {
    f.put(clamp(vw / 2 - f.w / 2, 8, maxL), clamp(vh / 2 - f.h / 2, 8, maxT));
    return;
  }
  const GAP = 16;
  const roomAbove = m.top - 8 - GAP, roomBelow = vh - m.bottom - 8 - GAP;
  const below = roomBelow >= roomAbove;
  const room = Math.max(60, below ? roomBelow : roomAbove);
  // it goes above or below - never beside, never over the marker. If the popup is taller
  // than the room on that side it gets a scrolling cap instead, so "clear of the marker"
  // and "fully on screen" both hold on any phone.
  f.cap(room);
  const h = Math.min(f.h, room);
  const left = clamp(m.left + m.width / 2 - f.w / 2, 8, maxL);
  const top = below ? Math.min(m.bottom + GAP, vh - 8 - h) : Math.max(8, m.top - GAP - h);
  f.put(left, top);
}

/* the popup is anchored to a marker, so anything that moves the marker or the viewport
   has to move the popup with it - otherwise it drifts over the very marker it must clear */
function repositionPlacePop() {
  const e = placePopId && byId(placePopId);
  if (!e || $('place-pop').hidden) return;
  positionPlacePop(e);
}

function openPlacePop(id) {
  closeMenu();
  placePopId = id;
  placeEventId = null;
  placeQuickPick = null;        // a fresh popup starts untouched: Now, by default
  renderPlacePop();
}
