/* ---------- WHAT THE MAP IS DRAWING ----------
   Which markers are on the body right now, how one marker's body is drawn, and the conversion
   from screen pixels to scene units.

   IT REACHES NOTHING IN THE SHELL AT ALL - the filter, the look, the marker model, the group bar,
   the camera and dom, and that is the whole list. It is the purest leaf left in app.js.

   THREE MODULES WERE REACHING FORWARD FOR IT: app/camera.js asks mapEntries inside fitStage and
   markerNear, app/ladder.js in renderLadder and renderRows, and app/measure.js when it counts what
   a line crosses. All three load before app.js, so all three were reaching into the last script on
   the page. They read backwards now.

   renderStage DID NOT COME, and that was measured rather than assumed. Adding it takes the
   outward reach from ZERO to eight - activeId, activeLandId, heatMode, nextDueId, pulseId,
   renderHeat, replay, replayPool - because renderStage is a composition point: it assembles the
   heat map, the replay markers and the current interaction on top of what this file lists. The
   same reading that kept the card host out of C2 and stageSvgMarkup out of reports.

   mapEntries ANSWERS FOR WHAT IS DRAWN, NOT WHAT IS STORED - it applies the filter, the hidden
   rules and the group visibility - which is why the counting tools ask it rather than the store:
   "how many does this line cross" is a question about the picture in front of you. */
'use strict';

function sceneUnitsPerPx() {
  let fit = 1;
  try { const ctm = stage.getScreenCTM(); if (ctm && ctm.a) fit = ctm.a; } catch (err) { fit = 1; }
  const s = viewOf(side).s || 1;
  return 1 / (fit * s);
}

/* FEAT-12: only the N most recent are drawn on the map (History keeps everything) */
/* THE CAP, MEASURED BACK IN. A comment below records how the old maxShown cap died - the setting
   was deleted and the comparison went undefined, silently inert while its comment claimed it
   worked. This one is a limit, not a setting, so there is no field to delete out from under it;
   the newest MAP_SHOWN win because rung 1 is the newest and the map is a picture of now; and the
   map SAYS what it is holding back (#map-cap-note), because a picture quietly showing a fraction
   of the log reads as the whole of it. Measured before it existed: one tap rebuilds the marker
   layer, ~4 SVG elements per marker, growing without bound - 3,334 elements at 400 markers.

   mapCapDropped IS HOW THE NOTE KNOWS. mapEntries answers for several callers (the drawing, the
   measure tool, the camera fit), so the count rides in module state rather than in the return
   shape every caller would have to learn.

   EXPORTS ARE NEVER CAPPED. An export is a report of the RECORD (BUG-62); stageSvgMarkup parks
   this flag alongside the camera state it already parks, and restores it the same way. */
let mapDrawUncapped = false;
let mapCapDropped = 0;

function mapEntries(ix, options={}) {
  const out = [];
  /* BUG-34: NUMBER over the series partition, but DRAW over all of them.
     Pass J narrowed this to seriesActives() to fix rung numbering - a tally marker holds no
     rung and was throwing the map's numbers out of step with the ladder's. That part was
     right. What went with it was the tally marker itself: this is the ONLY source of markers
     for the body map, so from that day a tally marker was never drawn at all. Nothing to see,
     nothing to tap, and tap-to-count - the whole point of a tally group - could not be used.
     Every other surface still carried them, and replay still drew them, which is what proved
     the marker was perfectly drawable and only this one path excluded it.

     The counter only advances for a non-tally marker, so the series rung is identical to the
     one the old code produced, and the ladder still agrees with the map. */
  let n = 0;
  for (const e of actives()) {
    const tally = isTallyEntry(e);
    const rung = tally ? 0 : ++n;
    if (e.x === null) continue;            // IDEA-10: not on the map until it is placed
    if (!options.allGroups && !groupShown(e.gid)) continue; // page-only visibility, not widget selection
    if (!options.allGroups && filterIsOn() && !matchesFilter(e, ix)) continue; // page filter
    /* THE CAP IS A RULE NOW - "past the newest N is hidden" - so there is no second cap to
       apply here. The block that stood here still read state.settings.maxShown after the
       setting was deleted, which made the comparison undefined and the cap silently inert
       while its comment claimed it worked. */
    /* hiding is a FORM a rule takes, not a flag beside one - and the rule test that stood below
       this is gone, because it was a SECOND answer to a question hiddenWhy already answers.
       A6's carve-out lives in ruleHides now, which visibleOf reaches, so the map and every
       surface that reports why a marker is missing read one answer. */
    /* the record's half of the answer, before the rules are consulted at all.
       RESOLVED ONCE AND SHARED. The look is what the rules half of hiddenWhy needs and what the
       next few lines read, and this asked for it twice with the same arguments. Resolving first
       and handing it over costs one resolution for a marker an earlier branch would have rejected
       - a reveal setting, a hidden group - and saves one for every marker that gets drawn. */
    const lookE = resolveLook(e, undefined, undefined, undefined, ix);
    if (!visibleOf(e, ix, lookE)) continue;
    out.push({ e, rung });
  }
  // New markers are prepended. Keep the first rungs, in the same order as the ladder.
  mapCapDropped = 0;
  if (!mapDrawUncapped && !options.uncapped && out.length > Jab.limits.MAP_SHOWN) {
    mapCapDropped = out.length - Jab.limits.MAP_SHOWN;
    return out.slice(0, Jab.limits.MAP_SHOWN);
  }
  return out;
}

/* IDEA-56: the marker body itself can differ by shape, so two markers stay tellable apart
   in greyscale and under colour-blindness. 'ring' is an outline; 'hatch' a striped disc. */
function appendMarkerBody(g, f, r) {
  const sh = f.shape || 'circle';
  let body;
  if (sh === 'square') body = svgEl('rect', { class: 'disc', x: -r * 0.9, y: -r * 0.9, width: r * 1.8, height: r * 1.8, rx: r * 0.2 });
  else if (sh === 'triangle') body = svgEl('polygon', { class: 'disc', points: [0, -r * 1.15, r * 1.05, r * 0.8, -r * 1.05, r * 0.8].join(',') });
  else if (sh === 'diamond') body = svgEl('polygon', { class: 'disc', points: [0, -r * 1.15, r * 1.05, 0, 0, r * 1.15, -r * 1.05, 0].join(',') });
  else body = svgEl('circle', { class: 'disc', cx: 0, cy: 0, r });
  if (sh === 'ring') {
    body.style.fill = 'none';
    body.style.stroke = f.colour;
    body.style.strokeWidth = Math.max(2, r * 0.32);
  } else {
    body.style.fill = f.colour;
  }
  g.appendChild(body);
  if (sh === 'hatch') {
    for (const off of [-r * 0.55, 0, r * 0.55]) {
      const ln = svgEl('line', { x1: off - r * 0.45, y1: r * 0.75, x2: off + r * 0.45, y2: -r * 0.75, 'pointer-events': 'none' });
      ln.style.stroke = textOn(f.colour);
      ln.style.strokeWidth = Math.max(1, r * 0.14);
      ln.style.opacity = '0.7';
      g.appendChild(ln);
    }
  }
}

// A report can contain a different set of records from the live map. A
// replay can have two markers used at the same instant but on different steps.
// Neither should display the value of a later, out-of-scope record.
function markerLabelIndex(ix, reportEvents, timeline) {
  if (Array.isArray(reportEvents)) return eventIndex(reportEvents);
  if (!timeline.on) return ix;
  const lastUse = new Map();
  for (let i = 0; i <= timeline.i && i < timeline.steps.length; i++) {
    const step = timeline.steps[i];
    if (step.fire) lastUse.set(step.id, step.at);
  }
  return eventIndex(state.events.filter(v => Date.parse(v.at) <= lastUse.get(v.mid)));
}

// Measure without inserting text into the live stage and forcing layout for
// each marker. The small central band keeps both halves of a value readable
// across the edge of a shape and preserves the full decimal precision.
let markerMeasureContext;
function fitMarkerAmount(t, size, centre) {
  markerMeasureContext ||= document.createElement('canvas').getContext('2d');
  const ctx = markerMeasureContext;
  if (ctx) ctx.font = '700 ' + size + 'px system-ui, sans-serif';
  const width = ctx ? ctx.measureText(t.textContent).width : t.textContent.length * size * .65;
  const max = FIG_W * .74;
  if (width > max) {
    t.setAttribute('textLength', max);
    t.setAttribute('lengthAdjust', 'spacingAndGlyphs');
  }
  if (centre) {
    const w = Math.min(width, max) + 6;
    const band = svgEl('rect', { x: -w / 2, y: -size * .66, width: w, height: size * 1.32,
      rx: 3, 'pointer-events': 'none' });
    band.style.fill = centre.ring ? 'var(--bg2)' : centre.colour;
    centre.g.appendChild(band);
  }
}

function appendMarkerText(g, f, e, r, lines) {
  const onFace = f.form === 'symbol' ? f.glyph : lines.centre ||
    (markerNumberAt(f, e) === 'on' ? f.num : '');
  if (f.form !== 'picture' && onFace) {
    // A short, high-contrast band extends a small shape where necessary.
    // Never truncate a unit, round an amount or reduce it to a tiny glyph.
    const amount = !!lines.centre;
    const size = amount ? clamp(r * .72, 10.5, 12) : r * (f.form === 'symbol' ? 1.15 : 1);
    const t = svgEl('text', { class: 'glyph' + (amount ? ' marker-quantity' : ''),
      x: 0, y: 0, dy: '0.36em', 'font-size': size });
    const ring = f.shape === 'ring';
    t.style.fill = ring ? f.colour : textOn(f.colour);
    t.textContent = onFace;
    if (amount) {
      if (ring) t.style.fill = 'var(--fg)';
      fitMarkerAmount(t, size, { g, ring, colour: f.colour });
    }
    g.appendChild(t);
  }

  // Keep labels clear of the active, next and last-use rings. With quantities
  // off, preserve the original spacing of existing markers.
  let gap = 0;
  if (lines.amountAt || lines.nextAt) {
    if (g.querySelector('.due-ring,.last-ring')) gap = 11;
    else if (g.querySelector('.active-ring')) gap = 8;
    else if (g.querySelector('.ring')) gap = 4.5;
    if (lines.centre) gap += Math.max(0, 8 - r);
  }
  for (const slot of ['below', 'above']) {
    const rows = lines[slot];
    const below = slot === 'below';
    rows.forEach((text, i) => {
      const amount = lines.amountAt === slot && i === rows.length - 1;
      const next = lines.nextAt === slot && i >= lines.nextStart && i < lines.nextStart + lines.nextCount;
      const rich = lines.amountAt || lines.nextAt;
      const offset = r + gap + i * (rich ? 13 : 7);
      const size = !rich ? 6 : amount ? 10.5 : 8;
      const t = svgEl('text', { class: 'marker-text' + (amount ? ' marker-quantity' : ''),
        x: 0, y: below ? offset + size + 1 : -offset - (rich ? 5 : 3),
        'font-size': size, 'paint-order': 'stroke' });
      t.textContent = text;
      if (amount || next) {
        t.setAttribute('font-weight', amount ? '700' : '600');
        fitMarkerAmount(t, size);
      }
      g.appendChild(t);
    });
  }
}
