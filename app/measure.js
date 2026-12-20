/* ---------- THE LINE AND THE CIRCLE ----------
   IDEA-21: drag a line across the body, or a circle around part of it, and be told how many
   markers it crosses or encloses. The overlay, the count, the pill that reports it, and the
   toolbar button that arms the tool.

   IT REACHES TWO NAMES IN THE SHELL - mapEntries, which is the list of what the map is drawing,
   and side. Both belong to the body map, which is the last big surface still in app.js, and this
   file reads them rather than owning them.

   IT IS ONE OF THE GESTURE LAYER'S SIXTEEN OUTWARD NAMES, and that is why it moved now rather
   than later. The stage's pointer handling cannot come out until the things it reaches have, and
   `measure` was one of them: a pointermove on the stage asks this tool whether it is armed before
   it does anything else.

   IT COUNTS WHAT IS DRAWN, NOT WHAT IS STORED - it reads mapEntries, so a marker hidden by a rule
   or filtered out of view is not counted. That is the intended reading of "how many does this line
   cross": the question is about the picture in front of you. */
'use strict';

/* ---------- IDEA-21: the line / circle counting tools ----------
   Anatomical, so they live in viewBox space and zoom with the figure. The count pills are
   the display decision Hu left to me. */
let measure = { mode: 'off', cx: 100, cy: 238, angle: 0, r: 45 };

let measureDrag = null; // 'move' | 'rotate' | 'resize'

function measureCounts() {
  /* BUG-61: this read actives() and the filter, so the pill counted markers the map was not
     drawing - a hidden group, a marker past the maxShown cap, one hidden by a position or age
     rule. The pill is a bare integer floating over a patch of skin with nothing on it, so there
     was no cue at all that it meant something other than what you could see. mapEntries() IS
     the drawn population: it applies hiding, the filter, the cap and the hide rules together. */
  const pop = mapEntries().map(r => r.e).filter(e => e.x !== null && e.side === side);
  const px = e => ({ x: e.x / 100 * FIG_W, y: e.y / 100 * FIG_H });
  if (measure.mode === 'line') {
    const rad = measure.angle * Math.PI / 180;
    const dx = Math.cos(rad), dy = Math.sin(rad);
    let a = 0, b = 0;
    for (const e of pop) {
      const p = px(e);
      ((p.x - measure.cx) * dy - (p.y - measure.cy) * dx) >= 0 ? a++ : b++;
    }
    return { a, b };
  }
  if (measure.mode === 'circle') {
    let inside = 0, outside = 0;
    for (const e of pop) {
      const p = px(e);
      (Math.hypot(p.x - measure.cx, p.y - measure.cy) <= measure.r) ? inside++ : outside++;
    }
    return { inside, outside };
  }
  return null;
}

function measurePill(layer, x, y, text) {
  const g = svgEl('g', { class: 'measure-pill' });
  const t = svgEl('text', { x, y, 'text-anchor': 'middle', dy: '0.34em', 'font-size': 9 });
  t.textContent = text;
  const w = text.length * 5.4 + 10;
  const bg = svgEl('rect', { x: x - w / 2, y: y - 7.5, width: w, height: 15, rx: 7.5 });
  g.append(bg, t);
  layer.appendChild(g);
}

function renderMeasure() {
  const layer = $('measure');
  layer.textContent = '';
  if (measure.mode === 'off') return;
  const counts = measureCounts();
  if (measure.mode === 'line') {
    const rad = measure.angle * Math.PI / 180;
    const L = Math.hypot(FIG_W, FIG_H) * 3; // spans any window the widened camera shows
    const dx = Math.cos(rad) * L, dy = Math.sin(rad) * L;
    layer.appendChild(svgEl('line', {
      class: 'measure-line',
      x1: measure.cx - dx, y1: measure.cy - dy, x2: measure.cx + dx, y2: measure.cy + dy
    }));
    layer.appendChild(svgEl('circle', { class: 'measure-handle', 'data-h': 'move', cx: measure.cx, cy: measure.cy, r: 7 }));
    const hx = measure.cx + Math.cos(rad) * 42, hy = measure.cy + Math.sin(rad) * 42;
    layer.appendChild(svgEl('circle', { class: 'measure-handle rotate', 'data-h': 'rotate', cx: hx, cy: hy, r: 5.5 }));
    // one pill on each side of the line, offset along the normal
    /* the normal must agree with measureCounts, which calls (px-cx)*dy - (py-cy)*dx >= 0 side
       "a". With (-sin, cos) that expression is -1 at the pill-a point, so both labels sat on the
       wrong side of the line - every time, which is why the circle looked right and the line did
       not. (sin, -cos) makes the geometry and the counting agree by construction. */
    const nx = Math.sin(rad), ny = -Math.cos(rad);
    measurePill(layer, measure.cx + nx * 26, measure.cy + ny * 26, String(counts.a));
    measurePill(layer, measure.cx - nx * 26, measure.cy - ny * 26, String(counts.b));
  } else {
    layer.appendChild(svgEl('circle', {
      class: 'measure-circle', cx: measure.cx, cy: measure.cy, r: measure.r
    }));
    layer.appendChild(svgEl('circle', { class: 'measure-handle', 'data-h': 'move', cx: measure.cx, cy: measure.cy, r: 7 }));
    layer.appendChild(svgEl('circle', { class: 'measure-handle resize', 'data-h': 'resize', cx: measure.cx + measure.r, cy: measure.cy, r: 5.5 }));
    measurePill(layer, measure.cx, measure.cy - measure.r - 12, counts.inside + ' in \u00b7 ' + counts.outside + ' out');
  }
}

$('vt-measure').addEventListener('click', () => {
  measure.mode = measure.mode === 'off' ? 'line' : measure.mode === 'line' ? 'circle' : 'off';
  $('vt-measure').textContent = 'Measure: ' + measure.mode;
  /* Hu: it used to shut the ladder. Reaching for the measure tool is not a reason to lose the
     list you were reading, and the widget lives on the map above it either way. */
  renderStage();
});
