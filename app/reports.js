/* ---------- THE REPORTS PAGE ----------
   Totals, group quantities, activity, amounts per unit, breakdowns and the figure.
   The CSV and HTML reports share a row layout. PNG captures the figure.

   THE SECOND MODULE OUT OF app.js, and the first CONSUMER. filter.js is a leaf: things read it,
   it reads almost nothing, so it loads first. This is the other end. It reaches out to eighteen
   names it does not own - localDay, fmtDay, labelOf, toast, $, reportedIso, shareOrDownload,
   eventsOfMarker, rungMap, stageSvgMarkup, eventIndex, hiddenWhy, fmtFull, matchesOrphanEvent,
   NO_MARKER_ID, state - and only two functions elsewhere reach IN, both to renderReports.

   IT LOADS BEFORE app.js - 32nd of the 42 app scripts, and app.js is the last one on the page.
   The paragraph here used to say the opposite, and argued from it: that this file loaded AFTER
   app.js, that $ only existed once app.js had run, and that a module placed before app.js would
   throw on boot. All three were true the week this was cut. None is now - $ is app/dom.js:16, and
   app.js went from the first script to the last as the split finished.

   THE RULE THE PARAGRAPH WAS MAKING IS STILL THE LIVE ONE, and it is what auditLoadOrder holds:
   every top-level name this file reaches must already exist at the position this file runs in.
   That is what makes the wiring at the foot of this file legal, and it is a claim about position,
   not about app.js.

   stageSvgMarkup did NOT come with it, deliberately. It ASSIGNS to the body map's camera -
   bodyHidden, heatMode, replay, measure, activeId, side - and a reports module writing the map's
   state would be a boundary in name only. Reports calls it; the map keeps it. */
'use strict';

/* ONE PASS over the store: markers through the filter, every event of those markers, the kept
   orphans, and the lookup maps every consumer needs. reportedAt and eventsOfMarker are each
   O(events); calling them per marker is quadratic at the caps (BUG-18's lesson), so the map is
   built here once and handed around. Events come out sorted ascending by their reported time. */
/* THE EXPORT'S TWO CHOICES. An export reports the RECORD rather than the screen, so both
   default to everything and the user narrows: this is the opposite of the body page, where the
   chip row says what you are looking at and never reaches a report at all. */
/* the memoised answer if the data carries one, else worked out - so a caller that assembled a
   data object by hand still gets a right answer rather than an empty column */
const whyIn = (d, m) => (d && typeof d.whyOf === 'function') ? d.whyOf(m) : hiddenWhy(m);

/* THESE TWO SELECTS GOVERN THE WHOLE PAGE, not just the file. reportData obeys them, so choosing
   "Archived only" changes what every tile counts - and nothing listened to either one, so the
   page went on showing the old answer while the file exported a second later carried the new one.
   A control that changes what is counted has to repaint what is counted. */
function exportOpts() {
  const w = $('rep-which'), h = $('rep-hidden');
  const which = w && ['both', 'active', 'archived'].includes(w.value) ? w.value : 'both';
  const hid = h && ['include', 'exclude'].includes(h.value) ? h.value : 'include';
  return { which: which, hidden: hid };
}

function reportData() {
  /* O5 (Hu's ruling): a report about July counts July. Markers are chosen by the text and
     state facets and stand as DIMENSIONS whatever their latest record's date; the date and
     time facets apply to each RECORD's own time. The marker-level filter (matchesFilter)
     stays History's and the ladder's - a list shows markers whole, a report counts records. */
  const on = filterIsOn();
  const opt = exportOpts();
  /* one answer per MARKER, not per row: a marker's records all share it, and each call walks
     the resolver - which for an age selector walks every event again */
  /* THE ONE INDEX, here too. This function used to build a fourth hand-rolled copy of it
     (byMid, below) and then ask hiddenWhy without one - which resolves the look and, under an
     age selector, walks the whole record list per marker. Measured at 200 markers / 8000
     records: one csvText made 400 unindexed reportedAt calls and 200 unindexed hiddenWhy calls,
     3.2 million comparisons before the look resolutions had even started. */
  const ix = eventIndex();
  const whyBy = new Map();
  const whyOf = e => {
    if (!whyBy.has(e.id)) whyBy.set(e.id, hiddenWhy(e, ix));
    return whyBy.get(e.id);
  };
  const markers = state.entries.filter(e => (!on || filterStateTextPass(e))
    /* the two export choices, applied where every text export begins - the figure and the PNG
       are pictures of the map and answer to the map, not to these */
    && (opt.which === 'both' || (opt.which === 'active' ? !e.archived : !!e.archived))
    && (opt.hidden === 'include' || !whyOf(e)));
  /* byMid was built here by hand. It is eventIndex's `of` map, exactly, so the hand-rolled copy
     is gone and the name is kept for the readers that had it. */
  const byMid = ix.of;
  const orphans = eventsOfMarker(NO_MARKER_ID, ix).filter(matchesOrphanEvent);
  const events = [];
  for (const m of markers) {
    for (const v of eventsOfMarker(m.id, ix)) if (!on || filterDateTimePass(v.at)) events.push(v);
  }
  events.push(...orphans);
  events.sort((a, b) => new Date(a.at) - new Date(b.at));
  const groups = new Map(state.groups.map(g => [g.gid, g]));
  /* the memo rides along: csvText and reportRows write one Hidden cell per ROW, and every
     record of a marker shares that marker's answer. Recomputing it per row walked the resolver
     - and, for an age selector, the whole event list - once for every record in the log. */
  /* THE INDEX RIDES ALONG, for the same reason the whyOf memo does: csvText, reportRows and
     runReportCsv each ask every marker when it was last reported, and the answer is already
     here. They used to walk past it. */
  return { markers, orphans, events, byMid, groups, whyOf: whyOf, ix: ix };
}

const quantityReportNumber = value => value == null ? '—' :
  value > 0 && value < .0001 ? '<0.0001' : String(Number(value.toFixed(4)));

function quantityPolicy(g) {
  return g?.type !== 'tally' && g?.quantity && g.quantity.missing === 'zero' ? 'zero' : 'exclude';
}

function quantityStats(d, facts) {
  const groups = new Map();
  for (const v of d.events) {
    const g = d.groups.get(v.gid);
    if (!groups.has(v.gid)) groups.set(v.gid, {
      gid:v.gid, name:g?.name || 'No medication', records:0, missing:0,
      policy:quantityPolicy(g), currentUnit:g?.type === 'tally' ? tallyUnit(g) : g?.quantity ? g.quantity.unit??'' : null,
      units:new Map()
    });
    const group = groups.get(v.gid);
    group.records++;
    const q = recordedQuantity(v, g);
    if (!q) group.missing++;
    // Missing records have no historical unit. Associate them only with
    // the configured unit for the purpose of a zero-inclusive average.
    const unit = q ? q.unit??'' : group.currentUnit;
    if (unit==null) continue;
    if (!group.units.has(unit)) group.units.set(unit, {unit, measured:0, ticks:0});
    const line = group.units.get(unit);
    if (q) {
      line.measured++;
      line.ticks += amountTicks(q.value);
      facts.tallyLines++;
    }
  }
  const result = [];
  for (const group of groups.values()) {
    if (!group.units.size) continue;
    group.units = [...group.units.values()].map(({unit, measured, ticks}) => {
      const included = measured + (unit === group.currentUnit && group.policy === 'zero' ? group.missing : 0);
      if (included) facts.tallyByUnit[unit] = (facts.tallyByUnit[unit] ?? 0) + ticks;
      return {unit, measured, included, total:included ? ticks / Jab.limits.QUANTITY_SCALE : null,
        average:included ? ticks / included / Jab.limits.QUANTITY_SCALE : null};
    });
    result.push(group);
  }
  for (const unit of Object.keys(facts.tallyByUnit)) facts.tallyByUnit[unit] /= Jab.limits.QUANTITY_SCALE;
  return result;
}

function quantityStatsMarkup(groups) {
  const esc = v => String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const amounts = n => n + (n === 1 ? ' amount' : ' amounts');
  return groups.map(g => {
    const count = g.records + (g.records === 1 ? ' record' : ' records');
    const missing = g.missing ? amounts(g.missing) + (g.policy === 'zero'
      ? ' missing · counted as zero in ' + esc(g.currentUnit||'amounts without a unit') : ' missing · excluded from averages') : '';
    return '<section class="qty-report"><h4>' + esc(g.name) + '</h4><p>' + count +
      (missing ? ' · ' + missing : '') + '</p>' +
      g.units.map(row => {
        const format = value => value == null ? '—' : esc(quantityReportNumber(value)) + ' ' + esc(row.unit);
        const used = row.included + (row.included === 1 ? ' record' : ' records');
        return '<dl><div><dt>Total · ' + row.measured + ' recorded</dt><dd>' + format(row.total) +
          '</dd></div><div><dt>Average · ' + used + '</dt><dd>' + format(row.average) + '</dd></div></dl>';
      }).join('') + '</section>';
  }).join('');
}

function reportFacts(d) {
  const active = d.markers.filter(m => !m.archived).length;
  const facts = {
    records: d.events.length, orphans: d.orphans.filter(v => !v.pendingLocation).length,
    pending: d.orphans.filter(v => v.pendingLocation).length,
    markers: d.markers.length, active: active, archived: d.markers.length - active,
    first: d.events.length ? d.events[0].at : null,
    last: d.events.length ? d.events[d.events.length - 1].at : null,
    perWeek: 0, sides: { front: 0, back: 0 }, tallyLines: 0, tallyByUnit: Object.create(null)
  };
  for (const m of d.markers) if (facts.sides[m.side] !== undefined) facts.sides[m.side]++;
  if (facts.first && facts.last) {
    const weeks = Math.max(1, (new Date(facts.last) - new Date(facts.first)) / (7 * 86400000));
    facts.perWeek = Math.round((facts.records / weeks) * 10) / 10;
  }
  facts.quantities = quantityStats(d, facts);
  return facts;
}

/* events per LOCAL day / Monday-week / month (BUG-77's keying, salvaged in meaning). Counting
   EVENTS is what keeps history still: a marker gaining a record adds to a new bucket rather
   than moving the marker's whole past to it - the old chart's quiet lie. */
function reportSeries(events, unit) {
  const keyOf = at => {
    const dt = new Date(at);
    if (unit === 'week') {
      const d2 = new Date(dt);
      d2.setDate(d2.getDate() - ((d2.getDay() + 6) % 7));
      return localDay(d2);
    }
    if (unit === 'month') return localDay(dt).slice(0, 7);
    return localDay(dt);
  };
  const by = new Map();
  for (const v of events) { const k = keyOf(v.at); by.set(k, (by.get(k) || 0) + 1); }
  return [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([key, count]) => ({ key: key, count: count }));
}

/* fourteen LOCAL days ending today, stepped by setDate so the day the clocks change is one day
   (BUG-78's walk, salvaged); separate the recorded amounts by unit. */
function reportFortnight(events) {
  const days = [];
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 13);
  for (let i = 0; i < 14; i++) { days.push(localDay(d)); d.setDate(d.getDate() + 1); }
  const idx = new Map(days.map((k, i) => [k, i]));
  const groups = new Map(state.groups.map(g => [g.gid, g]));
  // A blank day is different from a recorded zero. Track zero-inclusive
  // days separately so the chart explains how a zero entered the data.
  const byUnit = Object.create(null), missing = Object.create(null);
  for (const v of events) {
    const i = idx.get(localDay(new Date(v.at)));
    if (i === undefined) continue;
    const g = groups.get(v.gid);
    const q = recordedQuantity(v, g);
    if (!q && quantityPolicy(g) !== 'zero') continue;
    const unit = (q ? q.unit : g.quantity.unit)??'';
    byUnit[unit] ??= new Array(14).fill(null);
    byUnit[unit][i] = (byUnit[unit][i] ?? 0) + amountTicks(q?.value ?? 0);
    if (!q) {
      missing[unit] ??= new Array(14).fill(0);
      missing[unit][i]++;
    }
  }
  for (const u of Object.keys(byUnit)) byUnit[u] = byUnit[u].map(n => n === null ? null : n / Jab.limits.QUANTITY_SCALE);
  return {days, byUnit, missing};
}

// One layout for spreadsheet and HTML exports. Keep numeric actual amounts
// blank for missing values. Current defaults have their own labelled columns.
const reportHead = ['Type','Rung','Label','Side','Medication','When','Amount','Unit','Note',
  'Archived','Hidden','Amount status','Current medication default','Current medication unit',
  'Marker override','Override unit','Missing amounts'];

function* exportRows(d, withEvents = true) {
  const rm = rungMap();
  // A marker can be in another file when an export is split by month.
  const markers = new Map((d.allMarkers || d.markers).map(m => [m.id, m]));
  for (const m of d.markers) {
    const g = d.groups.get(m.gid);
    const tally = g?.type === 'tally';
    const cfg = tally ? g.tally : g?.quantity;
    const value = tally ? m.tallyAmount : m.quantity?.value;
    const unit = tally ? tallyUnit(g) : m.quantity?.unit;
    yield {kind:'marker', cells:[
      'marker',m.archived ? '' : (rm.get(m.id) || ''),labelOf(m),m.side,
      g?.name || '',reportedIso(m, d.ix),'','',m.note || '',m.archived ? 'yes' : '',
      whyIn(d,m),'', (tally ? cfg?.amount : cfg?.value) ?? '',cfg?.unit || '',
      value ?? '',value == null ? '' : unit || '',''
    ]};
  }
  if (!withEvents) return;
  for (const v of d.events) {
    const g = d.groups.get(v.gid);
    const m = markers.get(v.mid);
    const label = m ? labelOf(m) : v.pendingLocation ? 'Location needed'
      : v.deadCopy?.name ? 'was ' + v.deadCopy.name : 'no marker';
    const q = recordedQuantity(v,g);
    const policy = q ? '' : quantityPolicy(g) === 'zero' ? 'Count as zero' + (g.quantity.unit?' in '+g.quantity.unit:'') : 'Exclude';
    yield {kind:'event', cells:[
      'event','',label,m?.side || '',g?.name || '',v.at,q?.value ?? '',q?.unit || '','','',
      m ? whyIn(d,m) : '',q ? 'Recorded' : 'Not recorded','','','','',policy
    ]};
  }
}

function csvText(d, opts) {
  const lines = [reportHead.map(csvEscape).join(',')];
  for (const row of exportRows(d, opts?.events !== false)) lines.push(row.cells.map(csvEscape).join(','));
  return lines.join('\r\n');
}

/* ---------- IDEA-28 + IDEA-33: the Reports view ----------
   One page that answers the obvious questions. It reads the same filter as everything
   else; the charts are fixed by design (Hu: no chart configuration - CSV is the escape
   hatch for anyone who wants their own). Drawn inline, no libraries. */
/* ============ THE REPORTS PAGE (R2) ============
   Five cards on the events-first layer (docs/reports-plan.md, R1 ruling): totals, activity,
   amounts per unit, breakdowns, the figure. The renderer BAILS WHILE HIDDEN - renderAll calls
   it blind on every save, and the old page paid for that with a throw that killed the seven
   renderers behind it (and the view-change backup flush) whenever Reports was visible. Drawing
   happens on entry, via showView's hook. Charts are strings (chartMarkup), so the page and the
   HTML export share one source the harness can hold. */
let reportUnit = 'day';

/* a dependency-free bar chart as a STRING: ~the old barChart's drawing, label thinning and
   30-bar cap, minus the DOM - one source for the page and the sent HTML file */
/* A CHART THAT CANNOT DRAW EVERYTHING SAYS SO. This took the last 30 buckets and said nothing,
   while the Totals tile beside it counted them all - so 62 days of records drew as 30 bars
   accounting for 32 of them, with the two cards disagreeing and neither admitting it. The bars
   stay capped (560px will not hold 300 of them legibly); what changes is that the omission is
   stated rather than silent. */
function chartMarkup(pairs, opts) {
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const all = pairs || [];
  const maxBars = opts?.maxBars || 30;
  const shown = opts?.top ? all.slice(0, maxBars) : all.slice(-maxBars);
  const dropped = all.length - shown.length;
  if (!shown.some(p => Number.isFinite(p.value))) {
    return '<p class="empty-note">Nothing in view for this chart.</p>';
  }
  // Use percentages for horizontal positions, leaving text and chart
  // height in real CSS pixels. A fixed 560-unit viewBox shrank labels
  // below five pixels on many phones.
  const H = 146, count = shown.length, step = 100 / count;
  const width = Math.min(42, step * .84);
  const max = Math.max(...shown.map(p => p.value ?? 0)) || 1;
  const valueLabel = p => p.value == null ? 'No amount' :
    String(p.value) + (p.missing ? ' (' + p.missing + ' missing counted as zero)' : '');
  const labels = shown.map(p => {
    const chars = Array.from(p.label);
    return chars.length <= 8 ? p.label : chars.slice(0,7).join('') + '…';
  });
  const valueWidth = count * (Math.max(...shown.map(p => String(p.value).length)) * 10 + 6);
  const detail = count > 2 || valueWidth > 160 || shown.some((p,i) => p.label !== labels[i]);
  const summary = shown.map(p => p.label + ' ' + valueLabel(p)).join(', ');
  let out = '<svg width="100%" height="' + (H + 26) + '" class="report-chart" role="img" aria-label="' +
    esc(summary) + '">';
  shown.forEach((p, i) => {
    const h = (H - 20) * (p.value ?? 0) / max;
    const x = (i + .5) * step;
    if (p.value != null) out += '<rect x="' + (x-width/2) + '%" y="' + (H - h) + '" width="' + width + '%" height="' + h +
      '" rx="2" class="chart-bar"><title>' + esc(p.label + ' · ' + valueLabel(p)) + '</title></rect>';
    if (opts?.amounts && p.value === 0) {
      out += '<circle cx="' + x + '%" cy="' + (H - 2) + '" r="2" class="chart-bar"><title>' +
        esc(p.label + ' · ' + valueLabel(p)) + '</title></circle>';
    }
    // Keep the endpoints visible on phones. The complete list remains
    // available by touch, including long names that only fit in a tooltip.
    const edge = count > 2 && (i === 0 || i === count - 1);
    const middle = count > 2 && i === Math.floor((count-1)/2);
    if (edge || middle || count <= 5) {
      const anchor = edge ? (i ? 'end' : 'start') : 'middle';
      const tier = edge || count <= 2 ? '' : middle ? ' chart-mid' : ' chart-wide';
      out += '<text x="' + (edge ? (i ? 100 : 0) : x) + '%" y="' + (H + 19) +
        '" text-anchor="' + anchor + '" class="chart-label' + tier + '">' +
        esc(labels[i]) + '<title>' + esc(p.label) + '</title></text>';
    }
    if (valueWidth <= 500 && p.value != null) {
      const tier = valueWidth > 320 ? ' chart-wide' : valueWidth > 160 ? ' chart-mid' : '';
      out += '<text x="' + x + '%" y="' + (H - h - 6) + '" text-anchor="middle" class="chart-value' + tier + '">' +
        esc(p.value) + '</text>';
    }
  });
  out += '</svg>';
  if (detail) {
    out += '<details class="chart-data"><summary>View values</summary><dl>' +
      shown.map(p => '<dt>' + esc(p.label) + '</dt><dd>' + esc(valueLabel(p)) + '</dd>').join('') +
      '</dl></details>';
  }
  if (dropped > 0) {
    out += '<p class="chart-note">Showing ' + (opts?.top ? 'the top ' : 'the latest ') +
      shown.length + ' of ' + all.length + '.</p>';
  }
  return out;
}

/* the amounts card and the HTML export draw one chart PER UNIT - BUG-63 on screen: two units
   are two series with two headings, never one number */
function unitChartsMarkup(fortnight) {
  const units = Object.keys(fortnight.byUnit);
  if (!units.length) return '<p class="empty-note">No amounts in view.</p>';
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  /* THE DAYS ARE FORMATTED HERE, not guessed at inside chartMarkup. This passed raw ISO keys and
     relied on the chart slicing the first five characters off them; the activity chart has always
     formatted its own, and now both callers do the same thing and read the same way. */
  const day = k => fmtDay(new Date(k + 'T12:00:00'));
  return '<p class="chart-note">A dot marks zero. A gap means no amount.</p>' +
    units.map(u => '<h4 class="rep-unit-h">' + esc(u||'Amounts without a unit') + '</h4>' +
    chartMarkup(fortnight.days.map((k, i) => ({ label: day(k), value: fortnight.byUnit[u][i], missing:fortnight.missing?.[u]?.[i] })), {amounts:true})
  ).join('');
}

function renderReports() {
  const view = $('view-reports');
  if (!view || view.hidden) return;
  const d = reportData();
  const facts = reportFacts(d);
  $('rep-scope').textContent = filterIsOn()
    ? 'filtered: ' + filterChips().map(c => c.label).join(', ') : 'the whole log';
  $('report-empty').hidden = facts.records > 0;

  const grid = $('rf-grid');
  grid.textContent = '';
  const tile = (v, l) => {
    const div = document.createElement('div'); div.className = 'stat';
    const sv = document.createElement('div'); sv.className = 'stat-v'; sv.textContent = String(v);
    const sl = document.createElement('div'); sl.className = 'stat-l'; sl.textContent = l;
    div.appendChild(sv); div.appendChild(sl); grid.appendChild(div);
  };
  /* ONE OF A THING IS ONE THING. The tiles read "1 records" and "1 active markers". */
  const plural = (n, one) => n === 1 ? one : one + 's';
  tile(facts.records, plural(facts.records, 'record'));
  tile(facts.active, plural(facts.active, 'active marker'));
  if (facts.archived) tile(facts.archived, 'archived');
  if (facts.pending) tile(facts.pending, 'location needed');
  if (facts.orphans) tile(facts.orphans, plural(facts.orphans, 'kept orphan'));
  tile(facts.perWeek, 'per week');
  if (facts.first) tile(fmtDay(facts.first) + ' \u2013 ' + fmtDay(facts.last), 'span');
  for (const u of Object.keys(facts.tallyByUnit)) tile(facts.tallyByUnit[u] + ' ' + u, 'total amount');
  $('rep-quantities').hidden = !facts.quantities.length;
  $('rc-quantities').innerHTML = quantityStatsMarkup(facts.quantities);

  for (const [oid, unit] of [['ru-day', 'day'], ['ru-week', 'week'], ['ru-month', 'month']]) {
    const b = $(oid); if (b) b.classList.toggle('active', unit === reportUnit);
  }
  const dayLabel = k => fmtDay(new Date(k + 'T12:00:00'));
  const label = k => reportUnit === 'month' ? k : dayLabel(k);
  $('rc-activity').innerHTML = chartMarkup(
    reportSeries(d.events, reportUnit).map(b => ({ label: label(b.key), value: b.count })));
  $('rc-amounts').innerHTML = unitChartsMarkup(reportFortnight(d.events));

  const perGroup = new Map();
  for (const v of d.events) {
    perGroup.set(v.gid, (perGroup.get(v.gid) || 0) + 1);
  }
  $('rc-groups').innerHTML = chartMarkup(
    [...perGroup.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ label: d.groups.get(k)?.name || 'no medication', value: n })), {top:true});
  $('rc-sides').innerHTML = chartMarkup(
    [{ label: 'front', value: facts.sides.front }, { label: 'back', value: facts.sides.back }]);

  /* the figure card is also exactly what the PNG exports - the RECORD, not the screen */
  /* transparent, so the figure wears the card's own theme; the PNG export keeps its solid
     background because an image file has no card behind it */
  $('rc-figure').innerHTML = reportFigure('front', d) + reportFigure('back', d);
}

function csvEscape(v) {
  // Preserve numeric cells. Keep user-supplied text literal in spreadsheet software.
  const raw = String(v == null ? '' : v);
  const t = typeof v === 'string' && /^[\s\uFEFF]*[=+@-]/.test(raw) ? "'" + raw : raw;
  return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}

/* THE REPORT'S OWN FIGURE: the picture and the table are built from ONE marker list, and the
   picture says what it could not draw rather than leaving the reader to spot the difference.
   An archived marker is not on the body map at all and an unplaced one has no position, so a
   report that lists them cannot show them - which is a fact about the body map, not a
   disagreement, and it belongs in words under the figure. */
function reportFigure(sideName, dIn) {
  const d = dIn || reportData();
  const only = new Set(d.markers.map(m => m.id));
  const markup = stageSvgMarkup(sideName, true, only, d.events);
  /* how many of THIS SIDE's markers the picture could not carry. A marker on the other side is
     not missing - it is on the other figure - so it is not counted here. */
  const mine = d.markers.filter(m => m.side === sideName);
  let drawn = 0;
  const re = /data-id="([^"]+)"/g;
  let hit;
  while ((hit = re.exec(markup))) if (only.has(hit[1])) drawn++;
  const missed = mine.length - drawn;
  const note = missed > 0
    ? '<p class="fig-note">' + missed + ' of these ' + mine.length + ' ' +
      (missed === 1 ? 'is' : 'are') + ' not on the body map.</p>'
    : '';
  return '<figure><figcaption>' + (sideName === 'back' ? 'Back' : 'Front') + '</figcaption>' +
    markup + note + '</figure>';
}

/* the required PNG: the record-true figure through a 2x canvas. The side is the button the
   user pressed; no options panel stands in front of it (R3). */
function runPngExport(sideName) {
  /* THE SAME MARKERS THE FIGURE CARD DRAWS. This asked stageSvgMarkup with no marker set, so the
     button beneath the figure rasterised whatever the MAP would show while the card above it drew
     the report's own list - one page, two answers, which is the fault this whole beat is about.
     It stays opaque: the card's figure is transparent so it wears the card's theme, and an image
     file has no card behind it. */
  const d = reportData();
  const svg = stageSvgMarkup(sideName, false, new Set(d.markers.map(m => m.id)), d.events);
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 800; canvas.height = 1904;          // 2x of the 400x952 figure box
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    canvas.toBlob(png => {
      if (!png) { toast('The image could not be built'); return; }
      shareOrDownload('jabbity-map-' + sideName + '-' + localDay(new Date()) + '.png', png, 'image/png');
    }, 'image/png');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('The image could not be built'); };
  img.src = url;
}

/* ============ THE SENT REPORT (R3) ============
   The old snapshot's four laws kept and now gated: ONE document, ZERO script, NOT restorable
   (the JSON backup is the one way back in), and the table lists the records - now including
   the events and the kept orphans the old table never showed. The charts ride along as the
   same strings the page draws. Light, ink-friendly styling: it is for sending, not for the
   app's theme (R5). */
function reportRows(d) {
  return [...exportRows(d)];
}

function reportHtml() {
  const d = reportData();
  const facts = reportFacts(d);
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const css = 'body{font-family:system-ui,sans-serif;margin:24px;color:#111;background:#fff}' +
    'h1{font-size:22px}h2{font-size:16px;margin:20px 0 6px}h4{margin:12px 0 2px;font-size:13px}' +
    'table{border-collapse:collapse;width:100%;margin-top:16px}.table-wrap{overflow-x:auto}' +
    '.qty-report{border-top:1px solid #ccc;break-inside:avoid;padding-bottom:10px}' +
    '.qty-report p,.qty-report dt{font-size:13px;color:#555;margin:4px 0 0}' +
    '.qty-report dl{display:flex;flex-wrap:wrap;gap:36px;margin:6px 0}.qty-report dd{margin:0;font-weight:bold}' +
    '.qty-report,.rep-unit-h{overflow-wrap:anywhere}' +
    'th,td{border:1px solid #ccc;padding:5px 8px;font-size:13px;text-align:left}' +
    'figure{display:inline-block;margin:0 12px 0 0;text-align:center}' +
    'figure svg{max-width:260px;height:auto}svg.report-chart{max-width:560px;display:block}' +
    '.chart-bar{fill:#888}.chart-label,.chart-value{font-size:12px;fill:#555}' +
    '.chart-data dl{display:grid;grid-template-columns:1fr auto;max-width:560px}' +
    '.meta{color:#555;font-size:13px}' +
    /* SIX CLASSES THIS FILE WRITES AND THIS SHEET DID NOT CARRY. An exported report is one
       self-contained file with no second stylesheet anywhere behind it, so a class with no rule
       here is not "styled elsewhere", it is nothing at all. The table's own distinction - which
       lines are markers and which are the records underneath them - was in the markup and not on
       the page, and four notes meant to read quieter than the body read exactly like it.
       The figure is not part of this: it arrives with its computed styles written onto every
       node, which is what keeps a marker's colour once the file has left the app. */
    '.rt-marker>td:first-child{font-weight:600}' +
    '.rt-event>td:first-child{padding-left:20px;color:#555}' +
    '.rep-unit-h{margin:14px 0 2px;font-size:13px;color:#333}' +
    '.fig-note,.chart-note,.empty-note{color:#555;font-size:12px;margin:4px 0 0}' +
    '@media print{@page{size:landscape}body{margin:0}.table-wrap{overflow:visible}' +
    'table{table-layout:fixed}th,td{font-size:8pt;overflow-wrap:anywhere;padding:2px}' +
    '.rt-event>td:first-child{padding-left:2px}tr{break-inside:avoid}}';
  const rows = reportRows(d);
  const table = '<div class="table-wrap"><table><thead><tr>' + reportHead.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr class="rt-' + r.kind + '">' +
      r.cells.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const label = k => reportUnit === 'month' ? k : fmtDay(new Date(k + 'T12:00:00'));
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Jabbity report</title>' +
    '<style>' + css + '</style></head><body>' +
    '<h1>Jabbity \u2014 report</h1>' +
    '<p class="meta">Made ' + fmtFull(new Date().toISOString()) +
    (filterIsOn() ? ' \u00b7 filtered: ' + esc(filterChips().map(c => c.label).join(', ')) : ' \u00b7 the whole log') +
    ' \u00b7 ' + facts.records + (facts.records === 1 ? ' record' : ' records') +
    ' \u00b7 ' + facts.active + (facts.active === 1 ? ' active marker' : ' active markers') + '</p>' +
    '<div>' +
    reportFigure('front', d) + reportFigure('back', d) +
    '</div>' +
    '<h2>Activity</h2>' + chartMarkup(reportSeries(d.events, reportUnit)
      .map(b => ({ label: label(b.key), value: b.count }))) +
    (facts.quantities.length ? '<h2>Quantities by medication</h2>' + quantityStatsMarkup(facts.quantities) : '') +
    '<h2>Amounts, last 14 days</h2>' + unitChartsMarkup(reportFortnight(d.events)) +
    table + '</body></html>';
}

/* CSV, split and sent. The split is one key function over BOTH row kinds - the old splitPool
   knew only markers, so a split file would have dropped every orphan record. */
function runReportCsv() {
  const d = reportData();
  const withEvents = !$('rep-csv-events') || $('rep-csv-events').checked;
  const split = $('rep-csv-split') ? $('rep-csv-split').value : 'none';
  const stamp = localDay(new Date());
  const keyOf = (gid, at, m) => {
    if (split === 'group') { const g = d.groups.get(gid); return g ? g.name : 'no medication'; }
    if (split === 'side') return m ? m.side : 'no marker';
    if (split === 'month') return String(at).slice(0, 7);
    return 'all';
  };
  const buckets = new Map();
  const into = (k, fn) => {
    /* THE INDEX GOES INTO EVERY BUCKET, because each one is handed to csvText as its own `d` -
       and csvText asks it for reportedIso. A bucket without it walked the record list once per
       marker, per bucket, which is the whole fault multiplied by the number of files written.
       Found by mutation: the row above covered csvText and not this. */
    /* allMarkers rides along for the same reason the index and the whyOf memo do: csvText has to
       be able to name the marker of a record whose marker was filed in a DIFFERENT bucket. */
    if (!buckets.has(k)) buckets.set(k, { markers: [], orphans: [], events: [], groups: d.groups,
                                          ix: d.ix, whyOf: d.whyOf, allMarkers: d.markers });
    fn(buckets.get(k));
  };
  for (const m of d.markers) into(keyOf(m.gid, reportedIso(m, d.ix), m), b => b.markers.push(m));
  const mById = new Map(d.markers.map(m => [m.id, m]));
  for (const v of d.events) {
    const m = mById.get(v.mid);
    into(keyOf(v.gid, v.at, m), b => { b.events.push(v); if (!m) b.orphans.push(v); });
  }
  /* ONE FILE, ONE NAME. The slug was `name.toLowerCase().replace(/[^a-z0-9]+/g, '-')` and nothing
     more, so two groups whose names differ only in punctuation - "Left arm" and "Left-arm" - were
     both written as jabbity-left-arm-<date>.csv. Measured before the fix: five groups, five files,
     four distinct names. A download saves the second as "... (1).csv" with nothing inside saying
     which group it holds; through the share sheet they collide outright. And a group named "!!!"
     slugged to nothing at all, producing "jabbity---<date>.csv".
     So: the edges are trimmed, an empty slug falls back to the bucket's position rather than to
     nothing, and a name already used this run takes a counter. The suffix is on the SLUG, not on
     the date, so the date stays where a reader looks for it. */
  const used = new Set();
  let seat = 0;
  const fileFor = name => {
    seat++;
    if (name === 'all') return 'jabbity-' + stamp + '.csv';
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').replace(/-+$/, '')
      || 'group-' + seat;
    let want = base;
    for (let n = 2; used.has(want); n++) want = base + '-' + n;
    used.add(want);
    return 'jabbity-' + want + '-' + stamp + '.csv';
  };
  const files = [];
  for (const [name, data] of buckets) {
    if (!withEvents && !data.markers.length) continue;
    const blob = new Blob(['\uFEFF', csvText(data, { events: withEvents })], { type: 'text/csv' });
    files.push({name:fileFor(name), blob});
  }
  return shareExports(files);
}

function runReportHtml() {
  return shareOrDownload('jabbity-report-' + localDay(new Date()) + '.html', reportHtml(), 'text/html');
}

function shareOrDownload(name, textOrBlob, mime) {
  const blob = textOrBlob instanceof Blob ? textOrBlob : new Blob([textOrBlob], {type:mime});
  return shareExports([{name,blob}]);
}

// Opening several share sheets concurrently loses all but the first file.
async function shareExports(items) {
  if (!items.length) { toast('Nothing in view to export'); return; }
  try {
    if (window.jabbityShareFiles) {
      if (await window.jabbityShareFiles(items)) toast('Export shared. Check the destination.');
      return;
    }
    if (navigator.share && navigator.canShare) {
      const files = items.map(({name,blob}) => new File([blob], name, {type:blob.type}));
      if (navigator.canShare({files})) {
        await navigator.share({files});
        return;
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (window.jabbityShareFiles) { toast('Unable to share this export. Try again.'); return; }
  }
  for (const {name,blob} of items) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  toast(items.length===1 ? 'Download requested' : 'Check your downloads for all '+items.length+' files');
}

/* ---------- the page wires its own controls ----------
   These ran in app.js, and the moment reports moved out they became four references to
   functions that no longer existed when that line ran. auditLoadOrder named both of them by
   line and refused the build - which is the whole reason it was written before this move. A
   module owns its own wiring, or the split is only half done. $ is app/dom.js:16 and this file
   loads after app/dom.js, so $ is there when these run - it is the POSITION that makes this
   legal, not app.js, which loads after everything here. */
/* R3: the exports are three buttons and two inline options - no panel, no stored run */
$('rep-csv').addEventListener('click', runReportCsv);
$('rep-html').addEventListener('click', runReportHtml);
$('rep-png-front').addEventListener('click', () => runPngExport('front'));
$('rep-png-back').addEventListener('click', () => runPngExport('back'));
/* A45: a querySelectorAll over those four ids with an empty callback stood here - #reports-unit
   is not in the markup at all, and the loop below is what actually wires the other three. */
for (const [id, unit] of [['ru-day', 'day'], ['ru-week', 'week'], ['ru-month', 'month']]) {
  $(id).addEventListener('click', () => {
    reportUnit = unit;
    for (const [oid] of [['ru-day'], ['ru-week'], ['ru-month']]) $(oid).classList.toggle('active', oid === id);
    renderReports();
  });
}

/* THE EXPORT CARD'S TWO SELECTS GOVERN THE WHOLE PAGE - see exportOpts. Neither had a listener,
   so choosing "Archived only" silently changed what every tile and chart counted while the tiles
   went on showing the old answer. A control that changes what is counted repaints what it counts. */
for (const id of ['rep-which', 'rep-hidden']) {
  const el = $(id);
  if (el) el.addEventListener('change', renderReports);
}
