/* ---------- DOM ACCESS ----------
   Two helpers, and they load before everything because everything uses them.

   `$` is how the whole app reaches an element, and a missing id is treated as a bug in the markup
   rather than a value to carry on with - a silent null here once took the entire boot sequence
   down. setHidden is BUG-80's answer: `hidden` is an IDL attribute of HTMLElement and SVGElement
   does not have it, so `svgEl.hidden = false` writes a plain expando while the content attribute -
   and [hidden]{display:none!important} with it - goes on matching.

   THE BASE OF THE PATH. Measured across app.js's own 72 section banners, almost every section
   calls back into save, renderAll or toast, and none of those can move while the things they need
   are still inside app.js. `$` is the innermost of them: app/notify.js cannot come out before it,
   because the toast's swipe wiring is an IIFE that calls `$` the moment it loads. */
'use strict';

const $ = id => {
  const el = document.getElementById(id);
  // a missing id is a bug in the markup, not a value to carry on with - and a silent null here
  // once took the entire boot sequence down with it
  if (!el && typeof console !== 'undefined' && console.warn) console.warn('Jabbity: no element #' + id);
  return el;
};

/* BUG-80: `hidden` is an IDL attribute of HTMLElement. SVGElement does NOT have it - it is not
   in the HTMLOrSVGElement mixin - so `svgEl.hidden = false` writes a plain expando and leaves
   the content attribute exactly as index.html shipped it, while [hidden]{display:none!important}
   keeps matching that attribute. #size-handles and #height-label are both SVG and both ship the
   attribute, so the figure read-out and the resize handles were display:none from boot with no
   code path able to show them. Go through the ATTRIBUTE and it is right in either namespace,
   because for an HTML element the attribute is what the property reflects anyway. */
const setHidden = (el, on) => {
  if (!el) return;
  if (on) el.setAttribute('hidden', ''); else el.removeAttribute('hidden');
};

/* ---------- AND THE ONE CONTROL FOUR SURFACES BUILD ----------
   The stepper: a number with a minus and a plus, its bounds, and what to do when it changes.
   Thirty-eight lines reaching one name, clamp, which is in app/base.js and loads before this.

   IT IS HERE BECAUSE FOUR MODULES BUILD ONE - the ladder's tally cell, the marker card's size, the
   placement popup's value pad, and Settings' heat and slop controls - so it belongs to none of
   them and has to load before all of them. This file already exists for exactly that: the plumbing
   everything reaches the browser through.

   IT MOVED BECAUSE app/settings.js COULD NOT LOAD WITHOUT IT. Three of that page's controls are
   built at load - `let heatStrengthCtl = numberControl(...)` - not inside a callback, so with the
   stepper still in app.js the settings module threw ReferenceError before app.js had run. The
   golden suite caught it at boot, which is the loudest failure available and the reason the
   restructure keeps the store-shaped modules above the store. */

/* ---------- reusable number control: slider + number box + up/down triangles ---------- */
function numberControl(host, opts) {
  host.textContent = '';
  host.classList.add('num-ctl');
  const range = document.createElement('input');
  range.type = 'range'; range.min = opts.min; range.max = opts.max; range.step = opts.step || 1;
  if (opts.name) range.setAttribute('aria-label', opts.name);
  const num = document.createElement('input');
  num.type = 'number'; num.min = opts.min; num.max = opts.max; num.step = opts.step || 1;
  num.className = 'num-box';
  if (opts.name) num.setAttribute('aria-label', opts.name);
  const spin = document.createElement('div');
  spin.className = 'spin';
  const up = document.createElement('button');
  up.type = 'button'; up.className = 'tri'; up.textContent = '▲';
  up.setAttribute('aria-label', 'Increase' + (opts.name ? ' ' + opts.name : ''));
  const down = document.createElement('button');
  down.type = 'button'; down.className = 'tri'; down.textContent = '▼';
  down.setAttribute('aria-label', 'Decrease' + (opts.name ? ' ' + opts.name : ''));
  spin.append(up, down);
  host.append(range, num, spin);

  let value = clamp(opts.value, opts.min, opts.max);
  function paint() { range.value = String(value); num.value = String(value); }
  function set(v, fire) {
    const raw = Number(v);
    // reject before clamping: Number('') is 0, which would silently commit the minimum
    if (v === '' || v === null || v === undefined || !Number.isFinite(raw)) { paint(); return; }
    value = clamp(Math.round(raw), opts.min, opts.max);
    paint();
    if (fire !== false) opts.onChange(value);
  }
  range.addEventListener('input', () => set(range.value));
  num.addEventListener('change', () => set(num.value));
  up.addEventListener('click', () => set(value + 1));
  down.addEventListener('click', () => set(value - 1));
  paint();
  return { set: v => set(v, false), get: () => value };
}

/* ---------- AND THE HELPER THAT PINS A PANEL TO ITS ANCHOR ----------
   Four surfaces open something beside something else - the marker menu, the placement popup, the
   filter panel and an (i) - and all four ask this where to put it. It is here for the same reason
   the stepper is: shared by everyone, owned by nobody, and it has to load before all of them.

   TWO MODULES WERE REACHING FORWARD FOR IT. app/filterui.js and app/placepop.js both call it, and
   both load before app.js, so both were reaching into the last script on the page for a positioning
   helper. Now they read backwards into the first.

   IT PROBES THE LAYOUT ON PURPOSE and app.js says why where it stood: the UI-scale transform means
   a fixed panel's coordinates are not the page's, so the factor has to be measured. That is the
   camera-and-pointer exception THE LAW names - it positions a floating panel and publishes
   nothing. */

/* BUG-19: "Interface scale" puts CSS zoom on the body. A zoomed element REPORTS its rect in
   viewport pixels, but the left/top it is GIVEN are used in its own scaled space - so every
   popover placed from a measured rect landed at scale x the offset it was meant to have, and
   drifted further the further down the screen its anchor sat. At 150% a menu tapped low on
   the body map left the screen entirely.

   The factor is measured, never assumed: engines disagree about which of these coordinates
   zoom applies to, and a transformed ancestor moves the containing block as well. The element
   is placed at two known offsets and asked where each one landed; at 100% the probe reads 1
   and nothing is converted. Every popover then positions in plain viewport pixels. */
function fixedPlacer(el) {
  el.style.maxHeight = '';        // a cap left by the last opening must not shrink this measure
  el.style.left = '0px'; el.style.top = '0px';
  const zero = el.getBoundingClientRect();
  el.style.left = '100px'; el.style.top = '100px';
  const hundred = el.getBoundingClientRect();
  const kx = (hundred.left - zero.left) / 100, ky = (hundred.top - zero.top) / 100;
  const sx = kx > 0.05 ? kx : 1, sy = ky > 0.05 ? ky : 1;
  el.style.left = '0px'; el.style.top = '0px';
  return {
    w: zero.width, h: zero.height,
    vw: window.innerWidth, vh: window.innerHeight,
    put(left, top) {                        // both given in VIEWPORT pixels
      el.style.left = round2((left - zero.left) / sx) + 'px';
      el.style.top = round2((top - zero.top) / sy) + 'px';
    },
    cap(px) { el.style.maxHeight = round2(px / sy) + 'px'; }   // a height in viewport pixels
  };
}

/* ---------- AND THE ONE THAT MAKES AN SVG ELEMENT ----------
   createElementNS with the SVG namespace and an attribute bag, because every SVG node in this app
   is built in JavaScript and document.createElement quietly makes an HTML element of the same name
   that never draws.

   THE THIRD SHARED HELPER TO ARRIVE HERE, after the stepper and the panel placer, and it comes for
   the same reason: app/keys.js drew its keyboard cross with it and was reaching FORWARD into
   app.js - the last script on the page - for a five-line factory. That file is gone with the
   keyboard system (2.189.0); the reason svgEl lives here survives its first customer.

   The body map is its other caller and has not moved; when it does, it will find this already
   here rather than taking it along. */

/* ---------- stage rendering ---------- */
function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}
