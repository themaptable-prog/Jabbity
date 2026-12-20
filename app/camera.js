/* ---------- THE CAMERA ----------
   Where the body map is looked at from: the viewBox for each side, the zoom and its bounds, the
   saved zoom views, the fit of the frame to its element, and the two conversions between a point
   on the screen and a point in the scene.

   THIS IS WHERE JS IS ALLOWED TO MEASURE, and it is the only place. THE LAW says no element's
   LAYOUT may depend on a JS-measured number; fitStage measures the element to compute a viewBox,
   which is the camera-and-pointer exception the law names, and it publishes nothing. Nothing here
   writes a CSS variable and nothing downstream lays anything out from these numbers.

   IT TOOK ITS ELEMENTS AND ITS CONSTANTS WITH IT, and that was measured both ways. The twenty-one
   functions alone reach out to TEN names in the shell. Adding the five that are plainly the
   camera's own - the stage and scene elements it drives, lastZoomView which is the picker's
   memory, and the two frame paddings - takes that to FIVE while what reaches in goes from 13 to
   17. Adding code and removing crossings is the same signal that merged the marker model in C11.

   THE FIVE THAT REMAIN ARE NOT THE CAMERA'S. renderStage draws what the camera looks at, side
   says which way the body is facing, and measure, renderMeasure and sizing are the measuring tool
   that borrows the same coordinates. They stay until the body map itself moves.

   IT LOADS EARLY - straight after the marker model - and that is worth stating because it holds
   two elements read at load: `const stage = $('stage')`. Only app/dom.js is needed for that, and
   it loads first. Everything else this file touches, it touches when a gesture happens. Loading
   early also means app/ladder.js and app/reports.js, which both ask the camera for the viewBox,
   are reading backwards into a file that has already run. */
'use strict';

const LABEL_GAP = 16;         // head-top to the read-out's baseline, in stage units

/* FEAT-37. The camera's world is the DRAWN figure plus the room the page needs around it:
   headroom for the height read-out that rides above the head, and air under the feet so the
   resize handles have somewhere to travel. Both are 0 in this stage - the frame is exactly the
   old box - so fitStage and clampView can be moved onto one definition with nothing changing on
   screen. Stage 1 gives them their real values and the camera follows on its own. */
const FRAME_PAD_TOP = 56, FRAME_PAD_BOTTOM = 20;

/* ---------- THE GOLDEN SET (REF-33): the circuit state machine ---------- */
let lastZoomView = null;   // what the picker keeps showing once the camera moves off a view

const stage = $('stage');

const scene = $('scene');

/* FEAT-37 */
$('zoom-view').addEventListener('change', () => {
  const vid = $('zoom-view').value;
  lastZoomView = vid;
  applyZoomView(vid);
  state.settings.zoomView = vid;              // and it becomes what Reset returns to
  save();
});

$('zoom-view-reset').addEventListener('click', () => {
  const vid = $('zoom-view').value;
  if (resetZoomView(vid)) toast('“' + (zoomViewDefault(vid) || {}).label + '” is back to its default');
});

$('zoom-view-save').addEventListener('click', evt => {
  /* Save as… - the four savable views, so the camera you are looking at goes where you choose.
     "full" is absent on purpose: it is the computed fit, and a fit is derived from the frame
     rather than remembered. */
  menu.textContent = '';
  const head = document.createElement('div');
  head.className = 'menu-head';
  head.textContent = 'Save this view as';
  menu.appendChild(head);
  for (const z of state.settings.zoomViews || []) {
    if (z.vid === 'full') continue;
    menu.appendChild(menuButton(z.label, () => {
      closeMenu();
      if (saveZoomView(z.vid)) toast('Saved this position as “' + z.label + '”');
    }));
  }
  const r = evt && evt.currentTarget && evt.currentTarget.getBoundingClientRect
    ? evt.currentTarget.getBoundingClientRect() : null;
  placeMenu(r ? r.left : 40, r ? r.bottom + 4 : 80);
});

/* ---------- FEAT-09: zoom + pan, saved per side ---------- */
const viewOf = s => state.settings.view[s] || (state.settings.view[s] = defaultView());

function clampView(v) {
  const vb = stage.viewBox.baseVal;
  v.s = clamp(v.s, ZOOM_MIN, ZOOM_MAX);
  // two rules. The scaled WINDOW must cover the frame (nothing beyond the canvas shows,
  // and at fit zoom the view is pinned). And the FIGURE must never leave the frame
  // entirely — the widened window made that reachable at high zoom, and a blank stage
  // that persists across a reopen looks like lost data. KEEP shrinks to the frame's own
  // span so deep zoom into one body part stays allowed.
  const keepX = Math.min(CAM_KEEP, vb.width / v.s);
  const keepY = Math.min(CAM_KEEP, vb.height / v.s);
  /* BUG-52: the span you may pan across is the DRAWN figure's, not the reference box's.
     Hu 2026-08-13: and it is now the FRAME's, so the headroom the read-out lives in is
     reachable rather than clamped away the moment you pan up to it. */
  const frC = figureFrame();             // FEAT-37: the same box fitStage fitted
  const spanX = frC.w;
  const spanY = frC.h;
  /* FEAT-37: below the fit the scaled window is SMALLER than the frame, so "the window must
     cover the frame" inverts - its lower bound climbs above its upper one and clamp() would pin
     the view into a corner. Under s=1 only the keep-it-reachable rule applies. */
  if (v.s < 1) {
    /* below the fit the scaled frame is SMALLER than the window, so the rule is simply that it
       stays inside it. Note the order: lower bound puts the frame's left edge at the window's
       left, upper bound puts its right edge at the window's right. Written the other way round
       the bounds invert and clamp() pins every pan to one coordinate. */
    v.tx = clamp(v.tx, vb.x - v.s * frC.x, vb.x + vb.width - v.s * (frC.x + spanX));
    v.ty = clamp(v.ty, vb.y - v.s * frC.y, vb.y + vb.height - v.s * (frC.y + spanY));
    return v;
  }
  /* THE COVER RULE IS GONE, deliberately, and this is a contract change worth stating.
     It used to demand that the scaled window cover the frame - "nothing beyond the canvas shows,
     and at fit zoom the view is pinned". That is exactly what stopped Hu moving the body near the
     edge of its view: at 100% it pinned the pan to zero, and while zoomed it stopped once half the
     figure still showed, whatever CAM_KEEP said. Empty canvas at the edge is now allowed, because
     reaching the edge is the point. The keep rule alone governs at every zoom from the fit up, so
     the figure can always be pushed until only CAM_KEEP units of it remain - never none. */
  v.tx = clamp(v.tx, vb.x - v.s * (spanX + frC.x - keepX), vb.x + vb.width - v.s * (frC.x + keepX));
  v.ty = clamp(v.ty, vb.y - v.s * (spanY + frC.y - keepY), vb.y + vb.height - v.s * (frC.y + keepY));
  return v;
}

/* FEAT-30: height and width as scale factors. Height is anchored at the FEET so growing the
   figure raises its head rather than sinking it, and width expands from the centre line. */
function bodyScale() {
  const st = state.settings;
  const cm = clamp(Number.isFinite(st.bodyCm) ? st.bodyCm : BODY_CM_REF, BODY_CM_MIN, BODY_CM_MAX);
  const w = clamp(Number.isFinite(st.bodyW) ? st.bodyW : 1, BODY_W_MIN, BODY_W_MAX);
  return { bh: cm / BODY_CM_REF, bw: w, cm };
}

/* FEAT-37: ONE definition of what the camera is looking at. fitStage and clampView each derived
   this box for themselves and could drift apart - BUG-52 was one half of them being wrong. The
   figure is anchored at the feet (applyView scales about y=FIG_H), so the drawn body occupies
   y = [FIG_H - FIG_H*bh, FIG_H]; the frame is that, padded. */
function figureFrame() {
  const b = bodyScale();
  const w = FIG_W * (b.bw || 1), h = FIG_H * (b.bh || 1);
  const figX = FIG_W / 2 - w / 2, figY = FIG_H - h;
  return {
    figX, figY, figW: w, figH: h,
    x: figX, y: figY - FRAME_PAD_TOP,
    w, h: h + FRAME_PAD_TOP + FRAME_PAD_BOTTOM
  };
}

function heightText() {
  const cm = bodyScale().cm;
  const inches = Math.round(cm / 2.54);
  return cm + ' cm / ' + Math.floor(inches / 12) + '\u2032' + (inches % 12) + '\u2033';
}

function applyView() {
  const v = clampView(viewOf(side));
  const b = bodyScale();
  /* the body size sits INSIDE the view transform, so the markers ride with the figure - a
     marker keeps the marker on the body it was placed on, whatever size the figure is */
  scene.setAttribute('transform',
    'translate(' + v.tx + ',' + v.ty + ') scale(' + v.s + ')' +
    ' translate(100,476) scale(' + round2(b.bw) + ',' + round2(b.bh) + ') translate(-100,-476)');
  /* the read-out is its own layer OUTSIDE #scene, so it is never stretched by the scene's
     non-uniform scale(bw,bh) and never painted under the figure. Place it here, where the
     camera is: a fixed LABEL_GAP in stage units above wherever the head currently is, so it
     rides above the head like a hat with air under it whatever the zoom or the body height. */
  const hlab = $('height-label');
  if (hlab) {
    const headY = v.ty + (FIG_H + (FIG_HEAD_Y - FIG_H) * b.bh) * v.s;
    hlab.setAttribute('x', round2(v.tx + (FIG_W / 2) * v.s));
    hlab.setAttribute('y', round2(headY - LABEL_GAP));
  }
  const pct = Math.round(v.s * 100);
  $('zoom-level').textContent = pct + '%';
  renderZoomViews();          // the picker reports where the camera is, so it follows every move
  $('zoom-reset').disabled = v.s === 1 && v.tx === 0 && v.ty === 0;
  /* BUG-76: FEAT-27 says the place popup "must stay clear of its marker, and on screen", and
     repositionPlacePop was called faithfully from the three places where the MARKER moves - a
     nudge, a placement, a resize. Nobody wired it to the places where the CAMERA moves, so a
     wheel, a pinch, a pan or a reset slid the marker out from under its own popup. This is the
     single point all four already go through. It returns at once when the popup is hidden. */
  repositionPlacePop();
}

/* zoom about a fixed point given in stage (pre-transform) coordinates */
function zoomAt(nextScale, px, py) {
  const v = viewOf(side);
  const s0 = v.s;
  const s1 = clamp(nextScale, ZOOM_MIN, ZOOM_MAX);
  if (s1 === s0) return;
  v.tx = px - (px - v.tx) * (s1 / s0);
  v.ty = py - (py - v.ty) * (s1 / s0);
  v.s = s1;
  clampView(v);
  applyView();
  renderStage(); // marker counter-scale depends on v.s
}

/* FEAT-37. Hu spotted that a "view on load" would be pointless: the app restores the last view
   per side on every launch, so it would be overwritten every time but the first. So the chosen
   view is what RESET goes to instead - a control used many times a day rather than once ever -
   and load still restores where you were. */
/* FEAT-37: the picker doubles as an indicator - it names the view you are ON, and reads Custom
   the moment you pan or zoom off one, so the list is a place you ARE and not only a place to go. */
function renderZoomViews() {
  const sel = $('zoom-view');
  if (!sel) return;
  /* Hu: no "Custom". Nothing can be added to this list, so a name for "not one of these" only
     ever meant a row you could not use. It keeps showing the last view chosen instead. */
  const cur = currentZoomView();
  const want = cur || lastZoomView || (state.settings.zoomView || 'full');
  sel.textContent = '';
  for (const z of state.settings.zoomViews || []) {
    const o = document.createElement('option');
    o.value = z.vid; o.textContent = z.label;
    sel.appendChild(o);
  }
  sel.value = want;
  const saveBtn = $('zoom-view-save');
  /* Hu: Save went grey the moment the camera changed - which is exactly when there is something
     worth saving. The rule was backwards. It is enabled whenever a savable view EXISTS, and it
     asks which one to write to, because the dropdown cannot double as the target: selecting a
     name there MOVES the camera there, which would throw away the position being saved. */
  if (saveBtn) saveBtn.disabled = !(state.settings.zoomViews || []).some(z => z.vid !== 'full');
  /* Hu, item 7: an icon appears beside the selector only when the view showing has been saved over
     its default, and takes it back. It is absent rather than greyed, because a control that is
     always there and usually dead teaches you to stop looking at it. */
  const rb = $('zoom-view-reset');
  if (rb) {
    setHidden(rb, !zoomViewChanged(sel.value));
    /* the label comes from the RECORD, not from the option element - the view is the thing that has
       a name, and reading it off the DOM made this depend on a select being fully built */
    const shown = (state.settings.zoomViews || []).find(z => z.vid === sel.value);
    rb.title = 'Put “' + ((shown && shown.label) || 'this view') + '” back to its default';
  }
}

/* HAS THIS VIEW BEEN SAVED OVER? A zoom view is one of five shipped positions, and saving writes
   the camera into it - so unlike a name the user invented, there is always a default to go back to.
   'full' is the computed fit rather than a stored position, so it can never differ from itself. */
function zoomViewDefault(vid) { return defaultZoomViews().find(z => z.vid === vid) || null; }

function zoomViewChanged(vid) {
  const d = zoomViewDefault(vid);
  const z = (state.settings.zoomViews || []).find(x => x.vid === vid);
  if (!d || !z || vid === 'full') return false;
  const same = (a, b) => (a === null && b === null) || Math.abs((a || 0) - (b || 0)) < 0.005;
  return !(same(z.zoom, d.zoom) && same(z.cx, d.cx) && same(z.cy, d.cy));
}

/* put it back, and go there - restoring a position you cannot see is a change with no feedback */
function resetZoomView(vid) {
  const d = zoomViewDefault(vid);
  const z = (state.settings.zoomViews || []).find(x => x.vid === vid);
  if (!d || !z) return false;
  z.zoom = d.zoom; z.cx = d.cx; z.cy = d.cy;
  save(); applyZoomView(vid); renderZoomViews();
  return true;
}

function resetView() {
  applyZoomView(state.settings.zoomView || 'full');
}

function zoomViewById(vid) {
  return (state.settings.zoomViews || []).find(z => z.vid === vid) || null;
}

/* the figure-space point currently at the centre of the window, and its inverse. Figure space,
   not stage space, so a saved view still means the same part of the body after a resize. */
function cameraCentre() {
  const v = viewOf(side), b = bodyScale(), vb = stage.viewBox.baseVal;
  const bx = (vb.x + vb.width / 2 - v.tx) / v.s;      // body space
  const by = (vb.y + vb.height / 2 - v.ty) / v.s;
  return {
    zoom: v.s,
    cx: 100 + (bx - 100) / (b.bw || 1),               // undo the body scale -> figure space
    cy: FIG_H + (by - FIG_H) / (b.bh || 1)
  };
}

function applyZoomView(vid) {
  const zv = zoomViewById(vid);
  if (!zv) return false;
  if (zv.zoom === null || zv.zoom === undefined || zv.cx === null || zv.cy === null) {
    state.settings.view[side] = defaultView();        // "full" is the fit, computed not stored
  } else {
    const v = viewOf(side), b = bodyScale(), vb = stage.viewBox.baseVal;
    const s2 = clamp(zv.zoom, ZOOM_MIN, ZOOM_MAX);
    const bx = 100 + (zv.cx - 100) * (b.bw || 1);     // figure space -> body space
    const by = FIG_H + (zv.cy - FIG_H) * (b.bh || 1);
    v.s = s2;
    v.tx = vb.x + vb.width / 2 - bx * s2;
    v.ty = vb.y + vb.height / 2 - by * s2;
  }
  clampView(viewOf(side));
  save(); applyView(); renderStage(); renderZoomViews();
  return true;
}

/* save wherever the camera is into a named view. "full" is deliberately not savable - it means
   the fit, and a fit is computed from the frame, not remembered. */
function saveZoomView(vid) {
  const zv = zoomViewById(vid);
  if (!zv || zv.vid === 'full') return false;
  const c = cameraCentre();
  zv.zoom = round2(c.zoom); zv.cx = round2(c.cx); zv.cy = round2(c.cy);
  save(); renderZoomViews();
  return true;
}

/* which named view the camera is sitting on, or null for anywhere else */
function currentZoomView() {
  const v = viewOf(side);
  if (v.s === 1 && v.tx === 0 && v.ty === 0) return 'full';
  const c = cameraCentre();
  for (const z of state.settings.zoomViews || []) {
    if (z.zoom === null || z.cx === null) continue;
    if (Math.abs(z.zoom - c.zoom) < 0.02 && Math.abs(z.cx - c.cx) < 1.5 && Math.abs(z.cy - c.cy) < 1.5) return z.vid;
  }
  return null;
}

/* FEAT-23: the render area is the whole box the page gives the stage. The element fills
   the full available width; this fits the camera window to its real shape - the whole
   figure box contained and centred, the surplus axis extended - so the extra space is
   live canvas that renders, pans and zooms instead of sitting as dead page margin. */
function fitStage() {
  const r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return;     // a hidden view measures 0: keep the last window
  /* BUG-52: the DRAWN figure is not the reference box. applyView anchors the scale at the feet
     (translate(100,476) scale(bw,bh) translate(-100,-476)), so the body occupies
     y = [476 - 476*bh, 476] and x = [100 - 100*bw, 100 + 100*bw]. Fitting the window to the
     constants instead left a tall figure's head outside it with no pan or zoom able to reach. */
  /* Hu 2026-08-13: do NOT refit while a resize handle is being dragged. The frame is derived
     from the body size, so refitting mid-drag would move the camera the handle is measured
     against and the handle would run away from the finger. setSizing(false) refits once at the end. */
  if (sizing) return;
  const fr = figureFrame();              // FEAT-37: one definition, shared with clampView
  const cw = fr.w;
  const ch = fr.h;
  const cx0 = fr.x;
  const cy0 = fr.y;
  let w = cw, h = ch;
  if (r.width / r.height > cw / ch) w = round2(ch * r.width / r.height);
  else h = round2(cw * r.height / r.width);
  stage.setAttribute('viewBox',
    round2(cx0 + (cw - w) / 2) + ' ' + round2(cy0 + (ch - h) / 2) + ' ' + w + ' ' + h);
  // a shrinking window must not strand the measure widget beyond its own edge, where no
  // pan can ever reach it again — pull it back inside
  if (measure.mode !== 'off') {
    /* BUG-54: clamp to the window this function just WROTE, not to the constants. Since BUG-52
       the window is anchored on the drawn figure (cx0/cy0, cw/ch), so measuring the clamp from
       FIG_W/FIG_H put its edges somewhere the camera no longer was on any resized figure.
       Still deliberately conservative: it ignores pan and zoom, so it only guarantees the
       widget is inside the FIT window, never that it is inside the current view. */
    const nx = clamp(measure.cx, cx0 + (cw - w) / 2, cx0 + (cw - w) / 2 + w);
    const ny = clamp(measure.cy, cy0 + (ch - h) / 2, cy0 + (ch - h) / 2 + h);
    if (nx !== measure.cx || ny !== measure.cy) { measure.cx = nx; measure.cy = ny; renderMeasure(); }
  }
  applyView();                           // the pan bounds follow the window
}

/* a client point in stage (pre-scene-transform) coordinates */
/* THE TWO SPACES, named. Getting these the wrong way round is BUG-45's shape and BUG-54's.
   toStagePoint: the ROOT svg's space, which carries the fit and nothing else. zoomAt takes its
   anchor in this space, so the pinch midpoint and the wheel point are right to use it.
   toScenePoint: the space #scene's own children are drawn in - figure units AFTER pan, user
   zoom and the body scale. Anything DRAWN inside #scene must be dragged through this one. */
function toStagePoint(evt) {
  const ctm = stage.getScreenCTM();
  if (!ctm) return null;
  return new DOMPoint(evt.clientX, evt.clientY).matrixTransform(ctm.inverse());
}

function toScenePoint(evt) {
  const ctm = scene.getScreenCTM();
  if (!ctm) return null;
  return new DOMPoint(evt.clientX, evt.clientY).matrixTransform(ctm.inverse());
}

/* a client point as a percentage of the figure, or null when outside it */
function toScene(evt) {
  const ctm = scene.getScreenCTM();
  if (!ctm) return null;
  const p = new DOMPoint(evt.clientX, evt.clientY).matrixTransform(ctm.inverse());
  const x = p.x / FIG_W * 100;
  const y = p.y / FIG_H * 100;
  // outside the figure box (the widened render area, or panned past an edge): ignore, never
  // snap - a marker recorded a body-width away from the body would mean nothing
  if (x < -0.5 || x > 100.5 || y < -0.5 || y > 100.5) return null;
  return { x: clamp(x, 0, 100), y: clamp(y, 0, 100) };
}

$('zoom-in').addEventListener('click', () => { const vb = stage.viewBox.baseVal; zoomAt(viewOf(side).s * 1.4, vb.x + vb.width / 2, vb.y + vb.height / 2); save(); });

$('zoom-out').addEventListener('click', () => { const vb = stage.viewBox.baseVal; zoomAt(viewOf(side).s / 1.4, vb.x + vb.width / 2, vb.y + vb.height / 2); save(); });

$('zoom-reset').addEventListener('click', resetView);

/* ---------- AND WHICH MARKER IS UNDER THE POINTER ----------
   The hit test: a client point, converted through the camera, against every drawn marker's centre
   and radius - nearest wins, within its own drawn size.

   THIS FILE'S HEADER ALREADY CLAIMED IT. It says this is where JS may measure, for the camera AND
   for pointer input, and until now only the camera half was here. markerNear is the pointer half:
   it calls toScene and viewOf from this file, and it exists so that a tap knows what it landed on.

   IT WAS FILED UNDER THE MARKER CARD'S BANNER and then under PASS H, and C22 declined to take it
   with the modal for the right reason - all three of its callers are gesture code. Gesture code is
   not the modal's, and it is not this file's either; what IS this file's is the conversion the
   gesture needs. The callers stay in the shell until the gestures move. */

/* IDEA-04: a tap that misses every marker but lands within the slop radius (screen px,
   a setting) is treated as a tap on the nearest one, instead of silently logging a marker. */
/* THE GESTURE PATH, and the one the ruling was made for. This runs on every pointermove of a
   nudge and pays for mapEntries itself, plus a resolveLook per drawn marker in `solid` - so
   without an index of its own it walked the whole record list once per marker per MOVE, on top
   of the renderStage the same move triggers. */
function markerNear(evt) {
  const hit = evt.target && evt.target.closest ? evt.target.closest('.marker') : null;
  if (hit) return hit.dataset.id;
  const slop = state.settings.tapSlop;
  if (!slop) return null;
  const ix = eventIndex();
  /* BUG-51/53: measure from the marker's own DISC, never from its <g> bounding box - that box
     grows with the label, the date line, a tally count and every ring. Only markers the map is
     actually drawing can be caught, which is mapEntries by definition. */
  const pt = toScene(evt);
  if (!pt) return null;
  let k = 0;
  try { const ctm = $('markers').getScreenCTM(); k = ctm ? ctm.a : 0; } catch (err) { k = 0; }
  if (!k) return null;                     // no layout yet: refuse rather than guess
  const inv = 1 / viewOf(side).s;          // BUG-69: the counter-scale the discs are drawn in
  let best = null, bestD = Infinity;
  for (const row of mapEntries(ix)) {
    const e = row.e;
    if (e.side !== side || e.x === null) continue;
    /* RESOLVED ONCE FOR BOTH QUESTIONS. A `solid` helper resolved the look to ask about fade and
       then sizeOf resolved it AGAIN for the radius, one line apart - the same duplicate mapEntries
       carried. Faded ALL the way out means gone for the proximity path too: without the test the
       CSS pointer-events line is decorative, because this loop runs on geometry, not on style. */
    const f = resolveLook(e, undefined, undefined, undefined, ix);
    if (f && f.fade >= 100) continue;     // faded to nothing: invisible AND out of the way
    const dx = (pt.x - e.x) / 100 * FIG_W;
    const dy = (pt.y - e.y) / 100 * FIG_H;
    /* scene units -> screen pixels, then step in past the disc's own edge.
       BUG-69: the disc is drawn INSIDE the FEAT-10 counter-scale (app.js: the marker <g> is
       scale(inv)), so its radius is inv scene units, not radiusFor() of them. Subtracting the
       un-counter-scaled radius made the catch region reach past the ring by radiusFor*k*(1-inv)
       - nothing at 100%, 10px at 200% - so above 100% zoom the app caught taps outside the
       ring it drew. Same inv the ring's own radius is built from, so the two cannot drift. */
    const d = (Math.hypot(dx, dy) - radiusFor(sizeOf(e, f)) * inv) * k;
    if (d < bestD) { bestD = d; best = e.id; }
  }
  return (best !== null && bestD <= slop) ? best : null;
}

/* ---------- AND THE OBSERVER THAT RE-FITS THE FRAME ----------
   Whatever changes the box of the stage element, this catches it and fits the camera again.

   IT IS THE CAMERA AND NOT THE SHELL: fitStage is the only thing it calls, and it observes the
   stage element, which lives in this file. app.js carried a note beside it worth keeping - the
   browser chrome floats over the stage now rather than resizing it, so this fires far less than it
   used to, and remains the catcher for whatever still moves the box, after layout. */

/* FEAT-23: the element can change size without a window resize - since the shell rebuild that
   means the interface-scale classes (the zoomed box changes CSS-px size) and little else: the
   chrome floats over the stage now instead of resizing it, so this observer fires far less
   than it used to and remains the catcher for whatever still moves the box, after layout. */
function observeStage() {
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fitStage()).observe(stage);
}

/* ---------- AND THE HANDLES THAT RESIZE THE FIGURE ----------
   FEAT-30: drag the body bigger or smaller. The arm positions, the mode flag, and the pointer
   wiring for the handles themselves.

   THEY ARE HERE BECAUSE OF WHAT THEY REACH. Out of everything they touch, three names are this
   file - applyView, fitStage and heightText - and exactly ONE is the shell, renderStage. The
   handles exist to change the figure that fitStage fits, so the fitting and the changing sit
   together rather than shouting across a boundary.

   sizing IS A MODE, NOT A SIZE. While it is on the handles are shown and the stage is being
   dragged by them rather than panned, which is why the gesture layer asks it before deciding what
   a pointer means. */

/* ---------- FEAT-30: resizing the figure ---------- */
let sizing = false;

function setSizing(on) {
  sizing = !!on;
  setHidden($('size-handles'), !sizing);            // BUG-80: SVG - attribute, never .hidden
  $('size-toggle').setAttribute('aria-pressed', String(sizing));
  setHidden($('height-label'), !(sizing || state.settings.showHeight));
  if (sizing || state.settings.showHeight) $('height-label').textContent = heightText();
  /* the frame follows the body size, so refit ONCE when the drag ends rather than during it */
  if (!sizing) { fitStage(); applyView(); renderStage(); }
}

/* One drag per handle. The top one sets HEIGHT and reads out in both units while you move it;
   the right one sets WIDTH, expanding from the centre line. Both are clamped. */
function wireSizeHandle(id, apply) {
  const el = $(id);
  if (!el) return;
  let drag = null;
  el.addEventListener('pointerdown', evt => {
    evt.preventDefault(); evt.stopPropagation();
    const st = state.settings;
    drag = { y: evt.clientY, x: evt.clientX, cm: st.bodyCm, w: st.bodyW };
    try { el.setPointerCapture(evt.pointerId); } catch (err) { /* best effort */ }
  });
  el.addEventListener('pointermove', evt => {
    if (!drag) return;
    apply(drag, evt);
    applyView(); renderStage();
    $('height-label').textContent = heightText();
  });
  const up = () => { if (drag) { drag = null; save(); } };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

/* BUG-56: the handles are DRAWN inside #scene, so a finger crossing N screen pixels crosses
   N/(fit x zoom) scene units - and the model change is that, divided by the lever arm between
   the handle and the anchor the figure scales about. The old code used flat constants: the
   handle outran the finger by whatever the zoom happened to be, and the two handles disagreed
   about which way they missed. The body scale is deliberately NOT in this divisor: these
   handles are what SETS it, so folding it in would make the control's gain depend on its own
   output. The lever arms come from the handles' own geometry in index.html:166-168 - the top
   handle sits at cy=10 above feet at y=476, the right one at cx=190 from a centre line at
   x=100 - so 466 units of travel is one whole reference height, and 90 units doubles the
   width. Those two numbers are the whole conversion; the old 0.35 was a rounded 170/466 and
   the old 0.004 was 2.8x short of 1/90. */
const SIZE_ARM_Y = FIG_H - 10;        // feet-to-top-handle, in figure units

const SIZE_ARM_X = 190 - FIG_W / 2;   // centre-line-to-right-handle

/* ---------- AND THE BUTTON THAT ARMS THEM ----------
   One line: the toolbar toggle that turns the resize mode on and off.

   THE SWEEP CAUGHT IT IN THE SAME PASS THAT MOVED THE HANDLES, as it did for the gesture layer in
   C31 and the group bar in C33. Eight modules have now been split from their own controls; the
   last three were all closed inside the pass that opened them, which is what the routine is for. */

$('size-toggle').addEventListener('click', () => setSizing(!sizing));

/* ---------- AND THE TWO BUTTONS THAT DRIVE IT ----------
   Zoom in and zoom out, each about the centre of what is on screen. They were wired in
   the shell, which made this the ninth module holding a surface while somebody else
   held its controls.

   NOTHING NEW CROSSES A BOUNDARY FOR THEM: this file already reaches every name they
   use - stage, zoomAt, viewOf, side and save - so the move removes the shell's reach
   into the camera and adds nothing back. 1.4 is the step, and it is the same step in
   both directions so that in-then-out returns to where it started. */

$('hb-zin').addEventListener('click', () => { const vb = stage.viewBox.baseVal; zoomAt(viewOf(side).s * 1.4, vb.x + vb.width / 2, vb.y + vb.height / 2); save(); });
$('hb-zout').addEventListener('click', () => { const vb = stage.viewBox.baseVal; zoomAt(viewOf(side).s / 1.4, vb.x + vb.width / 2, vb.y + vb.height / 2); save(); });
