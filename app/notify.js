/* ---------- SAYING SOMETHING, AND ASKING ----------
   The toast, its swipe, and the confirm box. Every surface in the app ends by telling the person
   what just happened, or by asking before it does something it cannot take back.

   THE MOST-CALLED LEAF IN THE FILE: reached in by 54 references across 42 sections, and reaching
   OUT to three names only - `$`, `animSetting` and `undo`, the last two used inside bodies that
   run when a button is pressed rather than when this file loads.

   IT COMES OUT SECOND, AFTER app/dom.js AND BEFORE app.js, and both halves of that are forced.
   Before app.js, because app.js toasts during its own boot when the store cannot be read. After
   dom.js, because the swipe wiring below is an IIFE - it runs the moment this file loads and calls
   `$` on the way. That IIFE is why this module could not simply be placed first. */
'use strict';

/* ---------- toast / confirm ---------- */
let toastTimer = null, swipeTimer = null;

/* BUG-25: whatever the app times in JS has to obey the same setting the stylesheet does, or
   "Animations: off" stops the ring and the pulse and then leaves a toast sliding across the
   screen with a 160ms wait behind it. Every registry entry is governed the same way now. */
function animMs(ms) {
  const a = animSetting();
  return a === 'off' ? 0 : a === 'slow' ? ms * 3 : ms;
}

let clearSwipe = () => {};   // set by wireToastSwipe, used by toast() to drop a stale swipe

/* Your request: a toast can be swiped away. It follows the finger, goes when it is thrown
   far enough or fast enough, and springs back if not - and a swipe never fires the Undo
   button it may be carrying. */
(function wireToastSwipe() {
  const t = $('toast');
  if (!t) return;
  let sw = null;
  t.addEventListener('pointerdown', evt => {
    if (sw || t.hidden || evt.target.closest('.toast-btn') || evt.button !== 0) return;
    sw = { id: evt.pointerId, x: evt.clientX, t0: Date.now(), moved: false };
    try { t.setPointerCapture(evt.pointerId); } catch (err) { /* best effort */ }
  });
  t.addEventListener('pointermove', evt => {
    if (!sw || sw.id !== evt.pointerId) return;
    const dx = evt.clientX - sw.x;
    if (!sw.moved && Math.abs(dx) > 6) sw.moved = true;
    if (!sw.moved) return;
    t.classList.add('swiping');                  // BUG-25: the CSS owns the timing, not this
    t.style.setProperty('--sw', dx + 'px');
    t.style.opacity = String(Math.max(0, 1 - Math.abs(dx) / 220));
  });
  const end = evt => {
    if (!sw || sw.id !== evt.pointerId) return;
    const dx = evt.clientX - sw.x;
    // a flick counts only if it also TRAVELLED: velocity alone dismissed a 15px nudge,
    // because a quick small movement divides by almost no elapsed time
    const fast = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, Date.now() - sw.t0) > 0.5;
    const done = sw.moved && (Math.abs(dx) > 90 || fast);
    sw = null;
    t.classList.remove('swiping');               // the transition takes over from here
    if (done) {
      t.style.setProperty('--sw', (dx > 0 ? 400 : -400) + 'px');
      t.style.opacity = '0';
      const gone = () => { t.hidden = true; clearSwipe(); };
      const wait = animMs(160);
      if (wait) swipeTimer = setTimeout(gone, wait); else gone();   // off means off: no wait to sit through
    } else {
      clearSwipe();
    }
  };
  clearSwipe = () => {
    sw = null;
    clearTimeout(swipeTimer);
    t.style.removeProperty('--sw');
    t.style.opacity = '';
    t.classList.remove('swiping');
  };
  t.addEventListener('pointerup', end);
  for (const type of ['pointercancel','lostpointercapture']) t.addEventListener(type, evt => {
    if (sw && evt.pointerId === sw.id) clearSwipe();
  });
})();

function toast(msg, action) {
  const t = $('toast');
  clearSwipe();                          // a toast that was swiped away starts centred again
  t.textContent = msg;
  t.classList.toggle('has-action', !!action);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-btn';
    b.textContent = action.label;
    b.addEventListener('click', () => { t.hidden = true; action.fn(); });
    t.appendChild(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 6000 : 2000);
}

/* IDEA-03: every change that just made an undo step offers the undo right on its toast */
const toastU = msg => toast(msg, { label: 'Undo', fn: undo });

/* Resolves 'yes' | 'extra' | false. Callers that only care about yes/no can test truthiness. */
let confirmResolve = null, confirmReturn = null;
$('confirm-overlay').addEventListener('keydown', evt => {
  if (evt.key !== 'Tab') return;
  const buttons = [...$('confirm-overlay').querySelectorAll('button:not([hidden])')];
  const step = evt.shiftKey ? -1 : 1;
  const target = (buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length;
  evt.preventDefault();
  buttons[target].focus();
});

function confirmBox(msg, yesLabel, extraLabel) {
  if (confirmResolve) settleConfirm(false); // never abandon a pending confirm mid-flight
  $('confirm-text').textContent = msg;
  const confirmButton = $('confirm-yes');
  confirmButton.textContent = yesLabel || 'Delete';
  const destructive = !yesLabel || /^(delete|erase|remove|replace|reset|clear|discard)/i.test(yesLabel);
  confirmButton.classList.toggle('danger',destructive);
  confirmButton.classList.toggle('primary',!destructive);
  const extra = $('confirm-extra');
  extra.hidden = !extraLabel;
  if (extraLabel) extra.textContent = extraLabel;
  confirmReturn = document.activeElement;
  $('confirm-overlay').hidden = false;
  $('confirm-no').focus({preventScroll:true});
  return new Promise(res => { confirmResolve = res; });
}

function settleConfirm(v) {
  $('confirm-overlay').hidden = true;
  if (confirmReturn?.isConnected) confirmReturn.focus({preventScroll:true});
  confirmReturn = null;
  if (confirmResolve) { confirmResolve(v); confirmResolve = null; }
}

/* ---------- THE CONFIRM BOX'S OWN BUTTONS ----------
   Yes, the third choice, no, and a tap on the backdrop. All four call settleConfirm, which has
   been in this file since A3 while the buttons that settle it stayed in the shell.

   A CONFIRM BOX WHOSE BUTTONS LIVE IN ANOTHER FILE IS THE PLAINEST CASE OF THE FAULT this sweep
   was written to find: the promise is created here, resolved here, and until now was answered
   from somewhere else entirely. */

/* ---------- confirm wiring ---------- */
$('confirm-yes').addEventListener('click', () => settleConfirm('yes'));

$('confirm-extra').addEventListener('click', () => settleConfirm('extra'));

$('confirm-no').addEventListener('click', () => settleConfirm(false));

$('confirm-overlay').addEventListener('pointerdown', evt => {
  if (evt.target === $('confirm-overlay')) settleConfirm(false);
});
