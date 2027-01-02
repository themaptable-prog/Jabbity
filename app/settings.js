/* ---------- THE SETTINGS PAGE ----------
   What Settings actually shows: the group list and the group detail drawer, the heat and slop
   controls, the quick times, the animation list, the group selects, and the one function that
   assembles all of it.

   A COMPOSITION SURFACE, WHICH IS WHY IT WENT LATE. renderSettings assembles other people's cards
   - the style page's list, a preview marker - so it could not move
   until they had. It loads after every module it composes, which is what makes its calls backward
   references into files that have already run.

   IT TOOK ITS OWN SUB-RENDERERS, measured both ways. The nine declarations under the settings
   banner reach out to SIX names in the shell; adding renderQuickTimes, renderAnimList,
   renderGroupSelects and the ANIMATIONS registry takes that to THREE - numberControl,
   repaintGroupCards and renderStage - while what reaches in stays at six. Those three are shared
   UI and the shell's repaint, and they wait for the surfaces that own them.

   renderQuickTimes ARRIVES FROM A STYLE BANNER. C16 moved the style page's controls and left it
   behind with the reason written down: it sits under 'the style page's controls' and is the
   quick-times editor on this page, nothing to do with styles. This is the page it belongs to, and
   it is the eighth thing this restructure has found filed under a heading that names something
   else.

   THE GROUP DETAIL DRAWER IS HIDDEN ON ITS OWN ACCOUNT, and 2.182.0 exists because the settings
   search used to open it: filterSettings un-hid every node in Settings on an empty query, drawer
   included. It tracks what it closed now. Anything added here that starts hidden inherits that
   protection - and would have inherited the bug. */
'use strict';

/* IDEA-20: bulk group assignment and the group filter dropdown */
function renderGroupSelects() {
  const bulk = $('bulk-group');
  const cur = bulk.value;
  bulk.textContent = '';
  const o0 = document.createElement('option');
  o0.value = ''; o0.textContent = 'Medication\u2026';
  bulk.appendChild(o0);
  state.groups.forEach(g => {
    const o = document.createElement('option');
    o.value = g.gid; o.textContent = g.name;
    bulk.appendChild(o);
  });
  const off = document.createElement('option');
  off.value = '__clear'; off.textContent = 'Remove from medication';
  bulk.appendChild(off);
  bulk.value = [...bulk.children].some(o => o.value === cur) ? cur : '';
}

function renderSettings() {
  const s = state.settings;
  document.querySelectorAll('#theme-picker .option-card').forEach(b =>
    b.classList.toggle('active', b.dataset.t === s.theme));
  if (slopCtl) slopCtl.set(s.tapSlop);


  $('opt-reading').checked = s.readingComfort;
  $('opt-heat-colour').value = s.heatColour;
  if (heatStrengthCtl) heatStrengthCtl.set(s.heatStrength);
  if (heatRadiusCtl) heatRadiusCtl.set(s.heatRadius);
  $('opt-refnipples').checked = s.refNipples;
  $('opt-refnavel').checked = s.refNavel;
  $('opt-showheight').checked = s.showHeight;
  $('opt-label').checked = s.showLabel;
  $('opt-date').checked = s.showDate;
  $('opt-time').checked = s.showTime;
  $('reveal-mode').value = s.reveal || 'auto';


  renderGroups();
  /* only when it can be seen. Every row of this list samples the real resolver several times
     over, and renderSettings runs on every marker tap - History and Reports are gated on the
     same grounds and for the same reason. */
  if (!$('view-settings').hidden) renderStyles();
  renderGroupSelects();
  renderQuickTimes();

  renderAnimList();
  /* the seg marks the CHOICE: System when animSpeed is null, else the chosen speed - marking
     the resolved value made a system-following device look like an explicit choice (S12) */
  const chosen = state.settings.animSpeed;
  $('an-system').classList.toggle('active', chosen === null || chosen === undefined);
  for (const [id2, v2] of [['an-normal', 'normal'], ['an-slow', 'slow'], ['an-off', 'off']]) {
    $(id2).classList.toggle('active', chosen === v2);
  }
  for (const [id2, v2] of [['sc-100', 100], ['sc-125', 125], ['sc-150', 150]]) {
    $(id2).classList.toggle('active', s.uiScale === v2);
  }
  for (const [id2, v2] of [['hm-two', 'two'], ['hm-left', 'left'], ['hm-right', 'right']]) {
    $(id2).classList.toggle('active', s.handMode === v2);
  }
  $('pc-set').textContent = s.lock ? 'Change the passcode…' : 'Set a passcode…';
  $('pc-remove').hidden = !s.lock;
  $('opt-circuit-showlast').checked = !!s.circuitShowLast;
  const n = state.entries.length;
  $('storage-note').textContent = n + (n === 1 ? ' entry' : ' entries') + ' stored · Jabbity v' + APP_VER;
  $('set-storage-mb').value = state.settings.storageMb;
}

/* IDEA-19: the heat map's three values, in Settings, as specified */
$('opt-heat-colour').addEventListener('change', () => {
  state.settings.heatColour = $('opt-heat-colour').value;
  save(); renderStage();
});

let heatStrengthCtl = numberControl($('set-heat-strength'), {
  name: 'Heat strength',
  min: 5, max: 90, value: 35,          // the range applySettings keeps, so nothing is
                                       // silently reduced on the next load
  onChange: v => { state.settings.heatStrength = v; save(); renderStage(); }
});

let heatRadiusCtl = numberControl($('set-heat-radius'), {
  name: 'Heat radius',
  min: 4, max: 60, value: 18,
  onChange: v => { state.settings.heatRadius = v; save(); renderStage(); }
});

let slopCtl = numberControl($('set-slop'), {
  name: 'Tap catch distance',
  min: 0, max: 40, value: 12,
  onChange: v => { state.settings.tapSlop = v; save(); }
});

/* which group is open. Session-only: reopening Settings should land on the list, because the
   list is the thing that answers "what groups do I have". */
let openGroupGid = null;

/* ONE ROW PER GROUP. The Groups page used to be every group's full form stacked end to end, so
   finding a group and changing one were the same screen and neither read well. Hu chose layout
   B: a list you tap into. */
function groupRow(g) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'grp-item';
  row.dataset.gid = g.gid;
  row.appendChild(previewMarkerEl(g, 1));

  const mid = document.createElement('span');
  mid.className = 'grp-item-mid';
  const nm = document.createElement('span');
  nm.className = 'grp-item-name';
  nm.textContent = g.name;
  const sub = document.createElement('span');
  sub.className = 'grp-item-sub';
  const n = state.entries.filter(e => e.gid === g.gid && !e.archived).length;
  const bits = [];
  /* the group's own word for itself, the one its card and its help copy use. This read
     "rotation" for a circuit and "series" for everything else, so the list and the card named
     the same group two different things. */
  bits.push(g.type || 'series');
  bits.push(n + (n === 1 ? ' marker' : ' markers'));
  /* the one thing the old page never showed: whether this group is following the default look
     or overriding it. That is the whole relationship between these two pages. */
  const stRow = styleById(g.styleId) || defaultStyle(g.type);
  bits.push(stRow ? stRow.name : 'the default style');
  sub.textContent = bits.join(' \u00b7 ');
  mid.append(nm, sub);
  row.appendChild(mid);

  if (state.settings.activeGid === g.gid) {
    const badge = document.createElement('span');
    badge.className = 'grp-item-badge';
    badge.textContent = groupShown(g.gid) ? 'active' : 'active · off';
    row.appendChild(badge);
  }
  const chev = document.createElement('span');
  chev.className = 'grp-item-chev';
  chev.textContent = '\u203a';
  row.appendChild(chev);

  row.addEventListener('click', () => openGroupDetail(g.gid, true));
  return row;
}

let groupListPosition = null;
let groupReminderReturn = null;

function rememberGroupControl(gid, control) {
  groupReminderReturn = {gid, control, top:$('app-main').scrollTop};
}

// A direct link back from Reminders returns to the schedule section even
// after the schedule editor has rebuilt the group card.
function restoreGroupControl() {
  const saved = groupReminderReturn;
  if (!saved || saved.gid !== openGroupGid || $('view-settings').hidden || $('set-groups').hidden) return false;
  groupReminderReturn = null;
  const button = $('grp-detail').querySelector('.' + saved.control) || $('grp-detail').querySelector('.sch-edit');
  $('app-main').scrollTop = saved.top;
  button?.focus({preventScroll:true});
  button?.scrollIntoView({block:'nearest'});
  return true;
}

window.addEventListener('jabbity:view', ({detail:{from,to}}) => {
  if (from !== 'reminders') return;
  if (to === 'settings') requestAnimationFrame(restoreGroupControl);
  else groupReminderReturn = null;
});

function openGroupDetail(gid, fromList = false) {
  if (fromList) groupListPosition = $('app-main').scrollTop;
  else if (gid !== openGroupGid) groupListPosition = null;
  if (fromList || groupReminderReturn?.gid !== gid) groupReminderReturn = null;
  openGroupGid = gid;
  renderGroups();
  if (!$('view-settings').hidden && !$('set-groups').hidden) {
    if ($('set-search').value) showSetPage('Groups');
    if (!restoreGroupControl()) $('app-main').scrollTop = 0;
  }
}

function closeGroupDetail() {
  const gid = openGroupGid;
  openGroupGid = groupReminderReturn = null;
  renderGroups();
  if (groupListPosition !== null && !$('set-groups').hidden && !$('view-settings').hidden) {
    $('app-main').scrollTop = groupListPosition;
    const row = [...$('grp-list').children].find(node => node.dataset.gid === gid);
    row?.focus({preventScroll:true});
  }
  groupListPosition = null;
}

function renderGroups() {
  const host = $('grp-list');
  const detail = $('grp-detail');
  host.textContent = '';
  /* the card host is the REGISTRY's - clearing it here ran before repaintGroupCards could
     read document.activeElement, which killed the focus carry-over for every Settings edit */

  const open = openGroupGid ? groupById(openGroupGid) : null;
  if (openGroupGid && !open) openGroupGid = null;   // it was deleted while open

  if (open) {
    host.hidden = true;
    $('grp-new-row').hidden = true;
    detail.hidden = false;
    $('grp-detail-name').textContent = open.name;
  } else {
    host.hidden = false;
    $('grp-new-row').hidden = false;
    detail.hidden = true;
    state.groups.forEach(g => host.appendChild(groupRow(g)));
  }
  /* Stage 2 (Q3): the card itself mounts through the registry - the Settings detail and the
     body sheet are the same builder painted into two hosts, focus carried over */
  repaintGroupCards();
}

/* the new-group style series (IDEA-20: user-editable, cycled per new group) */
/* Q2 (Stage 2): ONE visible template - what a new group starts with - where the hidden
   round-robin preset list stood. R1 held: the same styleFields builder the group card uses,
   so the template can never drift from the card's own editor. */
$('grp-back').addEventListener('click', closeGroupDetail);

$('reveal-mode').addEventListener('change', () => {
  const v = $('reveal-mode').value;
  state.settings.reveal = Jab.vocab.VIS.includes(v) ? v : 'auto';
  /* the ladder's off-map dimming is computed from mapEntries, so it has to repaint with the
     map or the two disagree until something unrelated redraws */
  save(); renderStage(); renderLadder(); renderGroups();
});

$('set-reset-defaults').addEventListener('click', resetMarkerDefaults);

/* THE BUDGET IS THE USER'S TO MOVE. Clamped here AND in applySettings, because a number box and a
   hand-edited store are two doors to the same field - and nonsense leaves it where it was rather
   than falling to a default the user never chose. */
$('set-storage-mb').addEventListener('change', () => {
  const want = parseInt($('set-storage-mb').value, 10);
  if (Number.isFinite(want)) {
    state.settings.storageMb = clamp(want, STORAGE_MB_MIN, STORAGE_MB_MAX);
  }
  $('set-storage-mb').value = state.settings.storageMb;   // the box shows what was taken
  save();
  /* the budget may have just stopped biting, or started */
  overBudget = storageUsed(UNDO_KEY) > storageBudgetBytes();
  syncSaveBanner();
  renderStorageHealth();
});

/* IDEA-07: the quick-times editor. Each control writes straight onto its option. */
function renderQuickTimes() {
  const host = $('qt-list');
  host.textContent = '';
  state.settings.quickTimes.forEach((q, i) => {
    const row = document.createElement('div');
    row.className = 'qt-row';

    const on = statusButton('', q.on, { ariaLabel: 'Offer quick time ' + q.label });
    on.title = 'Offer this on the placement popup';
    on.addEventListener('change', () => { q.on = on.checked; save(); });

    const label = document.createElement('input');
    label.type = 'text'; label.value = q.label; label.maxLength = 40;
    label.addEventListener('change', () => { q.label = label.value.trim().slice(0, 40) || q.label; on.setAttribute('aria-label', 'Offer quick time ' + q.label); save(); });

    const mode = document.createElement('select');
    for (const [v, t] of [['time', 'At a time'], ['ago', 'Time ago'], ['ahead', 'Time to come']]) {
      const o = document.createElement('option'); o.value = v; o.textContent = t; mode.appendChild(o);
    }
    mode.value = q.mode;

    const timeIn = document.createElement('input');
    timeIn.type = 'time'; timeIn.value = q.time || '12:00';
    timeIn.addEventListener('change', () => { if (timeIn.value) { q.time = timeIn.value; save(); } });

    const amt = document.createElement('input');
    amt.type = 'number'; amt.min = '1'; amt.max = '240'; amt.title = 'How many';
    const unit = document.createElement('select');
    for (const [v, t] of [['60', 'hours'], ['1', 'minutes']]) {
      const o = document.createElement('option'); o.value = v; o.textContent = t; unit.appendChild(o);
    }
    const paintAmt = () => {
      const mins = q.amount || 60;
      if (mins % 60 === 0) { unit.value = '60'; amt.value = String(mins / 60); }
      else { unit.value = '1'; amt.value = String(mins); }
    };
    const applyAmt = () => {
      const n = clamp(Math.round(Number(amt.value) || 1), 1, 240);
      q.amount = n * Number(unit.value);
      save(); paintAmt();
    };
    amt.addEventListener('change', applyAmt);
    unit.addEventListener('change', applyAmt);
    paintAmt();

    const day = document.createElement('input');
    day.type = 'number'; day.min = '-100'; day.max = '100'; day.value = String(q.day || 0);
    day.title = 'Days from today: 0 today, -1 yesterday, +1 tomorrow';
    day.addEventListener('change', () => {
      q.day = clamp(Math.round(Number(day.value) || 0), -100, 100);
      day.value = String(q.day); save();
    });
    const dayLbl = document.createElement('span');
    dayLbl.className = 'hint'; dayLbl.style.margin = '0'; dayLbl.textContent = 'days';

    const syncMode = () => {
      q.mode = mode.value;
      timeIn.hidden = q.mode !== 'time';
      day.hidden = q.mode !== 'time';
      dayLbl.hidden = q.mode !== 'time';
      amt.hidden = q.mode === 'time';
      unit.hidden = q.mode === 'time';
      if (q.mode !== 'time' && !q.amount) q.amount = 60;
      if (q.mode === 'time' && !q.time) q.time = '12:00';
    };
    mode.addEventListener('change', () => { syncMode(); save(); });
    syncMode();

    const sp = document.createElement('span'); sp.className = 'spacer';
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'btn small danger'; del.textContent = '×';
    del.setAttribute('aria-label', 'Remove this quick time');
    del.addEventListener('click', () => {
      state.settings.quickTimes.splice(i, 1);
      save(); renderQuickTimes();
    });

    row.append(on, label, mode, timeIn, amt, unit, day, dayLbl, sp, del);
    host.appendChild(row);
  });
}

$('qt-add').addEventListener('click', () => {
  state.settings.quickTimes.push(cleanQuickTimes([{ label: 'New option', on: true, day: 0, mode: 'ago', amount: 60 }])[0]);
  save(); renderQuickTimes();
});

for (const [id, key] of [['opt-label', 'showLabel'], ['opt-date', 'showDate'], ['opt-time', 'showTime'], ['opt-refnipples', 'refNipples'], ['opt-refnavel', 'refNavel'], ['opt-showheight', 'showHeight'], ['opt-circuit-showlast', 'circuitShowLast']]) {
  $(id).addEventListener('change', () => { state.settings[key] = $(id).checked; save(); renderStage(); });
}

/* ---------- IDEA-59: animation speed ---------- */
const ANIMATIONS = [
  ['New-marker ring', 'the ring that pops around a marker as it is placed'],
  ['Most-recent pulse', 'the flash used when a ladder row points at its marker'],
  ['Next-site pulse', 'the dashed ring breathing on the rotation set\u2019s next site'],
  ['Ladder drawer slide', 'the drawer easing open and closed on a phone'],
  ['Toast appear', 'messages sliding up from the bottom'],
  ['Toast swipe', 'a message sliding off as it is swiped away, or springing back'],
  /* S12: the registry claimed 'every animation' while omitting these three */
  ['Create burst', 'the burst when a marker arrives, and when Find lands on one'],
  ['Pointer arrow', 'the arrow that flies in to point at a found marker'],
  ['Ladder peek', 'the ladder fading so a found marker can be seen beneath it'],
  /* and the arrival, which shipped one version without one - the same omission S12 records
     three lines above, made again. A golden row now walks every @keyframes the stylesheet
     declares and fails on the first one with no entry here. */
  ['Active-marker arrival', 'the ring drawing itself in around the marker you just touched'],
];

$('opt-reading').addEventListener('change', () => {
  state.settings.readingComfort = $('opt-reading').checked;
  save(); applyReadingComfort();
});

function renderAnimList() {
  const host = $('anim-list');
  if (host.childElementCount) return; // static registry, built once
  ANIMATIONS.forEach(([name, where]) => {
    const lab = document.createElement('label');
    lab.style.cursor = 'default';
    const b2 = document.createElement('strong');
    b2.textContent = name + ': ';
    lab.append(b2, document.createTextNode(where));
    host.appendChild(lab);
  });
}

/* ---------- AND THE BUTTON THAT PUTS THE MARKER DEFAULTS BACK ----------
   Twelve lines, reaching one name in the shell. It had to come: the listener above passes it
   as a VALUE at load time - addEventListener(handler), not a callback that looks it up later -
   so with it still in app.js this module threw ReferenceError before app.js had run.

   ITS BANNER IN app.js IS "STAGE 3: reset the marker defaults - one button, one named blast
   radius" AND HOLDS SEVEN THINGS. The other six - mergeGroupInto, changeOrdering,
   offerMergeGroup, wireGroupLongPress, addGroupFromBar, openNewGroup - are group BAR
   operations and stayed. Ninth banner in this restructure naming one thing and holding two. */

/* ---------- STAGE 3: reset the marker defaults - one button, one named blast radius ----------
   Settings are outside undo by design, so the confirm carries the weight. This closes the
   unbounded "make everything numbers again" task at two presses. */
async function resetMarkerDefaults() {
  if (!await confirmBox('Reset the app-wide marker defaults? The under-marker lines return to a fresh install. Styles and their rules are not touched — they are edited on their own page — numbering belongs to each medication now, and nothing in the record history is touched.', 'Reset the defaults')) return false;
  const d = defaultSettings();
  for (const k of ['showLabel', 'showDate', 'showTime']) {
    state.settings[k] = d[k];
  }
  invalidateSlots();
  save();
  renderAll();
  toast('Marker defaults reset');
  return true;
}
