/* ---------- THE STYLE PAGE ----------
   Styles and the rules inside them: the library list, the style card, the rule card, and the two
   deletions that have to ask what wears a thing before they take it away.

   THE CLEANEST SURFACE IN THE FILE. 539 lines reaching OUT to four names - renderAll, newRule,
   side and miniMarkerCell - and reached in by three. It was cuttable long before the ladder was;
   it simply is not the biggest, so it waited. renderAll stays in the shell, because repainting
   everything is the shell's job.

   singleSafe travels with it, and it is worth knowing why it reads the way it does: switching a
   style to single truncates its rule list, and it used to do that BEFORE finding out whether it
   could make the copy a single style needs. At the rules cap the copy failed, the toast said
   nothing had happened, and the style had already lost every rule but the first. Feasibility is
   settled before anything is written now. */
'use strict';

/* ---------- THE STYLE PAGE ----------
   A list for finding a style, a card for changing one, and a rule editor beneath that. The
   Groups page taught the idiom and this repeats it deliberately: one thing at a time, the list
   is not a wall of forms. Everything commits on its own change, as every other editor here does.

   THE SAMPLES GO THROUGH THE REAL RESOLVER. A preview drawn by different code from the thing it
   previews is a preview that can lie, and this one has more to get wrong than most: a SET style
   samples as a RUN, because its whole point is that markers differ along it, while a SINGLE
   samples as one marker repeated, because its whole point is that they do not. */
let openStyleSid = null, openRuleRid = null;
let styFitFilter = 'all';   // the list filter - session-only, never stored

function sampleType(st) {
  if (styFitFilter !== 'all' && fitsType(st, styFitFilter)) return styFitFilter;
  if (fitsType(st, 'circuit') && rulesOf(st).some(r => ['nextdue', 'lastused'].includes(r.selector.type))) {
    return 'circuit';
  }
  return st.fits?.[0] || 'series';
}

function styleSampleRow(st, n, inRow) {
  const row = document.createElement('span');
  row.className = inRow ? 'look-chip' : 'look-preview';
  if (!st) return row;
  const turns = rulesOf(st).filter(r => r.selector.type === 'turn').map(r => r.turn.length);
  const count = st.type === 'single' ? 3 : (n || Math.max(5, ...turns));
  const type = sampleType(st);
  // Keep sample IDs, ages, circuit roles and events separate from user records.
  const group = { type, name: 'Medication', styleId: st.sid, start: count, ordering: 'decreasing' };
  for (let i = 1; i <= count; i++) {
    row.appendChild(previewMarkerEl(group, i, count, { compact: inRow, floor: false }));
  }
  return row;
}

/* WHICH RULES CAN NEVER FIRE. A rule below one that already matches every marker it could match
   is dead, and the list says so rather than leaving the user to work it out. The catch-all case
   is the one that matters in practice - an "every marker" rule high in the list shadows
   everything under it - so that is what this answers, exactly and without guessing. */
function deadRules(st) {
  const ids = (st && st.rules) || [];
  const out = [];
  let shadowed = false;
  const seen = new Set();
  for (let i = 0; i < ids.length; i++) {
    const rid = ids[i];
    if (shadowed || seen.has(rid)) { out.push(rid + '#' + i); continue; }
    seen.add(rid);
    const r = ruleById(rid);
    const sel = (r && r.selector) || {};
    /* 'turn' is NOT a catch-all: matchRule requires pos > 0 for it, so an archived marker or a
       tally member - both position 0 - falls straight through and is taken by whatever is
       below. Calling those rules dead invited the user to delete the rule painting every
       archived marker they own.
       A HIDDEN catch-all is not a catch-all either: resolveLook skips hidden rules when offMap
       is set, so the ladder, History, Reports and this page's own samples all reach past it. A
       rule is only reported dead when it is unreachable on EVERY surface. */
    if (sel.type === 'every' && r && r.form !== 'hidden') shadowed = true;
  }
  return out;
}

/* HOW MANY THINGS WEAR THIS STYLE. Counting g.styleId === sid answers a different question:
   a group that names no style still WEARS one, through defaultStyle - and on a fresh install
   that is every group there is, so the styles list called the style the whole app was wearing
   "unused" and put a delete beside it. This asks styleFor, the same function the map asks. */
function wearers(sid) {
  const out = { groups: 0, markers: 0 };
  for (const g of state.groups) {
    const st = styleById(g.styleId) || defaultStyle(g.type);
    if (st && st.sid === sid) out.groups++;
  }
  for (const e of state.entries) if (e.styleId === sid) out.markers++;
  out.total = out.groups + out.markers;
  return out;
}

/* "worn by 3" adding two groups to one marker names a number nothing in the app has. Groups and
   markers are different things and the line says which. */
function wearerText(sid) {
  const w = wearers(sid);
  const bits = [];
  if (w.groups) bits.push(w.groups + ' medication' + (w.groups === 1 ? '' : 's'));
  if (w.markers) bits.push(w.markers + ' marker' + (w.markers === 1 ? '' : 's'));
  return bits.length ? 'worn by ' + bits.join(' and ') : 'unused';
}

function renderStyles() {
  const host = $('sty-list');
  if (!host) return;
  host.textContent = '';
  const detail = $('sty-detail'), rdetail = $('rl-detail');
  const st = openStyleSid ? styleById(openStyleSid) : null;
  if (openStyleSid && !st) openStyleSid = null;            // deleted while open
  /* a rule is only ever reached THROUGH a style, so an open rule with no open style behind it
     would leave the list and the rule card on screen at once. Restoring a backup that holds
     the rule but not the style is the reachable way in. */
  if (!st || !st.rules.includes(openRuleRid)) openRuleRid = null;
  const rule = openRuleRid ? ruleById(openRuleRid) : null;
  if (openRuleRid && !rule) openRuleRid = null;

  host.hidden = !!st;
  $('sty-new-row').hidden = !!st;
  $('sty-filter').hidden = !!st;
  $('ph-styles').classList.toggle('editing-style', !!st);
  detail.hidden = !st || !!rule;
  rdetail.hidden = !rule;

  if (rule) { renderRuleDetail(rule); return; }
  if (st) { renderStyleDetail(st); return; }

  /* THE LIST'S OWN FILTER (Hu, 2026-08-26): browse the styles a group type could be set to.
     Session-only, like the body page's Shown chips - which styles exist is the store's, which
     you are looking at is yours for the afternoon. A chip shows fitted AND open styles, because
     that is exactly the offer the group's picker would make. */
  const fRow = $('sty-filter');
  if (fRow) {
    fRow.textContent = '';
    for (const [v, t] of [['all', 'All'], ['series', 'For series'], ['circuit', 'For circuits'],
                          ['countdown', 'For countdowns'], ['tally', 'For tallies']]) {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'btn small' + (styFitFilter === v ? ' primary' : '');
      c.textContent = t;
      c.setAttribute('aria-pressed', String(styFitFilter === v));
      c.addEventListener('click', () => { styFitFilter = v; renderStyles(); });
      fRow.appendChild(c);
    }
  }
  for (const x of state.styles) {
    if (styFitFilter !== 'all' && !fitsType(x, styFitFilter)) continue;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'grp-item'; b.dataset.sid = x.sid;
    /* the groups list's own shape: a leading face, a column that takes the free width and
       truncates, then the chevron. Without the middle column the name and its sub-line lay
       out SIDE BY SIDE, because .grp-item is a row-direction flex. */
    const mid = document.createElement('span');
    mid.className = 'grp-item-mid';
    const name = document.createElement('span');
    name.className = 'grp-item-name'; name.textContent = x.name;
    const sub = document.createElement('span');
    sub.className = 'grp-item-sub';
    sub.textContent = x.type + ' · ' + x.rules.length + ' rule' + (x.rules.length === 1 ? '' : 's')
      + ' · ' + wearerText(x.sid)
      + (x.inCycle ? ' · offered to new medications' : '');
    mid.append(name, sub);
    const chev = document.createElement('span');
    chev.className = 'grp-item-chev'; chev.textContent = '›';
    b.append(styleSampleRow(x, 4, true), mid, chev);
    b.addEventListener('click', () => openStyleDetail(x.sid, true));
    host.appendChild(b);
  }
}

function renderStyleDetail(st) {
  $('sty-detail-name').textContent = st.name;
  $('sty-name').value = st.name;
  $('sty-type').value = st.type;
  $('sty-incycle').checked = !!st.inCycle;
  for (const cb of $('sty-fits').querySelectorAll('button[data-fit]')) {
    cb.checked = Array.isArray(st.fits) && st.fits.includes(cb.getAttribute('data-fit'));
  }
  $('sty-erase').hidden = state.styles.length <= 1;   // there is always one style
  const body = $('sty-detail-body');
  body.textContent = '';
  body.appendChild(styleSampleRow(st));
  const guide = document.createElement('div');
  guide.className = 'grp-status';
  guide.textContent = !st.rules.length ? 'No rules yet. Add a rule to change the basic marker.'
    : st.type === 'single' ? 'One rule for every marker. Tap it to edit.'
    : 'The first matching rule wins. Tap a rule to edit it or use the arrows to change the order.';
  body.appendChild(guide);
  $('sty-rule-add').hidden = st.type === 'single' && st.rules.length > 0;
  const dead = new Set(deadRules(st));
  st.rules.forEach((rid, i) => {
    const r = ruleById(rid);
    if (!r) return;
    const row = document.createElement('div');
    /* a duplicate is reported by POSITION (rid#i), because only the second appearance is
       dead - matching on the rid alone dulled the live top copy as well */
    const isDead = dead.has(rid + '#' + i);
    row.className = 'rule-row' + (isDead ? ' is-inert' : '');
    const no = document.createElement('span');
    no.className = 'cycle-ord'; no.textContent = String(i + 1);
    const open = document.createElement('button');
    open.type = 'button'; open.className = 'btn small';
    /* the button carries the NAME and the line under it carries what the rule DOES. Both in
       the button read doubled - the shipped rules are named after their own selectors, so
       'The newest one - the newest one' was what the page actually drew. */
    open.textContent = r.name;
    open.dataset.ruleIndex = i;
    open.addEventListener('click', () => openRuleDetail(rid, null, i));
    const why = document.createElement('span');
    why.className = 'grp-status';
    why.textContent = isDead
      ? 'Skipped because an earlier rule already matches'
      : selectorText(r) + ' · ' + lookText(r) + (stylesUsing(rid).length > 1 ? ' · shared' : '');
    why.id = 'rule-summary-' + i;
    open.setAttribute('aria-describedby', why.id);
    const sp = document.createElement('span'); sp.className = 'spacer';
    const up = document.createElement('button');
    up.type = 'button'; up.className = 'btn small'; up.textContent = '↑';
    up.disabled = i === 0;
    up.addEventListener('click', () => moveRule(st, i, i - 1));
    const down = document.createElement('button');
    down.type = 'button'; down.className = 'btn small'; down.textContent = '↓';
    down.disabled = i === st.rules.length - 1;
    down.addEventListener('click', () => moveRule(st, i, i + 1));
    const off = document.createElement('button');
    off.type = 'button'; off.className = 'btn small'; off.textContent = '×';
    up.setAttribute('aria-label', 'Move ' + r.name + ' up');
    down.setAttribute('aria-label', 'Move ' + r.name + ' down');
    off.title = 'Remove ' + r.name + ' from this style';
    off.setAttribute('aria-label', off.title);
    off.addEventListener('click', () => {
      st.rules.splice(i, 1);
      /* a rule is only reachable through a style that lists it: taking it out of the last one
         does not keep it for later, it hides it forever. */
      collectOrphanRules();
      save(); renderAll();
      toastU('Removed “' + r.name + '” from ' + st.name);
    });
    row.append(no, open, why, sp, up, down, off);
    body.appendChild(row);
  });
}

function moveRule(st, i, j) {
  if (j < 0 || j >= st.rules.length) return;
  const [v] = st.rules.splice(i, 1);
  st.rules.splice(j, 0, v);
  save(); renderAll();
}

/* the words a selector reads as, used by the rule list and the rule's own head */
/* what a rule DOES, in a phrase: the row above it says which markers it takes, this says what
   they end up looking like. Without it a live rule's line was blank - only a dead one had
   anything to say, which made the reachable rules the silent ones. */
function lookText(r) {
  const bits = [];
  if (r.form === 'hidden') return 'not drawn';
  /* only a TURN rule deals its list out - paintRule gates on selector.type, so a stale turn
     list under any other selector paints nothing and must not be described. A symbol-form turn
     rule deals glyphs, not colours, so it does not get called colours either. */
  const dealing = r.selector && r.selector.type === 'turn' && (r.turn || []).length > 1;
  if (dealing) bits.push(r.turn.length + (r.form === 'shape' ? ' colours' : ' faces') + ' in turn');
  if (r.form === 'symbol') bits.push(dealing ? 'symbols' : 'symbol ' + (r.symbol || SYMBOLS[0]));
  else if (r.form === 'picture') bits.push(dealing ? 'pictures' : 'picture ' + (r.picture || EMOJI[0]));
  else bits.push((r.shape || 'circle'));
  if (r.fade > 0) bits.push('faded ' + r.fade + '%');
  const a = r.anno || {};
  /* the vocabularies say 'none', not 'off' - and 'none' is truthy, so testing !== 'off' made
     every rule in the app claim it drew a label and a date. NUM_AT alone uses 'off'. */
  if (a.number && a.number !== 'off') bits.push('numbered');
  if (a.quantity && a.quantity !== 'off') bits.push('last amount');
  if (a.caption && a.caption !== 'none') bits.push('labelled');
  if (a.stamp && a.stamp !== 'none') bits.push('dated');
  return bits.join(', ');
}

/* 1st, 2nd, 3rd, 4th ... 11th, 21st. The three-way ternary this replaces read "every 1th" for
   the commonest value of all and "every 21th" past twenty. */
function ordinal(n) {
  const v = Math.abs(Math.round(n || 0));
  const tens = v % 100, ones = v % 10;
  const suf = (tens >= 11 && tens <= 13) ? 'th'
            : ones === 1 ? 'st' : ones === 2 ? 'nd' : ones === 3 ? 'rd' : 'th';
  return v + suf;
}

function selectorText(r) {
  const sel = (r && r.selector) || {};
  const n = sel.n || 1;
  const unit = n === 1 ? (sel.unit || '').replace(/s$/, '') : sel.unit;
  switch (sel.type) {
    case 'every':    return 'every marker';
    case 'first':    return 'the newest one';
    case 'last':     return 'the oldest one';
    case 'firstn':   return 'the newest ' + n;
    case 'pastn':    return 'past the newest ' + n;
    case 'everynth': return 'every ' + ordinal(n);
    case 'turn':     return 'in turn';
    case 'older':    return 'older than ' + n + ' ' + unit;
    case 'within':   return 'within the last ' + n + ' ' + unit;
    case 'archived': return 'archived';
    case 'nextdue':  return 'the next site due';
    case 'lastused': return 'the site used last';
    default:         return sel.type;
  }
}

const SELECTOR_OPTS = [
  ['every', 'Every marker'], ['first', 'The newest one'], ['last', 'The oldest one'],
  ['firstn', 'The newest N'], ['pastn', 'Past the newest N'], ['everynth', 'Every Nth'],
  ['turn', 'In turn'], ['older', 'Older than'], ['within', 'Within the last'],
  ['archived', 'Archived'], ['nextdue', 'The next site due'], ['lastused', 'The site used last']
];

const FORM_OPTS = [['shape', 'A shape'], ['symbol', 'A symbol'], ['picture', 'A picture'],
                   ['hidden', 'Hidden']];

const CAPTION_OPTS = [['none', 'Nothing'], ['marker', 'The marker’s label'],
                      ['group', 'The medication’s name'],
                      ['markerElseGroup', 'The marker’s label, else the medication’s name']];

const STAMP_OPTS = [['none', 'Nothing'], ['date', 'The date'], ['time', 'The time'],
                    ['both', 'The date and time']];

const NUM_OPTS = [['off', 'Not shown'], ['above', 'Above the marker'],
                  ['below', 'Below the marker'], ['on', 'On the marker']];

function fillSel(el, opts, val) {
  if (!el) return;
  el.textContent = '';
  for (const [v, t] of opts) {
    const o = document.createElement('option'); o.value = v; o.textContent = t; el.appendChild(o);
  }
  el.value = val;
}

// Keep the current style in view. The same rule can appear at different positions
// in several styles, and its neighbours can completely change the sample.
function ruleContext(r) {
  const st = styleById(openStyleSid);
  const pv = $('rl-preview');
  pv.textContent = '';
  if (!st) return;
  const row = styleSampleRow(st);
  pv.appendChild(row);
  const message = document.createElement('span');
  message.className = 'look-preview-note';
  const won = [...row.children].filter(el => el.dataset.rule === r.rid);
  for (const el of won) el.classList.add('rule-match');
  const type = sampleType(st);
  let note = st.name + ' · ' + type + ' sample';
  if (won.length && (r.form === 'hidden' || r.fade === 100)) note += ' · hidden on the map';
  if (!won.length) {
    if (deadRules(st).includes(r.rid + '#' + st.rules.indexOf(r.rid))) note += ' · blocked by a rule above';
    else if (['nextdue', 'lastused'].includes(r.selector.type) && type !== 'circuit') note += ' · needs a circuit';
    else if (type === 'tally' && POSITIONAL.includes(r.selector.type)) note += ' · tallies have no position';
    else if (r.selector.type === 'archived') note += ' · archived markers appear in History';
    else note += ' · no sample markers match this rule';
  }
  message.textContent = note;
  pv.appendChild(message);
}

// newRule reserves a unique name and id. Cleaning the copy detaches its nested
// selector, annotations and colour sequence as well as its top-level fields.
function copyStyleRule(r) {
  const fresh = newRule(r.name + ' copy');
  if (!fresh) return null;
  const { rid, name, created } = fresh;
  Object.assign(fresh, Jab.clean('rule', { ...r, rid, name, created }));
  return fresh;
}

function duplicateStyle(source) {
  if (!source) return;
  const ids = [...new Set(source.rules)];
  if (ids.some(id => !ruleById(id))) {
    toast('A rule is missing. Restore it or remove it from the style before duplicating.');
    return;
  }
  if (state.rules.length + ids.length > MAX_RULES_LIB) {
    toast('This copy needs ' + ids.length + ' free rule slots. There are ' + (MAX_RULES_LIB - state.rules.length) + ' available.');
    return;
  }
  const copy = newStyle(source.name + ' copy', source.type);
  if (!copy) return;
  // A duplicated style must never change the defaults of existing groups.
  copy.fits = [...source.fits];
  const copies = new Map(ids.map(id => [id, copyStyleRule(ruleById(id)).rid]));
  copy.rules = source.rules.map(id => copies.get(id));
  openStyleSid = copy.sid;
  openRuleRid = null;
  save(); renderAll(); scrollStyleEditor();
  toastU('Copied the style and its rules. Assign it in Medications.');
}

function renderRuleSharing(r) {
  const panel = $('rl-sharing');
  const owners = stylesUsing(r.rid);
  const st = styleById(openStyleSid);
  const others = owners.filter(x => x !== st);
  panel.textContent = '';
  panel.hidden = !others.length;
  $('rl-erase').textContent = others.length ? 'Delete from all styles…' : 'Delete rule…';
  if (!others.length) return;
  const help = document.createElement('span');
  help.textContent = 'Edits also change ' + others.map(x => x.name).join(', ') + '.';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'btn small';
  copy.textContent = 'Make a separate copy';
  copy.addEventListener('click', () => {
    const fresh = copyStyleRule(r);
    if (!fresh) return;
    st.rules = st.rules.map(id => id === r.rid ? fresh.rid : id);
    openRuleRid = fresh.rid;
    save(); renderAll();
    toastU('Now editing a copy for ' + st.name);
  });
  panel.append(help, copy);
}

function renderRuleDetail(r) {
  $('rl-detail-name').textContent = r.name;
  $('rl-name').value = r.name;
  const sel = r.selector || {};
  fillSel($('rl-selector'), SELECTOR_OPTS, sel.type);
  fillSel($('rl-unit'), UNITS.map(u => [u, u]), sel.unit);
  $('rl-n').value = String(sel.n || 1);
  fillSel($('rl-form'), FORM_OPTS, r.form);
  fillSel($('rl-shape'), SHAPES.map(x => [x, x]), r.shape);
  $('rl-face').value = r.form === 'picture' ? (r.picture || EMOJI[0]) : (r.symbol || SYMBOLS[0]);
  $('rl-colour').value = r.colour;
  $('rl-size').value = String(r.size);
  $('rl-fade').value = String(r.fade);
  fillSel($('rl-caption'), CAPTION_OPTS, r.anno.caption);
  fillSel($('rl-stamp'), STAMP_OPTS, r.anno.stamp);
  const positions = [['above', 'Above'], ['below', 'Below']];
  fillSel($('rl-caption-at'), positions, r.anno.captionAt);
  fillSel($('rl-stamp-at'), positions, r.anno.stampAt);
  fillSel($('rl-next'), [['none','Not shown'],['relative','Time remaining / overdue'],['dateTime','Scheduled date and time'],['date','Scheduled date only'],['time','Scheduled time only'],['both','Time remaining + date/time']], r.anno.next || 'none');
  fillSel($('rl-next-scope'), [['auto','Automatic by medication type'],['marker','This marker only'],['group','Next activity for the medication'],['groupAny','Any reminder for the medication']], r.anno.nextScope || 'auto');
  fillSel($('rl-next-basis'), [['actionable','Next actionable (due first)'],['future','Upcoming only']], r.anno.nextBasis || 'actionable');
  fillSel($('rl-next-at'), positions, r.anno.nextAt || 'below');
  fillSel($('rl-number'), NUM_OPTS, r.anno.number);
  fillSel($('rl-quantity'), NUM_OPTS, r.anno.quantity || 'off');
  syncRuleForm(r);
  renderRuleSharing(r);
  ruleContext(r);
}

/* WHAT A SELECTOR AND A FORM MAKE IRRELEVANT. A count means nothing to "every marker", a unit
   means nothing to a position, a shape means nothing to a picture, and a number drawn ON the
   marker means nothing where the face is a glyph - so those controls disable themselves and
   say why, rather than being offered and quietly ignored. */
/* THE FACES AN "IN TURN" RULE DEALS OUT, IN ORDER. One editor, whatever the form: ordered rows,
   reorder by the arrows or by dragging a row, remove at the x (never below one), and an add
   control at the end - a swatch under a shape, the shipped faces not yet playing under a symbol
   or a picture. The order you see is the order the map deals.

   This is the Q7 editor that served the three app-wide sequences until they collapsed into the
   rule. It kept its grammar: immediate write, and the arrows hand focus back so a keyboard
   reorder does not dump focus on the document at every step. */
function turnEditor(r) {
  const host = $('rl-turn');
  if (!host) return;
  host.textContent = '';
  const list = r.turn;
  const colour = r.form === 'shape';
  const vocab = r.form === 'picture' ? EMOJI : SYMBOLS;
  const isRow = c => {
    const cls = String((c && c.className) || '');
    return cls.includes('cycle-row') && !cls.includes('cycle-add');
  };
  const commit = () => {
    Object.assign(r, Jab.clean('rule', r));
    save(); renderAll();
  };
  const move = (i, j, focusCls) => {
    if (j < 0 || j >= list.length || j === i) return;
    const [v] = list.splice(i, 1);
    list.splice(j, 0, v);
    commit();
    if (focusCls) {
      const h2 = $('rl-turn');
      const r2 = h2 ? [...h2.children].filter(isRow)[j] : null;
      const b = r2 && r2.querySelector('.' + focusCls);
      if (b && b.focus) b.focus();
    }
  };
  list.forEach((v, i) => {
    const row = document.createElement('div');
    row.className = 'cycle-row';
    const grip = document.createElement('span');
    grip.className = 'cycle-grip'; grip.textContent = '\u2807';
    const no = document.createElement('span');
    no.className = 'cycle-ord'; no.textContent = String(i + 1);
    const face = document.createElement(colour ? 'input' : 'span');
    if (colour) {
      face.type = 'color';
      face.value = HEX.test(v) ? v : r.colour;
      face.setAttribute('aria-label', 'Colour ' + (i + 1));
      face.addEventListener('input', () => {
        list[i] = face.value;
        ruleContext(r);
        renderStage();
        saveCoalesced();
      });
      face.addEventListener('change', () => { list[i] = face.value; commit(); });
    } else {
      face.className = 'face-btn emoji';
      face.textContent = v;
    }
    const sp = document.createElement('span'); sp.className = 'spacer';
    const up = document.createElement('button');
    up.type = 'button'; up.className = 'btn small cycle-up'; up.textContent = '\u2191';
    up.disabled = i === 0;
    up.addEventListener('click', () => move(i, i - 1, 'cycle-up'));
    const down = document.createElement('button');
    down.type = 'button'; down.className = 'btn small cycle-down'; down.textContent = '\u2193';
    down.disabled = i === list.length - 1;
    down.addEventListener('click', () => move(i, i + 1, 'cycle-down'));
    const off = document.createElement('button');
    off.type = 'button'; off.className = 'btn small danger'; off.textContent = '\u00d7';
    up.setAttribute('aria-label', 'Move position ' + (i + 1) + ' up');
    down.setAttribute('aria-label', 'Move position ' + (i + 1) + ' down');
    off.setAttribute('aria-label', 'Remove position ' + (i + 1));
    off.disabled = list.length <= 1;
    off.addEventListener('click', () => {
      if (list.length <= 1) { toast('Keep at least one face \u2014 a turn with none deals nothing'); return; }
      list.splice(i, 1); commit();
    });
    /* drag a row to reorder - the arrows remain the keyboard path. pointercancel MUST tear down
       too: a cancelled drag that left these document listeners armed would let a later
       unrelated tap commit a reorder nobody made. */
    grip.addEventListener('pointerdown', evt => {
      evt.preventDefault();
      /* a TAP is not a drag. Without a threshold the drop landed wherever the pointer already
         was, so tapping the top half of a grip moved that row up one place and said nothing.
         pointerId is carried so a second finger's release cannot commit this finger's row. */
      const id = evt.pointerId;
      const y0 = evt.clientY;
      let dragging = false;
      const onMove = mv => {
        if (mv.pointerId !== undefined && mv.pointerId !== id) return;
        if (!dragging && Math.abs(mv.clientY - y0) < 6) return;
        dragging = true;
        row.classList.add('dragging');
      };
      const cleanup = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', cleanup);
        row.classList.remove('dragging');
      };
      const onUp = uv => {
        if (uv.pointerId !== undefined && uv.pointerId !== id) return;
        cleanup();
        if (!dragging) return;              // a tap reorders nothing
        const h2 = $('rl-turn');
        if (!h2) return;
        const rows = [...h2.children].filter(isRow);
        if (!rows.includes(row)) return;    // the editor was rebuilt mid-drag; this drop is stale
        let target = 0;
        rows.forEach((rEl, j) => {
          const rc = rEl.getBoundingClientRect();
          if (uv.clientY > rc.top + rc.height / 2) target = j;
        });
        move(i, target);
      };
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', cleanup);
    });
    row.append(grip, no, face, sp, up, down, off);
    host.appendChild(row);
  });
  const addRow = document.createElement('div');
  addRow.className = 'cycle-row cycle-add';
  const full = () => list.length >= Jab.limits.MAX_TURN;
  if (colour) {
    const pickerEl = document.createElement('input');
    pickerEl.type = 'color'; pickerEl.value = '#14b8a6';
    pickerEl.setAttribute('aria-label', 'New colour');
    const add = document.createElement('button');
    add.type = 'button'; add.className = 'btn small'; add.textContent = 'Add this colour';
    add.addEventListener('click', () => {
      if (full()) { toast('That is the most faces a turn can deal (' + Jab.limits.MAX_TURN + ')'); return; }
      list.push(pickerEl.value); commit();
    });
    addRow.append(pickerEl, add);
  } else {
    for (const v of vocab) {
      // Repeated symbols are useful for patterns such as A, A, B.
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'face-btn emoji'; b.textContent = v;
      b.title = 'Add to the sequence';
      b.addEventListener('click', () => {
        if (full()) { toast('That is the most faces a turn can deal (' + Jab.limits.MAX_TURN + ')'); return; }
        list.push(v); commit();
      });
      addRow.appendChild(b);
    }
  }
  // a full vocabulary leaves nothing to add - an empty dashed strip explains nothing
  if (addRow.children.length) host.appendChild(addRow);
}

/* the shelf: the symbol glyphs or the picture set, each a press that writes the rule's face.
   The glyphs are unicode drawn as SVG text in the rule's colour on the map - which is what made
   them feel like colourable shapes - so the shelf paints each button in that colour too. */
function renderFaceShelf(r) {
  const host = $('rl-faces');
  host.textContent = '';
  const pic = r.form === 'picture';
  const shelf = pic ? EMOJI : SYMBOLS;
  const current = pic ? r.picture || EMOJI[0] : r.symbol || SYMBOLS[0];
  for (const v of shelf) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'face-btn' + (pic ? ' emoji' : '') + (current === v ? ' active' : '');
    b.textContent = v;
    b.setAttribute('aria-pressed', String(current === v));
    if (!pic) {
      b.style.background = r.colour || BASE_COLOUR;
      b.style.color = textOn(r.colour || BASE_COLOUR);
    }
    b.addEventListener('click', () => {
      if (pic) r.picture = v; else r.symbol = v;
      Object.assign(r, Jab.clean('rule', r));
      save(); renderAll();
    });
    host.appendChild(b);
  }
}

function syncRuleForm(r) {
  const t = $('rl-selector').value, form = $('rl-form').value;
  const needsN = ['firstn', 'pastn', 'everynth', 'older', 'within'].includes(t);
  const needsUnit = ['older', 'within'].includes(t);
  $('rl-n-wrap').hidden = !needsN;
  $('rl-unit-wrap').hidden = !needsUnit;
  $('rl-n-label').textContent = needsUnit ? 'How long' : 'How many';
  const hidden = form === 'hidden';
  $('rl-paint-row').hidden = hidden;
  // A symbol is drawn on a coloured shape. A picture uses neither. A turn
  // sequence owns its glyphs or colours, so show only the controls that act on it.
  const dealing = t === 'turn' && !hidden;
  const usingList = dealing && r.turn.length > 0;
  $('rl-shape-wrap').hidden = hidden || form === 'picture';
  $('rl-face-wrap').hidden = form !== 'picture' || usingList;
  $('rl-face-label').textContent = 'Any emoji';
  $('rl-face').maxLength = 8;
  $('rl-faces').hidden = hidden || form === 'shape' || usingList;
  if (!$('rl-faces').hidden) renderFaceShelf(r);
  $('rl-turn-wrap').hidden = !dealing;
  $('rl-colour-wrap').hidden = form === 'picture' || (usingList && form === 'shape');
  $('rl-annotations').hidden = hidden;
  $('rl-caption-at').closest('label').hidden = r.anno.caption === 'none';
  $('rl-stamp-at').closest('label').hidden = r.anno.stamp === 'none';
  const noNext = !r.anno.next || r.anno.next === 'none';
  for (const id of ['rl-next-scope','rl-next-basis','rl-next-at']) $(id).closest('label').hidden = noNext;
  $('rl-next-help').hidden = noNext;
  $('rl-next-help').textContent='Automatic uses a linked marker/record reminder when available; Series and Countdown otherwise show the medication’s next activity. Circuit and Tally show only known sites. Upcoming only excludes due or overdue times; unresolved turns do not predict later sites. Recorded timestamps are separate. A dash means no known time.';
  const single = stylesUsing(r.rid).some(x => x.type === 'single');
  for (const option of $('rl-selector').options) {
    option.disabled = single && POSITIONAL.includes(option.value);
  }
  if (dealing && r) turnEditor(r);
  // Preserve the stored position across a change of form. The map, preview
  // and controls all describe the same temporary placement.
  const amount = $('rl-quantity'), number = $('rl-number');
  const both = form === 'shape' && amount.value === 'on' && number.value === 'on';
  for (const [select, fallback] of [[number, 'Above'], [amount, 'Below']]) {
    const on = select.querySelector('option[value="on"]');
    on.disabled = form !== 'shape';
    on.textContent = on.disabled ? (select.value === 'on' ? fallback + ' (automatic)' : 'On the marker (shapes only)')
      : select === number && both ? 'Above (automatic)' : 'On the marker';
  }
  amount.setAttribute('aria-describedby', 'rl-quantity-help');
  $('rl-quantity-help').textContent =
    'Shows the latest record at each site. A dash means no amount was recorded. Zero stays visible.' +
    (both ? ' The number moves above the amount.' : '') +
    (r.anno.quantity !== 'off' && sampleType(styleById(openStyleSid)) === 'tally' ?
      ' On a Tally, this is separate from the next tap amount and running total.' : '');
}

function scrollStyleEditor() {
  if ($('view-settings').hidden) return;
  if ($('set-search').value) showSetPage('Styles');
  else $('app-main').scrollTop = 0;
}

let styleListPosition = null;
let rulePosition = null;

function openStyleDetail(sid, fromList = false) {
  styleListPosition = fromList ? $('app-main').scrollTop : null;
  openStyleSid = sid; openRuleRid = null;
  renderStyles(); scrollStyleEditor();
}

function closeStyleDetail() {
  const sid = openStyleSid;
  openStyleSid = null; openRuleRid = null;
  renderStyles(); scrollStyleEditor();
  if (styleListPosition !== null && !$('view-settings').hidden && !$('set-styles').hidden) {
    $('app-main').scrollTop = styleListPosition;
    const row = [...$('sty-list').children].find(node => node.dataset.sid === sid);
    row?.focus({preventScroll:true});
  }
  styleListPosition = null;
}

/* a rule is only ever reached THROUGH a style, and renderStyles now enforces that - so opening
   one names the style it is being opened from rather than relying on the caller having set it. */
function openRuleDetail(rid, sid, index) {
  rulePosition = index == null ? null : {index, top:$('app-main').scrollTop};
  openRuleRid = rid;
  if (sid) openStyleSid = sid;
  if (!styleById(openStyleSid)?.rules.includes(rid)) {
    const host = state.styles.find(x => x.rules.includes(rid));
    if (host) openStyleSid = host.sid;
  }
  renderStyles(); scrollStyleEditor();
}

function closeRuleDetail() {
  openRuleRid = null;
  renderStyles(); scrollStyleEditor();
  if (rulePosition && !$('view-settings').hidden && !$('set-styles').hidden) {
    $('app-main').scrollTop = rulePosition.top;
    const button = $('sty-detail-body').querySelector('[data-rule-index="' + rulePosition.index + '"]');
    button?.focus({preventScroll:true});
  }
  rulePosition = null;
}

/* DELETING NEVER LOSES A LOOK. A style's wearers fall back to the default one; a rule leaves
   the styles that listed it, and if that empties a style the floor shows through. Neither can
   leave a marker with nothing to draw, which is what the floor is for. */
/* A RULE IS ONLY REACHABLE THROUGH A STYLE THAT LISTS IT. There is no rule library, so a rule
   in no style is not "kept for later" - it is invisible, uneditable, undeletable, and it still
   counts against MAX_RULES. Deleting a style with three rules used to strand all three; enough
   of that and the 200 cap became a door that only shuts. Whatever drops a rule from a list
   calls this afterwards. */
/* every path that drops a rule from a style's list ends here */
function collectOrphanRules() {
  const live = new Set();
  for (const x of state.styles) for (const rid of x.rules) live.add(rid);
  const before = state.rules.length;
  state.rules = state.rules.filter(r => live.has(r.rid));
  return before - state.rules.length;
}

/* THE SINGLE STYLE'S TWO PROMISES, kept at the boundaries rather than papered over in the
   preview: it holds ONE rule, and that rule does not read a marker's position. Enforcing it
   here is what makes the card's three identical sample markers true of the map as well.
   A rule is SHARED, so a positional rule cannot simply be rewritten - it is copied, and the
   single style takes the copy. The set styles that were using it are left alone. */
function singleSafe(st) {
  if (!st || st.type !== 'single') return 0;
  /* FEASIBILITY FIRST, THEN THE CHANGE. This truncated the list and only afterwards found out
     whether it could make the copy a single style needs - and at the rules cap newRule returns
     null, so the escape below restored st.type but NOT st.rules. The toast said "No room, delete
     a rule first" and the select snapped back to Set while the style had already lost every rule
     but the first, every marker wearing it had repainted, and the handler saved it.
     A switch that reports it did not happen must not have happened. The head rule is the same
     one before and after the truncation, so whether a copy is needed - and whether there is room
     for it - can both be answered before anything is written. */
  const head = st.rules[0] ? ruleById(st.rules[0]) : null;
  const needsCopy = !!head && (head.selector || {}).type !== 'every';
  if (needsCopy && state.rules.length >= MAX_RULES_LIB) {
    /* at the rules cap there is nowhere to put the copy. Rather than leave the style claiming to
       be single while it is not, the switch does not happen - and now nothing of it happened. */
    st.type = 'set';
    return -1;
  }
  let changed = 0;
  if (st.rules.length > 1) { st.rules = st.rules.slice(0, 1); changed++; }
  const rid = st.rules[0];
  const r = rid ? ruleById(rid) : null;
  if (r && (r.selector || {}).type !== 'every') {
    const copy = newRule(r.name + ' (every marker)', 'every');
    if (!copy) {
      /* unreachable now that the room is checked above, and kept as the belt to that braces:
         newRule has other reasons to refuse than the cap, and a half-applied style is the one
         outcome this function must never produce. */
      st.rules = st.rules.length > 1 ? st.rules : st.rules.slice();
      st.type = 'set';
      return -1;
    }
    if (copy) {
      for (const k of ['form', 'shape', 'symbol', 'picture', 'colour', 'size', 'fade'])
        copy[k] = r[k];
      if (r.selector.type === 'turn' && r.turn.length) {
        if (r.form === 'shape' && HEX.test(r.turn[0])) copy.colour = r.turn[0];
        if (r.form === 'picture') copy.picture = r.turn[0];
        if (r.form === 'symbol') copy.symbol = r.turn[0];
      }
      copy.anno = Object.assign({}, r.anno);
      Object.assign(copy, Jab.clean('rule', copy));
      st.rules = [copy.rid];
      changed++;
    }
  }
  /* this drops rules from a list like any other path, so it clears up after itself like any
     other path - the rules cut off the end of the list are in no style now */
  if (changed) collectOrphanRules();
  return changed;
}

/* the styles a rule appears in besides this one - a rule is shared, so taking it out of the
   list in front of you can rewrite a style you have never opened. */
const stylesUsing = rid => state.styles.filter(x => x.rules.includes(rid));

function deleteStyle(sid) {
  if (state.styles.length <= 1) { toast('Keep at least one style'); return false; }
  const st = styleById(sid);
  const w = st ? wearers(sid) : { groups: 0, markers: 0 };
  const wore = w.groups;
  /* the rules THIS style is about to strand, counted before the sweep - collectOrphanRules is
     global, so crediting its whole return to this delete would report rules that had been left
     behind by something else entirely */
  const mine = st ? st.rules.slice() : [];
  state.styles = state.styles.filter(x => x.sid !== sid);
  for (const g of state.groups) if (g.styleId === sid) g.styleId = null;
  for (const e of state.entries) if (e.styleId === sid) e.styleId = null;
  collectOrphanRules();
  const freed = mine.filter(rid => !ruleById(rid)).length;
  if (openStyleSid === sid) openStyleSid = null;
  save(); renderAll();
  /* IT COUNTED GROUPS ONLY, and it strips MARKERS in the same sweep two lines above. While
     nothing could give a marker a style of its own that undercount was invisible; the moment the
     picker exists, "nothing wore it" becomes a lie about markers it has just stripped. */
  const bits = [];
  if (wore) bits.push(wore + ' medication' + (wore === 1 ? '' : 's'));
  if (w.markers) bits.push(w.markers + ' marker' + (w.markers === 1 ? '' : 's'));
  const one = bits.length === 1 && (wore === 1 || w.markers === 1);
  toastU('Style deleted — ' + (bits.length
      ? bits.join(' and ') + ' now follow' + (one ? 's' : '') + ' the default'
      : 'nothing wore it')
    + (freed ? ', ' + freed + ' rule' + (freed === 1 ? '' : 's') + ' went with it' : ''));
  return true;
}

function deleteRule(rid) {
  const r = ruleById(rid);
  const also = stylesUsing(rid).length - 1;
  state.rules = state.rules.filter(x => x.rid !== rid);
  for (const x of state.styles) x.rules = x.rules.filter(id => id !== rid);
  if (openRuleRid === rid) openRuleRid = null;
  save(); renderAll();
  toastU('“' + (r ? r.name : 'Rule') + '” deleted'
    + (also > 0 ? ' — also removed from ' + also + ' other style' + (also === 1 ? '' : 's') : ''));
  return true;
}

// Editor controls
$('sty-back').addEventListener('click', closeStyleDetail);
$('sty-copy').addEventListener('click', () => duplicateStyle(styleById(openStyleSid)));

$('rl-back').addEventListener('click', closeRuleDetail);

$('sty-new-set').addEventListener('click', () => {
  const st = newStyle('New style', 'set');
  if (st) { save(); openStyleDetail(st.sid); renderAll(); }
});

$('sty-new-single').addEventListener('click', () => {
  const st = newStyle('New style', 'single');
  if (st) { save(); openStyleDetail(st.sid); renderAll(); }
});

$('sty-name').addEventListener('change', () => {
  const st = styleById(openStyleSid); if (!st) return;
  /* refused or unchanged, the box is refilled from the record by renderStyleDetail below, so it
     never goes on showing a name the log does not hold */
  renameStyle(st, $('sty-name').value);
  save(); renderAll();
});

/* the fits buttons write the list in markup order - a stable order, so two saves of the
   same choices are byte-identical in the store */
$('sty-fits').addEventListener('change', () => {
  const st = styleById(openStyleSid); if (!st) return;
  st.fits = [...$('sty-fits').querySelectorAll('button[data-fit]')]
    .filter(cb => cb.checked).map(cb => cb.getAttribute('data-fit'));
  save(); renderAll();
});

$('sty-type').addEventListener('change', async () => {
  const st = styleById(openStyleSid); if (!st) return;
  const next = $('sty-type').value === 'single' ? 'single' : 'set';
  if (next === 'single' && st.rules.length &&
      (st.rules.length > 1 || ruleById(st.rules[0])?.selector.type !== 'every')) {
    $('sty-type').value = st.type;
    if (!await confirmBox('Keep only the first rule in “' + st.name + '” and apply it to every marker?', 'Keep first rule')) return;
    if (st !== styleById(openStyleSid)) return;
  }
  st.type = next;
  const did = singleSafe(st);
  if (did === -1) {
    $('sty-type').value = st.type;
    toast('No room to make that rule take every marker \u2014 delete a rule first');
  } else if (did) {
    toastU('The first rule now applies to every marker');
  }
  save(); renderAll();
});

$('sty-incycle').addEventListener('change', () => {
  const st = styleById(openStyleSid); if (!st) return;
  st.inCycle = $('sty-incycle').checked;
  /* NOTHING ELSE TO WRITE. This used to number the style so the pool could sort on it, and the
     comment claimed that number WAS the order of the list - it was not, and the two disagreed
     the moment anybody flagged a style out of list order. The list is the order now, so joining
     the pool changes nothing but the flag. */
  save(); renderAll();
});

$('sty-rule-add').addEventListener('click', () => {
  const st = styleById(openStyleSid); if (!st) return;
  if (st.rules.length >= Jab.limits.MAX_STYLE_RULES) {
    toast('That is the most rules one style can hold (' + Jab.limits.MAX_STYLE_RULES + ')');
    return;
  }
  if (st.type === 'single' && st.rules.length) {
    toast('A single style uses one rule \u2014 change it, or make this style a set');
    return;
  }
  /* it takes THE NEWEST ONE, not every marker. A new rule defaulting to a catch-all went on
     top and greyed out the whole style before the user had typed anything - the first press of
     the commonest button on the page repainted the map and marked every existing rule dead.
     'The newest one' is visible at once and shadows nothing. */
  const initial = st.type === 'single' ? 'every' : sampleType(st) === 'tally' ? 'within' : 'first';
  const r = newRule('New rule', initial);
  if (!r) return;
  /* a new rule goes on TOP, because the top is where it can be seen to do something - added at
     the bottom, under a catch-all, it would arrive already dead */
  st.rules.unshift(r.rid);
  save(); openRuleDetail(r.rid); renderAll();
});

for (const [id, apply] of [
  /* the shared handler below re-renders every time, and renderRuleDetail refills this box from
     the record - so a refused rename corrects itself on screen with no extra step */
  ['rl-name', r => { renameRule(r, $('rl-name').value); }],
  ['rl-selector', r => {
    const want = $('rl-selector').value;
    /* a rule is shared: this one may be listed by a single style AND by set styles, so the
       question is not "is this rule positional" but "would this rule become positional
       somewhere it may not be". */
    const singles = stylesUsing(r.rid).filter(x => x.type === 'single');
    if (singles.length && POSITIONAL.includes(want)) {
      toast('\u201c' + singles[0].name + '\u201d is a single style \u2014 its rule cannot read a position');
      return;
    }
    r.selector = cleanSel(Object.assign({}, r.selector, { type: want }));
  }],
  ['rl-n', r => { r.selector = cleanSel(Object.assign({}, r.selector, { n: parseInt($('rl-n').value, 10) })); }],
  ['rl-unit', r => { r.selector = cleanSel(Object.assign({}, r.selector, { unit: $('rl-unit').value })); }],
  ['rl-form', r => {
    const form = $('rl-form').value;
    if (form === 'picture' && !r.picture) r.picture = EMOJI[0];
    if (form === 'symbol' && !r.symbol) r.symbol = SYMBOLS[0];
    if (r.form !== form && r.turn.length) {
      r.turn = form === 'hidden' ? [] : [form === 'shape' ? r.colour : form === 'picture' ? r.picture : r.symbol];
    }
    r.form = form;
  }],
  ['rl-shape', r => { r.shape = $('rl-shape').value; }],
  ['rl-face', r => { const v = $('rl-face').value.trim();
                     if (r.form === 'picture') r.picture = v || EMOJI[0]; else r.symbol = v || SYMBOLS[0]; }],
  ['rl-colour', r => { r.colour = $('rl-colour').value; }],
  ['rl-size', r => { r.size = clamp(parseInt($('rl-size').value, 10) || 50, SIZE_MIN, SIZE_MAX); }],
  ['rl-fade', r => { r.fade = clamp(parseInt($('rl-fade').value, 10) || 0, 0, 100); }],
  ['rl-caption', r => { r.anno = Object.assign({}, r.anno, { caption: $('rl-caption').value }); }],
  ['rl-stamp', r => { r.anno = Object.assign({}, r.anno, { stamp: $('rl-stamp').value }); }],
  ['rl-caption-at', r => { r.anno.captionAt = $('rl-caption-at').value; }],
  ['rl-stamp-at', r => { r.anno.stampAt = $('rl-stamp-at').value; }],
  ['rl-next', r => { if (r.anno.next==='none' && r.anno.nextScope==='marker') r.anno.nextScope='auto'; r.anno.next = $('rl-next').value; }],
  ['rl-next-basis', r => { r.anno.nextBasis = $('rl-next-basis').value; }],
  ['rl-next-scope', r => { r.anno.nextScope = $('rl-next-scope').value; }],
  ['rl-next-at', r => { r.anno.nextAt = $('rl-next-at').value; }],
  ['rl-number', r => { r.anno = Object.assign({}, r.anno, { number: $('rl-number').value }); }],
  ['rl-quantity', r => { r.anno.quantity = $('rl-quantity').value; }]
]) {
  $(id).addEventListener('change', async () => {
    const r = ruleById(openRuleRid); if (!r) return;
    if (id === 'rl-form' && r.form !== $('rl-form').value && r.turn.length) {
      const next = $('rl-form').value;
      $('rl-form').value = r.form;
      if (!await confirmBox('Changing form will reset the sequence of ' + r.turn.length + ' in “' + r.name + '”.', 'Change form')) return;
      if (r !== ruleById(openRuleRid)) return;
      $('rl-form').value = next;
    }
    apply(r);
    Object.assign(r, Jab.clean('rule', r));   // the declaration is the validator, here as anywhere
    save(); renderAll();
  });
}

/* the colour drags: one undo step for the whole drag, and the map repaints as it goes - the
   swatch must NOT be rebuilt mid-drag or the native picker slams shut (D5, BUG-46) */
$('rl-colour').addEventListener('input', () => {
  const r = ruleById(openRuleRid); if (!r) return;
  r.colour = $('rl-colour').value;
  saveCoalesced(); renderStage(); ruleContext(r);
});

const cleanSel = raw => Jab.clean('selector', raw);

// Use a confirmation on touch, keyboard and assistive technology alike. Resolve
// the same record again after confirmation in case an undo replaced the data.
$('sty-erase').addEventListener('click', async () => {
  const st = styleById(openStyleSid);
  if (!st) return;
  const prompt = 'Delete “' + st.name + '”? ' + (wearers(st.sid).total ? 'Its medications and markers will inherit their default styles.' : 'No medications or markers use it.');
  if (await confirmBox(prompt, 'Delete style') && st === styleById(openStyleSid)) deleteStyle(st.sid);
});

$('rl-erase').addEventListener('click', async () => {
  const r = ruleById(openRuleRid);
  if (!r) return;
  const owners = stylesUsing(r.rid);
  const prompt = 'Delete “' + r.name + '” from ' + (owners.length > 1 ? 'all ' + owners.length + ' styles' : 'this style') + '?';
  if (await confirmBox(prompt, 'Delete rule') && r === ruleById(openRuleRid)) deleteRule(r.rid);
});
