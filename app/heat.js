/* ---------- THE HEAT FIELD ----------
   IDEA-19: instead of markers, a field showing where they cluster. Which population it draws -
   active, historical, all, or just what is selected - what passes the filter into it, and the
   toolbar button that cycles the modes.

   TWO NAMES IN THE SHELL: `selection`, because one of the four populations is what you have
   selected, and `side`, because a field is drawn for the side you are looking at.

   ONE LENS AT A TIME, and the toggle enforces it: turning the heat on closes replay, because both
   want the body map to show something other than the present. That single line is the only place
   the two features know about each other.

   IT DOES NOT OWN WHETHER IT IS DRAWN. renderStage decides that, calling renderHeat and then
   dropping the marker rows when a mode is on - which is why renderStage stays in the shell. This
   file answers what the field IS; the map decides when to show it.

   THE BANNER IT LEFT HELD FIVE OTHER THINGS: `nextDueId`, `renderStage` and `flashMarker`, which
   are the body map's, and `ladderLpUntil` with `justLadderLp`, which were dead - the binding was
   never assigned, so the function could only return false. Both are deleted now; what is open
   about them is recorded where they stood, in app.js. Thirteenth banner naming one thing and
   holding several. */
'use strict';

/* ---------- IDEA-19: the heat map ----------
   Cycles none > active > selected > historical > all. The population comes from the mode
   (never the capped map set); the filter's search/date/time/group facets still narrow it. */
const HEAT_MODES = ['none', 'active', 'selected', 'historical', 'all'];

let heatMode = 'none';

function heatPopulation() {
  let pool;
  if (heatMode === 'active') pool = actives();
  else if (heatMode === 'historical') pool = archivedList();
  else if (heatMode === 'all') pool = state.entries;
  else if (heatMode === 'selected') pool = state.entries.filter(e => selection.has(e.id));
  else return [];
  /* A10, Hu's ruling: a marker a rule has hidden leaves the heat picture as well. Every other
     view already agrees with the map, and because heat REPLACES the markers you cannot see
     the disagreement - which is exactly why it should not exist. */
  const now = Date.now();
  return pool.filter(e => e.x !== null && e.side === side && passesHeatFacets(e) &&
    groupShown(e.gid) && visibleOf(e) && resolveLook(e).form !== 'hidden');
}

/* the mode owns the active/archived split, the filter keeps its other facets */
function passesHeatFacets(e) {
  if (!filterIsOn()) return true;
  const saveA = filter.incActive, saveB = filter.incArchived;
  filter.incActive = true; filter.incArchived = true;
  const ok = matchesFilter(e);
  filter.incActive = saveA; filter.incArchived = saveB;
  return ok;
}

function renderHeat() {
  const layer = $('heat');
  layer.textContent = '';
  if (heatMode === 'none') return;
  const st = state.settings;
  // one radial gradient, reused by every point; overlaps add up into the hot spots
  const grad = svgEl('radialGradient', { id: 'heatgrad' });
  const s1 = svgEl('stop', { offset: '0%', 'stop-color': st.heatColour, 'stop-opacity': '1' });
  const s2 = svgEl('stop', { offset: '100%', 'stop-color': st.heatColour, 'stop-opacity': '0' });
  grad.append(s1, s2);
  const defs = svgEl('defs', {});
  defs.appendChild(grad);
  layer.appendChild(defs);
  for (const e of heatPopulation()) {
    const c = svgEl('circle', {
      cx: e.x / 100 * FIG_W, cy: e.y / 100 * FIG_H,
      r: st.heatRadius, fill: 'url(#heatgrad)', 'pointer-events': 'none'
    });
    c.style.opacity = String(st.heatStrength / 100);
    layer.appendChild(c);
  }
}

/* the view-tools cycles (IDEA-19 / 21 / 34) */
$('vt-heat').addEventListener('click', () => {
  heatMode = HEAT_MODES[(HEAT_MODES.indexOf(heatMode) + 1) % HEAT_MODES.length];
  if (heatMode !== 'none' && replay.on) replayClose(); // one lens at a time
  $('vt-heat').textContent = 'Heat: ' + heatMode;
  renderStage();
});
