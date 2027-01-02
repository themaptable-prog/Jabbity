/* ---------- WHAT A TAP MEANS ----------
   The stage's pointer handling: press, drift, long press, pinch, the tap that lands on a marker
   and the tap that lands on empty space, moving a marker, placing a tally, and the two document
   listeners that decide when a gesture is spent.

   THE KEYSTONE, AND IT TOOK THREE BATCHES TO REACH. When it was first measured it reached SIXTEEN
   names in the shell and nothing could be done about it. C28 took the counting tools, C29 took
   rotation and circuits, and tally placing came with this file rather than being filed somewhere
   convenient for its twenty-one lines. It reaches SEVEN now, and three of those are renderAll,
   renderStage and renderGroupBar - repainting, which is the shell's. The others are `side`,
   `flashMarker`, `movingId` and `replay`, and each belongs to a surface that has not moved yet.

   THE GLOBAL DISMISSAL LISTENER FINALLY HAS A HOME. It closes the value pad, the placement popup
   AND the marker menu, and assigns menuDismissId - and it has been deferred three times, correctly,
   because a listener serving three surfaces belongs to none of them. It belongs HERE: what it
   actually decides is whether a tap has been spent, which is this file's question. C17 tried to
   move it into app/placepop.js on a truncated reading and wrote half a listener; that was the tool
   being wrong, and the refusal to re-file it since was the judgement being right.

   TWO LISTENERS ARE ANCHORED FROM INSIDE. The stage carries two pointermove handlers - one for the
   gesture, one for hover - and app.js carries two document keydowns. Prefix anchors cannot tell
   them apart, so the extractor names a line within each block.

   pointers IS A MAP AND pinch READS IT, which is why a two-finger zoom works at all: every live
   pointer is recorded on the way down and removed on the way up, and the pinch branch fires only
   while exactly two are down. */
'use strict';

let pendingPlacement = null;
let tallyPlacing = null;          // E3: the group whose marker the next body tap places

/* one placement path for a tally marker, whether it was armed from the group card or is the
   first tap after making the group (BUG-32) */
function placeTallyHere(g, evt) {
  const pt = toScene(evt);
  if (!pt) { toast('Tap on the body \u2014 or just beside it \u2014 to place ' + g.name); return; }
  /* REF-33: a tally placement creates a MARKER and no event - "we don't create a marker and
     event at the same time". Pressing an existing one is what makes an event. The guard below
     used to be the only thing setting the list, and it does not fire now that addEntry always
     builds one, so the empty list has to be asked for. */
  const m = addEntry(pt.x, pt.y, { quiet: true, noEvent: true });
  if (!m) return;
  /* B1: the value is PRE-FILLED from the group and written onto the marker, so it is a real
     value you can raise or lower from the marker's own menu - not a silent inheritance. No
     popup at the tap point; Hu asked for the quick edit to live on the long press instead. */
  m.tallyAmount = (g.tally && Number.isFinite(g.tally.amount)) ? g.tally.amount : 1;
  /* A19: the group card's "Place a marker for this tally" raises the move banner and sets
     tallyPlacing. Both placement paths clear tallyPlacing; neither took the banner down, so it
     sat there telling you to tap for a marker you had already placed. cancelMove is the routine
     that owns the banner, and it is harmless on the path where no banner was raised. */
  cancelMove(false);
  save(); renderAll();
  openTallyValuePop(m, g);          // REF-33: the value is chosen here, not inherited silently
}

/* ---------- stage pointer handling: tap / long-press / pan / pinch ---------- */
const LONG_PRESS_MS = 500;

const DRIFT_PX = 8;

let press = null;

const pointers = new Map();

let pinch = null;

let menuDismissId = null;

function endGesture() {
  const hadWork = pinch || (press && press.panning);
  if (press) clearTimeout(press.timer);
  press = null;
  pinch = null;
  if (hadWork) save(); // a zoom or pan abandoned mid-gesture is still the view the user left
}

stage.addEventListener('pointerdown', evt => {
  if (evt.pointerType === 'mouse' && evt.button !== 0) return;
  // EVERY pointer is captured, so its up/cancel always comes back here and can never
  // strand an entry in the map — a stranded one would make later taps look like a pinch
  try { stage.setPointerCapture(evt.pointerId); } catch (err) { /* capture is best-effort */ }
  pointers.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });

  if (pointers.size === 2) {
    // second finger: this is a pinch, never a tap
    if (press) clearTimeout(press.timer);
    press = null;
    const [a, b] = [...pointers.values()];
    const mid = toStagePoint({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
    pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), s0: viewOf(side).s, mid };
    return;
  }
  if (pointers.size > 2) { endGesture(); return; }

  // a pointer that dismissed the marker menu counts for pinch, but must not act on its own
  if (menuDismissId === evt.pointerId) { menuDismissId = null; return; }

  const mh = evt.target && evt.target.closest ? evt.target.closest('.measure-handle') : null;
  if (measure.mode !== 'off' && mh) {
    measureDrag = mh.getAttribute('data-h');
    try { stage.setPointerCapture(evt.pointerId); } catch (err) { /* best effort */ }
    press = null;
    return;
  }
  const nearId = !pendingPlacement && heatMode === 'none' ? markerNear(evt) : null;
  press = {
    id: evt.pointerId, x: evt.clientX, y: evt.clientY,
    markerId: nearId,
    hot: nearId !== null && nearId === hotId, // IDEA-05: the just-placed marker drags directly
    moved: false, lpFired: false, panning: false, timer: null,
    tx0: viewOf(side).tx, ty0: viewOf(side).ty
  };
  if (press.markerId && !movingId) {
    const p = press;
    p.timer = setTimeout(() => {
      if (press !== p) return; // the gesture this timer belongs to is gone
      p.lpFired = true;
      if (replay.on) return;   // DEBT-01: the menu can archive and delete; not while watching
      // G1: long-press opens the action MENU; the full details editor is an item inside it
      openMenu(p.markerId, p.x, p.y);
    }, LONG_PRESS_MS);
  }
});

stage.addEventListener('pointermove', evt => {
  const rec = pointers.get(evt.pointerId);
  if (rec) { rec.x = evt.clientX; rec.y = evt.clientY; }

  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch.dist > 0 && pinch.mid) zoomAt(pinch.s0 * (dist / pinch.dist), pinch.mid.x, pinch.mid.y);
    return;
  }
  if (measureDrag) {
    /* BUG-54: #measure is a child of #scene (index.html:160) and renderMeasure writes cx/cy/r
       as plain figure-unit attributes into it, so the widget is DRAWN through pan, zoom and the
       body scale. Dragging it through the root svg's CTM meant the two spaces only agreed at
       zoom 1, no pan, and an unresized figure - anywhere else the widget teleported off the
       finger on the first move, then tracked at the zoom factor. rotate and resize were worse
       still: they subtracted a scene-space centre from a stage-space finger. */
    const p = toScenePoint(evt);
    if (p) {
      if (measureDrag === 'move') { measure.cx = p.x; measure.cy = p.y; }
      else if (measureDrag === 'rotate') measure.angle = Math.atan2(p.y - measure.cy, p.x - measure.cx) * 180 / Math.PI;
      else if (measureDrag === 'resize') measure.r = clamp(Math.hypot(p.x - measure.cx, p.y - measure.cy), 8, 400);
      renderMeasure();
    }
    return;
  }
  if (!press || press.id !== evt.pointerId) return;

  const dx = evt.clientX - press.x, dy = evt.clientY - press.y;
  if (!press.moved && Math.hypot(dx, dy) > DRIFT_PX) {
    press.moved = true;
    clearTimeout(press.timer);
    // a drag that did not start on a marker pans the view (FEAT-09);
    // on the still-hot marker it moves the marker itself (IDEA-05)
    if (!press.markerId && !movingId) press.panning = true;
    if (press.hot && !replay.on) press.nudging = true;   // DEBT-01: not while watching
  }
  if (press.nudging) {
    const e = byId(press.markerId);
    const pt = toScene(evt);
    if (e && pt) { e.x = round2(pt.x); e.y = round2(pt.y); renderStage(); repositionPlacePop(); }
    return;
  }
  if (press.panning) {
    const ctm = stage.getScreenCTM();
    if (!ctm) return;
    const v = viewOf(side);
    v.tx = press.tx0 + dx / ctm.a;
    v.ty = press.ty0 + dy / ctm.d;
    clampView(v);
    applyView();
  }
});

function finishPointer(evt) {
  pointers.delete(evt.pointerId);
  if (pinch && pointers.size < 2) {
    pinch = null;
    save(); // keep the new zoom
  }
}

stage.addEventListener('pointerup', evt => {
  if (measureDrag) { measureDrag = null; finishPointer(evt); return; }
  const p = press;
  finishPointer(evt);
  if (!p || p.id !== evt.pointerId) return;
  press = null;
  clearTimeout(p.timer);

  if (p.nudging) { save(); toastU('Marker nudged'); return; }
  if (p.panning) { save(); return; }   // panning and zooming a replay is fine - they change nothing
  /* DEBT-01: replay reconstructs a moment in the past, but marker gestures stayed fully live
     over it - a tap counted a tally, a press opened the editor, a hold opened a menu that can
     archive or delete. Each of those wrote to the store and pushed an undo step against a
     timeline you were only watching, and the map was not even showing the present. Inert while
     it runs, rather than silently writing. */
  if (replay.on) {
    if (p.markerId) toast('Replay is a view \u2014 close it to change anything');
    return;
  }
  if (p.moved || p.lpFired) return;
  if (hiddenPlacementGroup()) { openBodyGroupPicker(); return; }
  if (pendingPlacement) {
    if (measure.mode !== 'off') toast('Turn off Measure before placing this record.');
    else placePendingAt(pendingPlacement, toScene(evt));
    return;
  }
  if (movingId) { placeMoving(evt); return; }
  /* THE GOLDEN SET (REF-33): WHAT YOU CLICKED DECIDES.
     A marker asks ITS OWN group's state. Empty space asks the ACTIVE group's state. The active
     group governs one thing only - where a new marker goes - and never what clicking an existing
     marker means. The two were already in this order; naming them is what gives the circuit
     states somewhere to hang in stage 2, and what makes the rule readable at the call site. */
  if (p.markerId) { clickOnMarker(p.markerId, evt); return; }
  clickOnSpace(evt);
});

/* ---------- THE GOLDEN SET (REF-33): one description of what a click will do ----------
   Hu asked for a display that always tells the user what their next click does. Written as a
   second description of the rules it would drift from them within a release, so this IS the
   rule: clickIntent decides, the feedback line reads its text, and the two click routes switch
   on its kind. If the line is right, the dispatch is right, because they are the same answer.
   `id` is the marker under the pointer, or null for empty space. */
function hiddenPlacementGroup() {
  const gid = pendingPlacement ? pendingRecord(pendingPlacement)?.gid : movingId && byId(movingId)?.gid;
  return gid && !groupShown(gid) ? groupById(gid) : null;
}

function clickIntent(id) {
  const hidden = hiddenPlacementGroup();
  if (hidden) return {kind:'choose-group', text:'Show ' + hidden.name + ' to place the marker'};
  if (pendingPlacement) return { kind:'pending-location',
    text:'Tap the map to add a location to the completed record' };
  const te = id ? byId(id) : null;
  const actG = (state.settings.activeGid && groupById(state.settings.activeGid)) || null;
  const nameOf = g => (g && g.name) || 'this medication';

  /* the golden set's ONE exception, and it is tested before the marker's own group: while the
     ACTIVE group is laying out a circuit, ANY marker offers to end that layout. */
  if (te && circuitPlacing(actG) && groupShown(actG.gid)) {
    return { kind: 'close-circuit', g: actG, e: te,
      text: 'Tap any marker to close the ' + nameOf(actG) + ' circuit at ' +
        actG.rotation.order.length + ' marker' + (actG.rotation.order.length === 1 ? '' : 's') };
  }

  if (te) {
    const tg = groupOf(te);
    if (tg && tg.type === 'tally') {
      return { kind: 'tally-event', g: tg, e: te,
        text: 'Tap to count +' + tallyAmountOf(te) + ' ' + tallyUnit(tg) + ' on this marker' };
    }
    /* A FINISHED RING TAKES NO MORE WORK (Hu's ruling): "complete means the user can't add
       more markers or events until they create a new group or extend the loop count." It is
       decided HERE, with every other intent, because this function also writes the line the
       app shows BEFORE the tap - so a refusal explains itself in advance rather than
       swallowing a tap and apologising afterwards. */
    if (isCircuit(tg) && tg.loop === 'complete') {
      return { kind: 'circuit-done', g: tg, e: te, text: circuitDoneText(tg) };
    }
    if (isCircuit(tg) && !circuitPlacing(tg)) {
      /* STRICT ORDER (Hu, 2026-08-26): only the next site records on a plain tap. The intent
         line says so BEFORE the tap, the same contract as the finished-ring refusal above. */
      const nx = nextInSet(tg);
      if (nx && te.id !== nx.id) {
        return { kind: 'circuit-offorder', g: tg, e: te, next: nx,
          text: 'Not the next site — tap for the choices' };
      }
      const text = !tg.quantity ? 'Tap to record an event on this marker' :
        needsQuantityPrompt(tg, te) ? 'Tap to enter an amount for this site' :
        'Tap to record ' + quantityText(quantityOf(tg, te)) + ' here';
      return { kind: 'circuit-event', g: tg, e: te, text };
    }
    return { kind: 'open-marker', g: tg, e: te, text: 'Tap to open this marker' };
  }

  // empty space: the ACTIVE group answers, because this is where a new marker goes
  if (measure.mode !== 'off') return { kind: 'busy', text: 'The measure tool is using the map' };
  if (replay.on) return { kind: 'busy', text: 'Replay is using the map' };
  if (!actG || !groupShown(actG.gid)) {
    return { kind:'choose-group', text:actG ? 'Medication off · Tap to choose a medication' : 'Tap to choose a medication' };
  }
  if (actG.type === 'tally') {
    return { kind: 'tally-marker', g: actG,
      text: 'Tap to add a new marker to ' + nameOf(actG) + ' — no event is recorded' };
  }
  if (isCircuit(actG)) {
    if (actG.loop === 'complete') return { kind: 'circuit-done', g: actG, text: circuitDoneText(actG) };
    if (circuitPlacing(actG)) {
      return { kind: 'circuit-place', g: actG,
        text: 'Adding markers to ' + nameOf(actG) + ' · Tap a marker to finish layout' };
    }
    /* IT SAID "is complete" HERE, meaning its LAY-OUT is finished - and the loop state now
       uses complete to mean the run has ended and takes no more work. One word, two opposite
       invitations, on the same line of the same screen. This one says what it means. */
    return { kind: 'circuit-extend', g: actG,
      text: nameOf(actG) + ' is laid out — tap to add more markers to it' };
  }
  if (actG.trackSite===false) {
    if(state.events.some(v=>v.gid===actG.gid && v.pendingLocation))
      return {kind:'series-place',g:actG,text:'Sites off · Tap to place a previously recorded site'};
    return {kind:'choose-group',text:'Sites off · Tap to choose another medication'};
  }
  if (actG && state.events.some(v => v.gid === actG.gid && v.pendingLocation)) {
    return { kind: 'series-place', g: actG, text: countdownDone(actG)
      ? 'Tap to place a completed step'
      : 'Tap to place a completed record or record a new activity' };
  }
  if (actG?.quantity) {
    if (countdownDone(actG)) return { kind:'series-place', g:actG, text:'Tap to reuse the oldest site and record an event' };
    return { kind:'series-place', g:actG, text:needsQuantityPrompt(actG, null)
      ? 'Tap to place a site and enter an amount'
      : 'Tap to place a site and record ' + quantityText(quantityOf(actG, null)) };
  }
  return { kind: 'series-place', g: actG, text: 'Tap to record a site' };
}

/* WHAT A FINISHED RING SAYS, in one place because it is said in three: the intent line before
   the tap, and a toast on each of the two doors that refuse one. A refusal has to carry its
   own way out or it is a dead end, and Hu named two - more loops, or a new group. */
function circuitDoneText(g) {
  const n = g.loopsDone || 0;
  return (g.name || 'This circuit') + ' is complete \u2014 ' + n + ' loop' + (n === 1 ? '' : 's')
    + ' run. Raise its loops on the medication page, or start a new medication, to carry on';
}

/* the display itself. Always on screen - it is not a hint or a toast. */
let hoverMarkerId = null;

function renderClickIntent() {
  const el = $('click-intent-text');
  if (!el) return;
  el.textContent = clickIntent(hoverMarkerId).text;
}

/* the MARKER's own group decides, whatever group is active. Stage 2 adds the circuit cases:
   running -> record an event and advance the ring; placing -> offer to close the circuit. */
function clickOnMarker(id, evt) {
  const te = byId(id);
  if (!te || !groupShown(te.gid)) return;
  /* activeId is declared "the marker last touched or changed" and clickOnMarker was not one of
     setActive's callers - so the ring moved when you PLACED, duplicated, or opened a marker's
     page or menu, and not when you touched one on the map. The most ordinary gesture there is
     was the one that did not count as touching. Set before the branches below, because a tally
     tap and a circuit tap both return early and both are still taps. */
  setActive(id);
  const intent = clickIntent(id);
  if (intent.kind === 'close-circuit') { offerCloseCircuit(intent.g); return; }
    const tg = te && groupOf(te);
    // G1: touching a marker makes its group the selected one, so you can touch a marker
    // and then tap elsewhere to place another in the same group
    if (tg && state.settings.activeGid !== tg.gid) { state.settings.activeGid = tg.gid; save(); renderGroupBar(); }
    if (tg && tg.type === 'tally') {                       // IDEA-31: a tap IS the count
      /* addEvent REFUSES at the cap and says so, and tallyAdd hands that refusal straight back as
         null - which was thrown away here, so the very next line reported the tap as recorded and
         overwrote the refusal that had just been shown. A door that can say no has to be listened
         to. */
      recordTiming.map(tg,te,choice=>{
        const commit = beginMapActivity(tg);
        if (!addEvent(te,choice) || !commit()) { renderStage(); renderLadder(); return; }
        renderStage(); renderLadder(); renderSchedBanner();
        flashMarker(te.id);
        const gT = groupOf(te);
        toastU('+' + tallyAmountOf(te) + ' \u2014 ' + groupToday(gT) + ' ' + tallyUnit(gT) + ' today');
      });
      return;
    }
    /* a marker in a RUNNING circuit: clicking it IS the record - FEAT-36 ruled the buried
       apply button deleted, because one action had two doors and nobody found the second. */
    if (intent.kind === 'circuit-done') { toast(circuitDoneText(intent.g)); return; }
    if (intent.kind === 'circuit-event') { recordCircuitEvent(intent.g, te, true); return; }
    if (intent.kind === 'circuit-offorder') { offerOffOrderCircuit(intent.g, te, intent.next); return; }
    // G1: a press on an open-series marker opens the popup. The action menu moved to long-press
    // and right-click, which is where you put it.
    openPlacePop(id);
    return;
}

/* EMPTY SPACE: the ACTIVE group decides, because this is where a NEW marker goes. Stage 2 adds
   the circuit cases: placing -> a marker with no events; running -> offer to extend. */
function clickOnSpace(evt) {
  if (measure.mode !== 'off' || replay.on) return; // tools borrow the stage; no accidental markers
  // E3: with a tally group selected, tapping the body places NOTHING - a tally marker is
  // placed once, from its group card, and after that you tap the MARKER to count
  const activeG = state.settings.activeGid && groupById(state.settings.activeGid);
  if (!activeG || !groupShown(activeG.gid)) { openBodyGroupPicker(); return; }
  if (tallyPlacing && activeG && activeG.gid === tallyPlacing) {
    tallyPlacing = null;                 // E3: placed once, from the card, then never again
    placeTallyHere(activeG, evt);
    return;
  }
  if (activeG && activeG.type === 'tally') {
    /* Hu's A4 ruling: a body tap ALWAYS adds a new marker for the active group. A tally marker
       is a new VALUE INPUT and creates no event - pressing an EXISTING one is what makes an
       event. So a group can hold a 50ml marker and a 200ml marker, and which one you press is
       the choice. The old placed-once rule is gone with this. */
    tallyPlacing = null;
    placeTallyHere(activeG, evt);
    return;
  }
  /* the same answer the feedback line is showing, so the two cannot drift apart */
  const si = clickIntent(null);
  if (si.kind === 'choose-group') { openBodyGroupPicker(); return; }
  if (si.kind === 'circuit-done') { toast(circuitDoneText(si.g)); return; }
  if (si.kind === 'circuit-place') { placeIntoCircuit(si.g, evt); return; }
  if (si.kind === 'circuit-extend') { offerExtendCircuit(si.g); return; }
  const pt = toScene(evt);
  if (pt) {
    if (!offerMapPlacement(activeG, pt) && activeG.trackSite!==false) addEntry(pt.x, pt.y,{manualTap:true});
  }
  // FEAT-23 widened the canvas well past the figure box; a clean tap out there must not
  // die silently or the map looks broken
  else toast('Tap on the body \u2014 or just beside it \u2014 to record a spot');
}

/* the line follows the pointer where there is one. On touch there is no hover, so it shows the
   empty-space intent until a tap happens - which is the right answer for a finger. */
stage.addEventListener('pointermove', evt => {
  if (evt.pointerType === 'touch' || press) return;
  const over = markerNear(evt);
  if (over !== hoverMarkerId) { hoverMarkerId = over; renderClickIntent(); }
});

stage.addEventListener('pointerleave', () => {
  if (hoverMarkerId !== null) { hoverMarkerId = null; renderClickIntent(); }
});

stage.addEventListener('pointercancel', evt => {
  const p = press;
  finishPointer(evt);
  if (p && p.id === evt.pointerId) {
    clearTimeout(p.timer);
    press = null;
    /* BUG-48: a nudge mutates e.x/e.y live and repaints without saving, so a cancelled one -
       an incoming call, palm rejection, the browser claiming the gesture - stayed on screen
       unsaved and silently reverted on the next load. The pointerup path already saves it;
       this is the same move, ended a different way. */
    if (p.panning || p.nudging) save();
  }
});

stage.addEventListener('contextmenu', evt => {
  evt.preventDefault();
  // with pointer capture active, a touch-generated contextmenu targets the stage itself —
  // the pressed marker id from pointerdown is the reliable source
  const held = press ? press.markerId : null;
  if (press) { clearTimeout(press.timer); press = null; }
  // DEBT-01: this is the THIRD route to the action menu, and guarding only the other two left
  // Archive and Delete fully live during a replay - by right-click, and by the contextmenu a
  // touch engine fires for the very long press the timer had just refused
  if (replay.on) return;
  const id = markerNear(evt) || held;
  if (id) openMenu(id, evt.clientX, evt.clientY);   // G1: right-click opens the menu too
});

stage.addEventListener('wheel', evt => {
  evt.preventDefault();
  const p = toStagePoint(evt);
  if (!p) return;
  zoomAt(viewOf(side).s * (evt.deltaY < 0 ? 1.15 : 1 / 1.15), p.x, p.y);
  save();
}, { passive: false });

function placeMoving(evt) {
  const e = byId(movingId);
  const pt = toScene(evt);
  // a miss on the widened canvas keeps the move alive — cancelling silently here made the
  // user's corrective second tap record a brand-new marker instead of moving this one
  if (e && !pt) { toast('That was off the body \u2014 tap on the figure, or press Cancel'); return; }
  if (e && pt) {
    e.x = round2(pt.x); e.y = round2(pt.y); e.side = side;
    save();
    toastU('Marker moved');
  }
  cancelMove(false);
  renderAll();
}

window.addEventListener('jabbity:view', ({detail}) => {
  if (pendingPlacement && detail.to !== 'body') cancelMove(false);
});
window.addEventListener('jabbity:saved', () => {
  if (pendingPlacement && pendingRecord(pendingPlacement)?.gid !== state.settings.activeGid) cancelMove(false);
});

function cancelMove(rerender) {
  pendingPlacement = null;
  movingId = null;
  $('move-banner').hidden = true;
  stage.classList.remove('moving');
  if (rerender) renderAll();
}

function beginPlacing(id) {
  const e = byId(id);
  if (!e) return;
  pendingPlacement = null;
  movingId = id;
  $('move-banner-text').textContent = 'Tap the spot for this entry';
  $('move-banner').hidden = false;
  stage.classList.add('moving');
  setDrawer(false);
  showView('body');
}

document.addEventListener('pointerdown', evt => {
  /* "the user can cancel the pop up or click anywhere else on the screen to cancel" */
  const tvp = $('tally-value-pop');
  if (!tvp.hidden && !tvp.contains(evt.target)) {
    closeTallyValuePop(false);
    /* THIS TAP IS SPENT. This listener is CAPTURE-registered (see the `}, true);` that closes
       it), so it runs before anything at the target - and the marker page's backdrop handler
       used to decide whether the tap was the popup's by reading `.hidden`, which this line had
       already set. It read its own consequence and always fell through. The mark travels with
       the gesture instead, so the two handlers cannot disagree about who took it. */
    evt.__valuePopAte = true;
  }
  const pp = $('place-pop');
  if (!pp.hidden && !pp.contains(evt.target)) {
    const gA = state.settings.activeGid && groupById(state.settings.activeGid);
    closePlacePop();
    /* G3, as you specified it: for a SERIES group the dismissing tap also places the next
       marker - one gesture, not two. For a tally it only closes. The old guard swallowed the
       tap entirely, and it leaked: armed on a dismissal away from the map it stayed armed,
       and a mouse always reuses pointer id 1, so it later ate a real tap. It is now armed
       only for the tally case AND only when the tap was actually on the stage. */
    const onStage = stage.contains(evt.target);
    if ((!gA || gA.type === 'tally') && onStage && !evt.target.closest('.marker')) {
      menuDismissId = evt.pointerId;
    }
  }
  if (!menu.hidden && !menu.contains(evt.target) && !evt.target.closest('.marker')) {
    closeMenu();
    // the dismissing tap must not arm a stage press (it would record a spot), but the
    // stage still has to SEE it, or a pinch starting here would be miscounted as a tap
    menuDismissId = evt.pointerId;
  }
}, true);

document.addEventListener('keydown', evt => {
  if (evt.key !== 'Escape') return;
  /* the A41 deferral to the keyboard crosshair stood here and went with the keyboard system
     (2.189.0): with no crosshair to arm, this chain is the innermost Escape again */
  /* AND NOT THROUGH A COVER. `inert` stops a pointer and a tab; it does not stop a key, so
     a single press reached past a lock screen into whatever was open behind it. The lock has
     its own way out - the passcode. */
  if (appLocked) return;
  /* A16: the walkthrough is an overlay like any other and Escape had no way to dismiss it. */
  if (!$('confirm-overlay').hidden) { settleConfirm(false); return; }
  if (!$('wt-overlay').hidden) { closeWalkthrough(); return; }
  if (window.bodyGroupPickerOpen?.()) { closeChooser(); return; }
  if (!$('filter-panel').hidden) { closeFilterPanel(); return; }
  if (!$('tally-value-pop').hidden) { closeTallyValuePop(false); return; }
  if (!$('place-pop').hidden) { closePlacePop(); return; }
  if (chooserEl) closeChooser();
  else if (!$('modal-overlay').hidden) dismissModal();
  else if (!menu.hidden) closeMenu();
  /* the sheet held a slot in this chain. Its replacement is the chip menu, and `menu` has
     its own branch above - so the chain loses a limb and gains nothing, which is what leaves
     the order below it undisturbed. */
  else if (movingId || pendingPlacement) cancelMove(true);
  /* the armed tally placement never had a cancel - Escape is it (the banner comes down too) */
  else if (tallyPlacing) { tallyPlacing = null; cancelMove(true); }
  else if (placingActiveGroup()) cancelRotationLayout(placingActiveGroup());
  else if (drawerOpen) setDrawer(false);
});

/* ---------- AND THE TWO THE SWEEP CAUGHT ----------
   The loop registering the pointer endings on the document - so a gesture that finishes away from
   the stage still finishes and the live-pointer map does not leak - and the Cancel button on the
   move bar.

   THE SWEEP FOUND THESE MINUTES AFTER C30 LANDED, which is the whole argument for running it after
   every batch instead of when it occurs to me. Six modules have now been split from their own
   controls, and every one before this was caught late.

   THE POINTER-ENDING LOOP MATTERS MORE THAN ITS THREE LINES SUGGEST: pointers is what the pinch
   branch counts, so a pointer that went up outside the stage and was never deleted would leave the
   map believing two fingers are still down. */

/* last-resort bookkeeping: if a pointer's up/cancel never reaches the stage (capture lost,
   released outside), drop it here so the pinch counter cannot drift out of step */
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, evt => {
    if (!pointers.has(evt.pointerId)) return;
    pointers.delete(evt.pointerId);
    if (pinch && pointers.size < 2) { pinch = null; save(); }
    if (press && press.id === evt.pointerId) {
      const changed = press.nudging || press.panning;
      clearTimeout(press.timer); press = null;
      if (changed) save();
    }
  });
}

/* ---------- global dismissal ---------- */
$('move-cancel').addEventListener('click', () => cancelMove(true));
