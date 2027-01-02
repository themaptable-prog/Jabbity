/* Style samples use the real rule resolver without ever adding temporary records
   to the log, its slot cache or its groups. Only miniFaceEl, used directly in
   History and the ladder, intentionally ignores hiding and fading. */
'use strict';

const sampleEventIndex = { of: new Map(), latest: new Map() };

function previewMarkerEl(group, rung = 1, count = 3, opts = { compact: true }) {
  const g = group || state.groups[0];
  const circuit = g.type === 'circuit';
  const id = '__preview-' + rung;
  // Include the first day, the rest of that week and markers over a month old.
  const days = rung === 1 ? 0 : rung === 2 ? 2 : Math.max((rung - 2) * 8, rung === count ? 32 : 0);
  const fake = {
    id, created: new Date(Date.now() - days * 864e5).toISOString(),
    side: 'front', x: 50, y: 50, archived: false, label: 'Label',
    [sampleContext]: {
      // Synthetic samples illustrate the three states without touching the log.
      amount: rung === 3 ? '—' : (rung === 2 && g.type !== 'tally' ? '0 ' : '2 ') +
        (g.type === 'tally' ? tallyUnit(g) : g.quantity ? g.quantity.unit||'' : 'mL'),
      group: g, next: circuit && rung === Math.min(count, 3), last: circuit && rung === 2,
      num: String(g.type === 'tally' ? g.tally?.amount || 1 : numberFor(rung, g))
    }
  };
  return miniMarkerCell(fake, rung, count, opts, sampleEventIndex);
}

function previewRow(g, note) {
  const row = document.createElement('div');
  row.className = 'look-preview';
  for (let i = 1; i <= 3; i++) row.appendChild(previewMarkerEl(g, i, 3, {}));
  const t = document.createElement('span');
  t.className = 'look-preview-note';
  t.textContent = note;
  row.appendChild(t);
  return row;
}

function miniFaceEl(e, rung, nIn, ix, resolved) {
  const f = resolved || faceFor(e, rung, true, nIn, ix);
  const s = document.createElement('span');
  s.className = 'mini-marker' + (f.form === 'picture' ? ' emoji' : '');
  if (f.form === 'picture') s.textContent = f.glyph || '';
  else {
    if (f.shape === 'ring') {
      s.style.background = 'transparent';
      s.style.boxShadow = 'inset 0 0 0 0.18em ' + f.colour;
      s.style.color = f.colour;
    } else {
      s.style.background = f.colour;
      s.style.color = textOn(f.colour);
    }
    if (f.shape === 'square') s.style.borderRadius = '22%';
    else if (f.shape === 'triangle') { s.style.borderRadius = '0'; s.style.clipPath = 'polygon(50% 0, 100% 88%, 0 88%)'; }
    else if (f.shape === 'diamond') { s.style.borderRadius = '0'; s.style.clipPath = 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)'; }
    if (f.shape === 'hatch') s.style.backgroundImage = 'repeating-linear-gradient(45deg, transparent 0 3px, ' + textOn(f.colour) + '55 3px 5px)';
    // History already has an amount for its individual record. Do not
    // substitute this marker's most recent amount in that row.
    const on = resolved ? markerNumberAt(f, e) === 'on' : !suppressesNumber(e) && numberAt(f) === 'on';
    s.textContent = f.form === 'symbol' ? f.glyph : on ? (f.num || '') : '';
    if (s.textContent.length > 2) s.style.fontSize = Math.max(7, 24 / s.textContent.length) + 'px';
  }
  return s;
}

function miniMarkerCell(e, rung, nIn, opts, ix) {
  const cell = document.createElement('span');
  cell.className = 'mini-cell';
  const f = faceFor(e, rung, false, nIn, ix);
  cell.dataset.rule = f.rule.rid;
  cell.title = f.rule.name;
  if (f.form === 'hidden' || f.fade >= 100) {
    const empty = document.createElement('span');
    empty.className = 'mini-marker mini-hidden';
    empty.setAttribute('role', 'img');
    empty.setAttribute('aria-label', 'Hidden on the map by ' + f.rule.name);
    empty.textContent = '∕';
    cell.appendChild(empty);
    cell.title += ' · hidden on the map';
    return cell;
  }
  const face = miniFaceEl(e, rung, nIn, ix, f);
  const size = sizeOf(e, f);
  const dim = opts?.compact ? 12 + size * 0.1 : 16 + size * 0.22;
  face.style.width = face.style.height = Math.round(dim) + 'px';
  if (!face.style.fontSize) face.style.fontSize = Math.round(dim * (f.form === 'picture' ? 0.8 : 0.51)) + 'px';
  if (f.fade) cell.style.opacity = String(1 - f.fade / 100);
  if (opts?.compact) {
    cell.appendChild(face);
    return cell;
  }
  const txt = markerTextLines(f, e, state.settings, opts, ix);
  const line = (text, where) => {
    const t = document.createElement('span');
    t.className = 'mini-anno ' + where;
    t.textContent = text;
    return t;
  };
  // SVG stacks the nearest line first, whereas HTML flows from the top.
  for (const a of txt.above.slice().reverse()) cell.appendChild(line(a, 'above'));
  if (txt.centre) {
    const holder = document.createElement('span');
    holder.className = 'mini-centre';
    const value = document.createElement('span');
    value.className = 'mini-quantity';
    value.textContent = txt.centre;
    if (f.shape !== 'ring') {
      value.style.background = f.colour;
      value.style.color = textOn(f.colour);
    }
    holder.append(face, value);
    cell.appendChild(holder);
  } else cell.appendChild(face);
  for (const b of txt.below) cell.appendChild(line(b, 'below'));
  return cell;
}
