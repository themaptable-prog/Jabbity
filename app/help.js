/* ---------- THE APP EXPLAINING ITSELF ----------
   Every (i) on every page: the copy behind them, the button that mounts one, and the popup that
   opens on a tap or - on a device with a real pointer - on hover.

   TWO NAMES IN THE SHELL AND ONE OF THEM JUST LEFT. It reached closeMenu and fixedPlacer; closeMenu
   is in app/menu.js as of this batch and fixedPlacer is in app/dom.js, so this file now reaches the
   shell for nothing at all.

   lastPointerType IS WHY THE HOVER RULE WORKS. A touch fires a mouseover too, so hover alone would
   open an (i) the moment a finger landed on it. The capture-phase pointerdown below records what
   KIND of pointer arrived, and the hover branch is gated on a real hover device.

   THE COPY IS A DICTIONARY AND A GOLDEN ROW WALKS IT BOTH WAYS - every anchor has copy behind it,
   and every piece of copy is reachable from somewhere. That row read app.js directly and had to be
   taught to find this file instead; it derives the source now rather than naming one. */
'use strict';

/* ============ (i) - the app explaining itself ============
   Hu, 2026-08-09, three items in one breath: text must fill its section, every field must
   carry a label, and anything opaque must carry an (i) - because "there's a lot in this app
   that I don't understand what its purpose and use is".

   The copy lives HERE rather than in the markup for two reasons. Most of the anchors are
   built at runtime - the group cards, the pills on the groups bar - where index.html cannot
   reach them. And one place to read the whole app's explanation is worth having on its own.
   Settings search still finds it: filterSettings() reads infoTextOf() for every (i) inside a
   section, so an explanation is findable by its own words, not only by its control's label. */
const INFO = Object.create(null);

function infoBtn(key, names) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'info-i';
  b.dataset.info = key;
  b.textContent = 'i';
  b.setAttribute('aria-label', 'What ' + (names || 'this') + ' does');
  b.setAttribute('aria-expanded', 'false');
  return b;
}

/* the text behind an (i), for the popover and for Settings search */
function infoTextOf(el) {
  const k = el && el.dataset ? el.dataset.info : null;
  return (k && INFO[k]) ? INFO[k] : '';
}

let infoBtnOpen = null;

function closeInfo() {
  const pop = $('info-pop');
  if (pop) pop.hidden = true;
  if (infoBtnOpen) infoBtnOpen.setAttribute('aria-expanded', 'false');
  infoBtnOpen = null;
}

function openInfo(btn) {
  const pop = $('info-pop');
  if (!pop || !btn) return;
  const txt = infoTextOf(btn);
  if (!txt) return;                       // never open an empty box
  if (infoBtnOpen === btn) { closeInfo(); return; }   // a second tap on the same (i) shuts it
  closeInfo();
  closeMenu();                            // one popover on screen at a time
  pop.textContent = '';
  for (const para of String(txt).split('\n')) {
    if (!para.trim()) continue;
    const p = document.createElement('p');
    /* **bold** is the only markup the copy uses, and it earns its place in the rings legend
       where the ring's name has to be findable at a glance */
    const bits = para.split('**');
    bits.forEach((bit, i) => {
      if (!bit) return;
      if (i % 2) { const st = document.createElement('strong'); st.textContent = bit; p.appendChild(st); }
      else p.appendChild(document.createTextNode(bit));
    });
    pop.appendChild(p);
  }
  pop.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  infoBtnOpen = btn;
  /* fixedPlacer corrects for the UI-scale transform - without it these land in the wrong
     place at 125% and 150%, which is the fault BUG-30 recorded */
  const r = btn.getBoundingClientRect();
  const f = fixedPlacer(pop);
  const maxL = Math.max(8, f.vw - f.w - 8);
  const maxT = Math.max(8, f.vh - f.h - 8);
  /* prefer below the icon; if there is no room, sit above it rather than off the bottom */
  const below = r.top + r.height + 6;
  const top = (below + f.h > f.vh - 8 && r.top - f.h - 6 > 8) ? r.top - f.h - 6 : below;
  f.put(clamp(r.left - 8, 8, maxL), clamp(top, 8, maxT));
}

/* Hu: "instant help on hover or touch". Hover opens it where a hover exists; closing stays
   tap-anywhere (or move to another (i)), so the popover does not flicker away on the way to it. */
let infoOpenedByHover = false;

/* A42: which pointer is driving. Defaults to mouse because a click is always preceded by a
   pointerdown on a touch device, so the default only ever describes a desktop. */
let lastPointerType = 'mouse';

document.addEventListener('pointerdown', ev => {
  if (typeof ev.pointerType === 'string' && ev.pointerType) lastPointerType = ev.pointerType;
}, true);

document.addEventListener('mouseover', ev => {
  if (!(typeof matchMedia === 'function' && matchMedia('(hover: hover)').matches)) return;
  const t = ev.target;
  const hit = t && t.closest ? t.closest('.info-i') : null;
  if (hit && infoBtnOpen !== hit) { openInfo(hit); infoOpenedByHover = true; }
}, true);

/* put an (i) on an element that already exists in the markup */
function attachInfo(hostId, key, names) {
  // A saved view is created beside Filter. Its help belongs next to that
  // control, even when the user has no saved views yet.
  const host = hostId === 'views-row' ? $('view-save').parentElement : $(hostId);
  if (!host) return null;
  /* A35: this used to record "mounted" as a dataset flag on the HOST while the button it
     guarded is a CHILD. renderViewsRow clears its host with textContent = '', which destroys
     the button and leaves the flag - so the saved-views help vanished on the first repaint and
     the guard against double-mounting was exactly what made it unrecoverable. Ask whether the
     button is actually present instead; then the guard still holds and a remount is possible. */
  /* ...and `children` is a live HTMLCollection, which has no .some(). Written as
     (host.children || []).some(...) this threw on the FIRST (i) mounted and killed the boot from
     v2.64.0 to v2.68.0 - taking the Settings sub-pages, every static (i), the walkthrough and the
     opening undo baseline with it. The harness models children as a plain Array, so it never saw
     it. Spread it, the way settingsSections() already does. */
  if ([...host.children].some(c => /\binfo-i\b/.test(c.className || ''))) return null;
  const b = infoBtn(key, names);
  host.appendChild(b);
  return b;
}

/* ---------- THE COPY ITSELF, AND WHERE EACH PIECE IS MOUNTED ----------
   Every sentence an (i) can show, and the list saying which anchor on which page carries which
   key. They reach NOTHING in the shell.

   THEY WERE LEFT BEHIND BY THE FIRST HALF OF THIS BATCH, and the split was worth seeing: `const
   INFO = Object.create(null)` moved here while `Object.assign(INFO, {...})` - a hundred and thirty
   eight lines of the actual copy - stayed in app.js. It WORKED, because this file loads first and
   app.js filled the object later, so nothing broke and the suite stayed green. A dictionary
   declared in one file and filled in another is still half a module; it just happens to be the
   half that runs.

   THE GOLDEN ROW WALKING THIS COPY READ app.js DIRECTLY, and it went on passing after INFO's
   declaration moved because the copy had not. It derives its source now. */

/* The copy. Every line was checked against the code it describes before it was written -
   several of these say the opposite of what the label implies, which is the point. */
Object.assign(INFO, {

  /* ---- body page: groups ---- */
  'groups': 'Tap the active medication to see all medications. Use **On** or **Off** to show or hide a medication on the map and Ladder. **All on**, **All off** and **Active only** change visibility for this session. Your History stays intact.\nTap a medication name to select and show it. The tick marks your recording medication. Tap its **i** button for details, or hold the medication name on Body.',

  /* ---- body page: the map ---- */
  'stage': 'Tap the next reminder to open its actions. Check the line beside the active medication to see what a tap will do for this medication. Drag to pan, pinch or scroll to zoom, and use the resize button near Front and Back to adjust the figure.\n**Solid ring** marks the most recent recording. A **dashed ring** marks the last marker you touched. The faint outer ring shows how close a tap can be and still select the marker.\nIn a circuit the **pulsing ring** shows the next site and the **dotted grey ring** shows the previous one.',

  'side': 'Chooses which half of the record history you are looking at, and which half a new tap joins \u2014 a marker belongs to the side that was showing when you made it.\n' +
    'Each side keeps its own zoom and pan, so switching can put you somewhere other than where you left off.',

  'ladder-number': 'The number on a marker counts within its own medication \u2014 so with two medications on the map you can see two markers both wearing 1. The ladder names each marker by the same number its face wears.\n' +
    'On a tally marker the digit is not a position at all: it is today\u2019s running total.',

  'undo': 'Undo reverses a recent change to markers, records, medications, styles, rules or handled reminders. Redo reapplies it. A new edit clears Redo. App preferences such as the theme are separate.',

  'zoom-reset': 'Reset view returns to the chosen named view. Select Full to see the whole figure using the default view. Each side keeps its own zoom and position.',

  /* ---- body page: the tool row ---- */
  'tools': 'Four lenses over the same log.\n' +
    '**Search** \u2014 one box, shared with History: typing here narrows both the ladder and the History list, and the text stays there when you switch pages.\n' +
    '**Filter** \u2014 narrows what is shown by date, medication, label and more.\n' +
    '**Heat** \u2014 press to cycle five settings: none, active (markers not archived), selected (only the markers selected in History), historical (only archived markers), all. Warm areas are where markers overlap.\n' +
    '**Measure** \u2014 press once for a line, again for a circle, again to switch it off. The line counts the markers either side of it; the circle counts what is inside and outside.\n' +
    '**Replay** \u2014 plays the record history back over time. Its medication picker is its own: hiding a medication on the bar above does not narrow a replay.\n' +
    'Opening the heat map closes replay, and measuring closes the ladder drawer \u2014 one lens at a time.',

  /* ---- history ---- */
  'bulk-group': 'Moves selected markers to the chosen medication. Tally and placement markers cannot be exchanged. Incompatible markers stay in their original medication.',

  'saved-views': 'Applying a view replaces every filter you have set, it does not add to them \u2014 the dates, times and search all become the view\u2019s.\n' +
    'The star marks the one view History opens with. Only one can hold it.',

  /* ---- settings: groups ---- */
  'grp-defaults': 'This label appears on markers that have no label of their own. Leave it blank for no default. Turn on **Label** in Settings → Styles → Show on each marker to see labels on the map.',

  'ph-groups': 'A **Series** records a spot each time. A **Circuit** rotates through sites. A **Countdown** tracks completed steps. A **Tally** counts an amount at a marker.\nFor a Series, Circuit or Countdown, choose **With units** when creating the medication or open **Record defaults** later. Choose **Ask each time** to check the amount as you record. The usual amount can vary by marker.\nOpen a medication to add notes and browse its markers, events and reminders. Expand a list and scroll for older entries.\nOpen a medication to add or change its schedule. **View reminders** opens the Agenda for this medication. **Snooze and skips** changes its defaults.',

  'ph-reminders': 'A **schedule** sets the pattern. Each **reminder** is one time on that pattern. Tap the time in Agenda to respond. Tap the medication name for its details. **Due** shows open reminders in their grace period. **Missed** shows unanswered times past it. **Upcoming** shows the next time per schedule. **Recent** shows the last 24 hours of replies. A filled pin keeps your filter between visits. Use **Place markers** to add a location to an existing completion.\nOpen **Schedules → Future exceptions** to adjust selected dates. The regular pattern stays in place.\nOpen **For review** to place markers and revisit skips. **History** keeps the responses, including dismissed skips. Closing a phone alert leaves its reminder unanswered.',

  'grp-tally': 'Choose the usual amount and unit. Hold a marker to give it a different amount.\nA Tally reminder can use the marker amount, set a fixed amount or ask each time. Changing the unit leaves earlier records intact. Check the schedules before logging in a new unit.',


  'grp-follow': 'The pulsing ring marks the next site. Tap it or complete its reminder to record a use. Skipping a turn moves to the next site and keeps the skip in history. A loop counts one pass through all sites, including skips. The dotted ring marks the last site used.',

  /* ---- settings: markers ---- */
  'ph-quick': 'The choices offered on the popup when a marker is placed. Turn on the choices you want to see. The first three appear before \u201cMore times\u201d.\n' +
    'Days is how far from today: 0 today, -1 yesterday, +1 tomorrow, out to 100 either way.',

  'ph-anim': 'Every animation in the app, so you know what moves and where. One control governs them all; on System, a device asking for reduced motion wins.',


  /* START AFRESH IS NOT THE ONE THAT CLEARS THE LOG, and the two sit on the same page under
     names that sound alike. This is written first and says so plainly, because a refused store's
     own toast used to send people here. */
  'ph-reset-defaults': 'Restores the default label, date and time display for markers. This keeps your records, medications and styles. To remove the local records, open Settings → Data → Remove local data.',

  'ph-styles': 'A style is a named list of rules, and a rule says two things: which markers it takes, and '
    + 'what they look like. The list reads top down and the FIRST rule that takes a marker decides it '
    + 'whole \u2014 so a catch-all belongs at the bottom, and anything above it that already matches '
    + 'everything makes the rules beneath it dead. The editor dulls those rather than leaving you to work it '
    + 'out.\n'
    + 'Medications and markers POINT at a style rather than carrying a look of their own, so editing one style '
    + 'changes everything wearing it. A marker with no style of its own wears its medication\u2019s.\n'
    + 'A single style describes one marker: one rule, and no rule that reads a marker\u2019s position. A set '
    + 'style describes a run and may use any of them \u2014 the newest one, the first three, every third, in '
    + 'turn.',

  'ph-reveal': 'The top of three levels: this, then each medication, then each marker. The first one that does '
    + 'not say \u201cas below\u201d decides, and nothing beneath it is consulted \u2014 so setting this to '
    + 'hidden hides everything however the medications beneath it are set.\n'
    + 'A rule can hide a marker too, and on the body map a hide rule wins. Off the map it is skipped and the '
    + 'next rule supplies the look, because a list still has to show you something.\n'
    + 'HIDING IS A BODY-MAP IDEA AND NOTHING ELSE. The ladder, History, Reports and every export go on '
    + 'reporting every record whatever this says \u2014 a hidden marker is out of sight, never out of the '
    + 'log.',

  'ph-exports': 'Use CSV for a spreadsheet, PNG for a picture or HTML for a report. **Quantities by medication** shows each unit separately. A measured zero counts. Missing amounts stay blank in CSV and are excluded from averages unless you change **Report settings** in the medication.\nCheck the report scope and export options before sharing. Only a JSON backup from Settings → Data can restore your records.',

  'ph-walk': 'Run either tour again. Basic covers recording, reminders and backups. Advanced explains medication types, schedules, the map and reports.',


  'ph-tapping': 'A nearby tap selects an existing marker. For a Tally or a Circuit this can register a new event. Set the distance to zero to require a direct hit.',

  'ph-heat': 'Shades the map where markers overlap, so a crowded area shows warm. Strength is how much one marker contributes; radius is how far its warmth spreads. Which markers are counted is chosen by the Heat button on the body page, not here.',

  'ph-access': 'Interface scale makes every part of the app bigger \u2014 text, buttons, the body map and its markers together. Use it when the controls are hard to hit rather than hard to read.\n' +
    'One-handed use moves the primary controls to a bottom bar within thumb reach.',

  'ph-autobackup': 'Choose how often to prompt for a backup. The prompt appears at most once per session, after the chosen number of days and at least ten changes since your last backup.',

  'ph-yourdata': 'A local safety copy can help recover changes on this device. Clearing app or browser data can remove it. For a portable copy, use Back up to a file and store that file privately in a separate location.',

  'refmarks': 'The belly button and nipples are fixed landmarks drawn on the front figure to aim by \u2014 they record nothing and are not markers.\n' +
    'The height is what the figure is DRAWN at, which you set by dragging the resize handles on the body page. It is a scale reference for the picture, not a measurement of anyone, and it is not part of any record.',

});

/* Where each (i) hangs. A heading or a label carries it - never a button, because a button
   inside a button is not a thing, and never the body map itself. */
const INFO_ANCHORS = [
  /* Settings */
  ['ph-groups', 'ph-groups', 'these medication cards'],
  ['ph-reminders', 'ph-reminders', 'schedules and reminders'],
  ['ph-tapping', 'ph-tapping', 'tap catching'],
  ['ph-heat', 'ph-heat', 'the heat map'],
  ['ph-access', 'ph-access', 'interface scale'],
  ['ph-autobackup', 'ph-autobackup', 'the backup reminder'],
  ['ph-yourdata', 'ph-yourdata', 'your data'],
  ['side-seg', 'side', 'this choice'],
  ['ph-ladder', 'ladder-number', 'these numbers'],
  ['set-slop-label', 'ph-tapping', 'tap catching'],
  ['ph-quick', 'ph-quick', 'quick times'],
  ['ph-anim', 'ph-anim', 'animations'],
  ['ph-walk', 'ph-walk', 'the walkthrough'],
  ['ph-styles', 'ph-styles', 'styles and rules'],
  ['ph-reveal', 'ph-reveal', 'showing on the body'],
  ['ph-reset-defaults', 'ph-reset-defaults', 'starting afresh'],
  ['ph-figure', 'refmarks', 'these marks'],
  ['views-row', 'saved-views', 'a saved view'],
  /* body page - HTML hosts only. An SVG <text> cannot hold an HTML button, and renderStage
     rewrites those captions on every frame, so anchoring there rendered nothing at all. */
  ['click-intent', 'stage', 'the body map'],
  ['bar-undo', 'undo', 'undo'],
  ['zoom-ctl', 'zoom-reset', 'this button'],
  ['view-tools', 'tools', 'these tools'],
  ['ph-exports', 'ph-exports', 'sending it out'],
  /* History */
  ['bulk-group-label', 'bulk-group', 'this control'],
  /* the entry form's Colour field explains COLOUR, not numbering */
];

function mountInfoIcons() {
  for (const [host, key, names] of INFO_ANCHORS) attachInfo(host, key, names);
}

/* ---------- AND THE TWO CLAIMS IT MAKES ON THE DOCUMENT ----------
   A click on an (i) is taken before anything else can act on it, and Escape closes an open (i)
   before the rest of the Escape chain runs.

   C25 LEFT BOTH BEHIND. It moved the copy, the anchors, the mounter and the popup, and the module
   was still half a module: the two listeners that make an (i) respond at all were four hundred
   lines away in app.js, under the menu's banner. That is the same fault C25 itself recorded about
   the copy dictionary, in the same batch, one screen further down.

   THE CLICK CLAIM EXISTS BECAUSE AN (i) SITS INSIDE A LABEL, and without preventDefault the tap
   would toggle that label's control as well as opening the help.

   THE ESCAPE CLAIM USES stopImmediatePropagation, and A41 is written beside it: stopPropagation
   does NOT stop other listeners on the same node, so this claimed Escape and the rest of the chain
   ran anyway, closing a second layer behind it. Proved with a listener registered last that still
   fired. */

document.addEventListener('click', ev => {
  const t = ev.target;
  const hit = t && t.closest ? t.closest('.info-i') : null;
  if (hit) {
    /* an (i) inside a <label> would otherwise toggle that label's control */
    ev.preventDefault();
    ev.stopPropagation();
    /* a tap on a touch screen fires mouseover first; if that hover already opened this very
       popover, the tap must not immediately toggle it shut.
       A42: that guard is right for touch and wrong for a MOUSE, where the hover was a separate,
       deliberate act and the click that follows should close what it opened. Asking which
       pointer is in use tells the two apart; without it the first mouse click was swallowed and
       the popover simply stayed open. */
    if (!(infoBtnOpen === hit && infoOpenedByHover && lastPointerType !== 'mouse')) openInfo(hit);
    infoOpenedByHover = false;
    return;
  }
  if (infoBtnOpen && !(t && t.closest && t.closest('#info-pop'))) closeInfo();
}, true);

document.addEventListener('keydown', ev => {
  /* first claim on Escape, and it stops there - otherwise one press closes this AND whatever
     the pre-existing Escape chain would have closed behind it */
  /* A41: stopPropagation does NOT stop the other listeners on document - only
     stopImmediatePropagation does - so this claimed Escape and the rest of the chain ran anyway,
     closing a second layer behind it. Proved with a listener registered last that still fired. */
  if (ev.key === 'Escape' && infoBtnOpen) { ev.stopImmediatePropagation(); closeInfo(); }
}, true);
