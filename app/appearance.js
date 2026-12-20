/* ---------- HOW THE APP LOOKS AND FEELS ----------
   The five settings that change the whole surface rather than any one part of it: the theme, the
   interface scale, which hand the bar sits under, reading comfort, and animation speed. Each is
   applied by writing an attribute on the document, and each has its own row of buttons.

   IT REACHES NOTHING IN THE SHELL AT ALL - `$` from dom and `state` from the store, and that is
   the entire list. The second module in this restructure to come out at zero, after app/mapdraw.js.

   THEY BELONG TOGETHER BECAUSE THEY ARE APPLIED TOGETHER. Four call sites in app.js call all five
   in a row - at boot, after a settings load, after an import and after an erase - because a
   restored store can carry any of them and the document has to be brought into line with all of
   them at once. BUG-29 is written beside one of those call sites: applySettings LOADS the display
   settings and only these APPLY them, and something read a body attribute only applyAnimSpeed
   writes, so the two had to stay in step.

   TWO MEDIA QUERIES LIVE HERE, and they are the reason this is not just a settings page: `darkMq`
   answers what the system theme is when the user has asked for "system", and `motionMq` answers
   whether the device asks for reduced motion. The app follows the device unless the user has
   overridden it, which is a rule about appearance rather than about any screen.

   THE HAND BAR'S OWN BUTTONS DID NOT COME. `hb-side`, `hb-zin`, `hb-zout` and the view buttons
   switch sides, zoom and navigate - they sit ON the bar that applyHandMode positions, but what
   they do is the camera's and the shell's. Where a control lives is not what it does. */
'use strict';

/* ---------- theme ---------- */
function followMedia(query, onChange) {
  // Older mobile WebViews only expose MediaQueryList.addListener.
  if (query?.addEventListener) query.addEventListener('change', onChange);
  else query?.addListener?.(onChange);
}

const darkMq = window.matchMedia?.('(prefers-color-scheme: dark)');

function applyTheme() {
  const t = state.settings.theme;
  const resolved = t === 'system' ? (darkMq?.matches ? 'dark' : 'light') : t;
  document.documentElement.setAttribute('data-theme', resolved);
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg2').trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && bg) meta.setAttribute('content', bg);
}

followMedia(darkMq, () => { if (state.settings.theme === 'system') applyTheme(); });

function animSetting() {
  if (state.settings.animSpeed) return state.settings.animSpeed;
  /* DECISION 29. This mapped reduce onto 'slow', which does not reduce motion - it makes every
     animation run three to four times LONGER, so a setting asked for by people who find movement
     difficult gave them more of it for longer. 'off' is the registry state that means no animation,
     and it is what reduce has always meant. */
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'normal'; }
  catch (err) { return 'normal'; }
}

function applyAnimSpeed() {
  document.body.setAttribute('data-anim', animSetting());
}

/* BUG-29's rule again, for the half of animSetting that reads the SYSTEM rather than the
   setting: animMs() consults prefers-reduced-motion live while the CSS reads a body attribute
   only this writes, so turning reduce-motion on mid-session left the two halves disagreeing -
   the hold gesture shortened while the wipe measuring it kept running at the old length.
   The theme does exactly this for prefers-color-scheme, one screen above. */
const motionMq = (() => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (err) { return null; }
})();

/* ---------- IDEA-57 + 58: scale and handedness ---------- */
/* IDEA-57: the dyslexia accommodation that needs no bundled font - the spacing changes
   with the strongest evidence behind them, applied to the whole interface. */
function applyReadingComfort() {
  document.body.classList.toggle('reading-comfort', !!state.settings.readingComfort);
}

function applyUiScale() {
  /* D9: the scale is a CLASS. The zoom and the reciprocal --dvh/--dvw units live together in
     styles.css on body.scale-125/150 - JS decides WHICH state, never publishes a number. The
     old inline-zoom write made the zoomed space taller than the visual viewport and every
     dvh-sized box wrong with it (measured: +406px page overflow at 150%). */
  const sc = state.settings.uiScale;
  document.body.classList.toggle('scale-125', sc === 125);
  document.body.classList.toggle('scale-150', sc === 150);
}

function applyHandMode() {
  const m = state.settings.handMode;
  document.body.classList.toggle('one-handed', m !== 'two');
  document.body.classList.toggle('hand-left', m === 'left');
  document.body.classList.toggle('hand-right', m === 'right');
  $('hand-bar').hidden = m === 'two';
}

/* S12: System restores null - follow the device. Without it, one press of any speed button
   pinned the choice forever and reduced-motion could never win again. */
for (const [id, v] of [['an-system', null], ['an-normal', 'normal'], ['an-slow', 'slow'], ['an-off', 'off']]) {
  $(id).addEventListener('click', () => {
    state.settings.animSpeed = v;
    save(); applyAnimSpeed(); renderSettings();
  });
}

for (const [id, v] of [['sc-100', 100], ['sc-125', 125], ['sc-150', 150]]) {
  $(id).addEventListener('click', () => {
    state.settings.uiScale = v;
    save(); applyUiScale(); renderSettings();
  });
}

for (const [id, v] of [['hm-two', 'two'], ['hm-left', 'left'], ['hm-right', 'right']]) {
  $(id).addEventListener('click', () => {
    state.settings.handMode = v;
    save(); applyHandMode(); renderSettings();
  });
}

/* ---------- AND THE THEME PICKER AND THE MOTION QUERY'S LISTENER ----------
   The six theme cards, and the listener that follows the device when it changes its mind about
   reduced motion.

   THE SWEEP CAUGHT BOTH IN THE SAME PASS. It also named the five bare calls at the end of app.js -
   applyTheme, applyAnimSpeed, applyUiScale, applyReadingComfort, applyHandMode, one after another -
   and those are NOT wiring left behind: that is the shell composing a boot, bringing the document
   into line with a store it has just read. Keeping that distinction straight is what stops the
   sweep lying in the other direction. */

document.querySelectorAll('#theme-picker .option-card').forEach(b =>
  b.addEventListener('click', () => {
    state.settings.theme = b.dataset.t;
    save(); applyTheme(); renderSettings();
  }));

followMedia(motionMq, () => { if (!state.settings.animSpeed) applyAnimSpeed(); });
