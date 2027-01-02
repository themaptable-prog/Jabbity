/* ---------- THE LADDER ----------
   The list beside the body map: its rows, its head, its sort rule, and the drawer it lives in.
   The single biggest section app.js had - 892 lines - and the first surface to come out.

   IT COULD NOT HAVE MOVED BEFORE NOW. At the start of this restructure it called back into
   renderAll, renderStage, save AND toastU; a file boundary around something that reaches into
   four other places is a line on a listing, not a seam. Phases A and B took toast and save out of
   app.js, and the ladder was left calling only renderAll and renderStage - both of which stay in
   the shell, because repainting everything is the shell's job. That is the whole argument for
   cutting the callback targets first, and this is the first section to collect on it.

   IT LOADS AFTER app.js, like reports: it wires its own controls at top level, and those calls
   need `$` and the shell's renderers to exist already.

   historyRule DID NOT COME WITH IT, though it sits in the ladder's section of app.js. It is
   History's sort rule, read by History's rendering, and filing it here because of where it
   happened to be written would be a boundary that lies about who owns what. It stays until
   History itself moves. */
'use strict';

let drawerOpen = false;

/* THE LADDER (Hu, 2026-08-15). Columns: GROUP | MARKER | AMOUNT | DATE | TIME.

   TWO VIEWS, SAME COLUMNS. Expanded is a tree - group and marker headers appear only when they
   CHANGE from the row above, which is why a group can appear twice when sorting by event and
   once when sorting by group. That is one code path with a different key, not two layouts.
   Collapsed is every event in a flat run.

   THE SORTED COLUMN IS THE PRIMARY KEY. Sorting by event orders events by time and re-heads the
   tree wherever the group or marker changes; sorting by group gathers each group once with its
   markers beneath. Default: event, newest first.

   A TALLY'S EVENTS INSIDE THE WINDOW ARE ONE LINE carrying the SUMMED amount and the EARLIEST
   time of that run - the store still holds every tap, this is a reading of them. */
/* ONE RULE SET for the ladder, per Hu - sorting and collapsing are the same kind of thing, so
   they live together and there is NO per-node state. Every group behaves alike, every marker
   alike; "restore the last view" is restoring this one object, not a tree of ids.

   COLLAPSING MERGES ROWS UPWARD rather than hiding them. Fully open, a group|marker|event triple
   takes three rows; collapse the group and the marker joins its row; collapse again and the event
   joins too. The flat view IS the fully merged state, which is why both views carry the same five
   columns. The levels nest, so collapsing an outer one implies the inner ones are merged and
   nothing has to "reset" anything.

   amount is the one three-stop axis: every event, then 15-second runs, then one total. */
/* timeMode is the Time column's second axis. Hu: "time also needs a sort, but, it has 4 sorts,
   2 types, date time or time, and ascending or descending" - so Time alone carries a TYPE as well
   as a direction, and stamp is the type it starts on. It is only ever read while key is 'time'. */
/* ITEMS 11 AND 15. `headers` is whether group and marker take their own rows: on, they head the
   rows beneath on change - the ladder as it has always been; off, there are no header rows at all
   and every row carries its own group and marker. That second view existed before v2.98.0 as a side
   effect of collapsing, and was lost when collapse became a rollup - it is an axis of its own now,
   which is where it belonged.

   `sum` replaces `amount`. Off, a row that stands for several records shows the amount of the one
   it is DISPLAYING; on, it shows the total of everything it stands for. A 15-second run is not
   affected either way: folding taps into one line IS summing them, which is what the window means.
   Off by default on both pages, per Hu. */
/* rep is WHICH RECORD a rolled-up row displays: 'first' answers "what day did we start this
   series" (Hu's ruling, 2026-08-19 - starting matters more than most recent); 'recent' is the
   toggle away. It governs rollup rows only - a 15-second run bucket already shows its first
   tap, and single-record rows have no choice to make. */
const LADDER_DEFAULT = { key: 'event', dir: 'desc', group: 0, marker: 0, date: 0,
                         sum: 0, headers: 1, timeMode: 'stamp', rep: 'first' };

/* the four states of the Time column, in order, as a ring - written as a list rather than two
   nested toggles so that "four" is something you can count in the source */
const TIME_SORTS = [
  { timeMode: 'stamp', dir: 'desc' }, { timeMode: 'stamp', dir: 'asc' },
  { timeMode: 'clock', dir: 'desc' }, { timeMode: 'clock', dir: 'asc' }
];

function nextTimeSort(rule) {
  const r = rule || ladderRule;
  if (r.key !== 'time') return { key: 'time', timeMode: 'stamp', dir: 'desc' };
  const at = TIME_SORTS.findIndex(t => t.timeMode === r.timeMode && t.dir === r.dir);
  return Object.assign({ key: 'time' }, TIME_SORTS[(at + 1) % TIME_SORTS.length]);
}

let ladderRule = Object.assign({}, LADDER_DEFAULT);

let ladderLastRule = null;                    // what "Last view" goes back to

/* the rungs map rides through, so the per-row cell builder never walks the store for a number
   the caller has already counted for every row at once */
function ladderCells(row, rungs) {
  const it = row.it, r = it.run, g = it.g;
  /* AN ORPHAN SAYS WHAT IT LOST. The sentinel has no rung and no group, so asking ladderCell for
     its number produced "#0" - a number no marker has, printed where a name belongs. Hu, 16: an
     orphan shows the marker it HAD, so it reads as detached and pending rather than as a marker. */
  const showM = m => {
    if (m && m.id === NO_MARKER_ID) {
      if (r?.all[0].pendingLocation) return 'Location needed';
      const d = r && r.all && r.all[0] && r.all[0].deadCopy;
      return d && d.name ? 'was ' + d.name : 'no marker';
    }
    return m ? ladderCell({ g, m }, rungs) : 'no marker';
  };
  const amt = rr => rr ? runAmount(g, rr) : 'no events yet';
  const day = rr => rr ? fmtDay(rr.at) : '';
  const clk = rr => rr ? fmtClock(rr.at) : '';

  /* GROUP | MARKER | DATE | TIME | AMOUNT. Hu moved amount to the far right: it reads as the value
     at the end of the line rather than as something wedged between the marker and when it was. */
  if (row.kind === 'group') {
    /* Collapsed, the group row IS the line: "only show each group once - it's most recent event,
       the associated marker and if an amount the amount". Expanded, it heads the rows beneath and
       carries nothing else, because they carry it. */
    return (row.rule || ladderRule).group
      ? [ (g ? g.name : 'Medication'), showM(it.m), day(r), clk(r), amt(r) ]
      : [ (g ? g.name : 'Medication'), '', '', '', '' ];
  }
  /* A MARKER ROW CARRIES AN EVENT, always. Expanded it is the marker's FIRST run - Hu: "the 1st
     event per marker is on the same line as the marker" - and the second and later runs take rows
     of their own beneath. Collapsed it is the marker's most recent event. Either way a marker with
     no events keeps its row, reading "no events yet" where the amount goes. */
  if (row.kind === 'marker') return [ '', showM(it.m), day(r), clk(r), amt(r) ];
  /* AN EVENT ROW names neither group nor marker while headers are ON - the marker above it says
     whose it is. With headers OFF there is no row above, so every row carries its own. */
  const rule = row.rule || ladderRule;
  return rule.headers ? [ '', '', day(r), clk(r), amt(r) ]
                      : [ (g ? g.name : ''), showM(it.m), day(r), clk(r), amt(r) ];
}

/* THE SHARED ROW RENDERER. Items 5 and 22: one DOM builder, parameterised on what each page adds
   and what each page does when a row is pressed. The ladder finds a marker and holds to edit;
   History opens the modal and offers selection. Neither behaviour belongs to the rows themselves,
   which is why they arrive as options rather than as branches on a page name. */
/* HOW MANY ROWS A LIST DRAWS BEFORE IT ASKS. MEASURED IN A REAL BROWSER, because the check
   harness cannot size DOM work - its stub element is 92x a plain object and it has no layout:
       records   History rows   History     ladder rows    ladder
         1,000          1,001     206 ms          1,002    166 ms
         3,000          3,001     622 ms          3,002    478 ms
         8,000          8,001   1,628 ms          8,002  1,077 ms
   About 0.2 ms a row on a desktop, and the ladder is rebuilt by renderAll whether its drawer is
   open or shut. Two hundred is under fifty milliseconds and is more rows than a phone screen can
   show at any interface scale, so the first page always fills the view.

   A PAGE, NOT A SCROLLING WINDOW. A window has to turn a scroll position into a row number,
   which needs the row pitch - 37px at 100% interface scale, 46 at 125%, 55 at 150% - while
   scrollTop is measured in the outer space. That mismatch is BUG-55, BUG-66 and BUG-75, three
   times over. This needs no pitch, no ratio and no row height: it draws the first N and adds
   more when asked, so nothing can drift and no row is ever taken back out from under a finger
   that is scrolling. */
const ROW_PAGE = 200;

/* THE ROWS ACTUALLY DRAWN, and the control that asks for the rest. renderRows is shared by the
   ladder and by History, so both page on one rule. */
function renderRows(list, rows, opts) {
  const o = opts || {};
  /* ONE PASS FOR THE WHOLE LIST, rebuilt on every render from state.entries - so it cannot
     go stale, because there is nothing to invalidate. The same shape the replay pool and the
     two report paths already use. */
  const rungs = rungMap();
  /* one tint per group for the whole list - see tintIndex. A group the map does not hold (an
     orphan's, once its group is gone) falls back to asking, so nothing loses its colour. */
  const tints = tintIndex();
  const tintOf = g => !g ? '' : (tints.has(g.gid) ? tints.get(g.gid) : groupTint(g));
  /* the index arrives with the options because renderRows is SHARED - the ladder builds one and
     History does not, and a shared renderer cannot build its own without one render owning two */
  const shownIds = new Set(mapEntries(o.ix).map(r => r.e.id));
  /* STRAYS FIRST, whatever the sort says. The sort orders records; this is not an ordering of
     records but a queue of things that need a decision, and a queue below the fold is a queue
     nobody empties. */
  rows = rows.slice().sort((a, b) => {
    const sa = a.it && a.it.m && isStray(a.it.m) ? 0 : 1;
    const sb2 = b.it && b.it.m && isStray(b.it.m) ? 0 : 1;
    return sa - sb2;
  });
  /* THE PAGE IS TAKEN AFTER THE SORT, not before it - the sort decides which rows come first,
     and slicing an unsorted list would page an order nobody sees. A fresh render starts at the
     first page again: changing the sort or the filter is a new question, and carrying the old
     depth over would answer it part-drawn from the previous one.
     The quarter-page slack stops a control appearing to offer forty more rows; below that it is
     cheaper to draw them than to explain them. */
  const page = Math.max(ROW_PAGE, Number(o.shown) || 0);
  const drawn = rows.length > page + ROW_PAGE / 4 ? rows.slice(0, page) : rows;
  /* ONE ROW BUILDER, used by the first page and by every page after it. The alternative - a
     second render of the whole list on each press - would rebuild what is already on screen and
     throw away the scroll position with it. */
  const drawRow = row => {
    const li = document.createElement('li');
    li.className = 'lad-row lad-' + row.kind;
    const it = row.it;
    /* A STRAY IS MARKED AND ACTIONABLE. Showing it without saying what is wrong with it, or
       without a way out, would only move the puzzle from the body map to the ladder. */
    /* className, not classList.add: the row's class is assigned as a string just above, and
       the two do not always agree - the check harness reads className, and so does anything
       that later reassigns it */
    if (it && it.m && isStray(it.m)) li.className += ' lad-stray';
    /* O2 (Hu, 2026-08-19): with headers off a row carries its OWN group, so it wears the
       group's colour as a left edge - the identity the header chips carried before the rollup
       rework. Cosmetic per-row property, the group-chip pattern; never a layout input. */
    if (!row.rule.headers && it.g) {
      li.classList.add('lad-owng');
      const tint = tintOf(it.g);
      if (tint) li.style.setProperty('--gcol', tint);
    }
    if (it.m && !it.orphan && !shownIds.has(it.m.id)) li.classList.add('lad-offmap');
    /* flagged, per Hu: an orphan needs resolution, and the row has to look like it does */
    if (it.orphan) li.classList.add('lad-orphan');
    const cells = ladderCells(row, rungs);
    cells.forEach((text, i) => {
      const c = document.createElement('span');
      c.className = 'lad-cell';
      c.textContent = text;
      if (!text) c.classList.add('lad-blank');
      /* Hu: a group in the ladder wears the same colouring as its button on the group bar, at a
         smaller size - so the same group is the same object in both places rather than a coloured
         pill up top and a line of text down here. Same class, same --gcol, one size modifier.
         ANY row that names a group, not only a group row: collapsing the group axis moves the name
         inline onto the marker and event rows, and it was falling back to plain text there - the
         same group reading as a chip on one line and as text on the next. */
      if (i === 0 && text && it.g) {
        c.textContent = '';
        const chip = document.createElement('span');
        chip.className = 'gb-btn shown lad-gchip';
        chip.textContent = it.g.name || 'Medication';
        const ct = tintOf(it.g);
        if (ct) {
          chip.style.setProperty('--gcol', ct);
          chip.style.color = textOn(ct);
        }
        c.appendChild(chip);
      }
      /* the marker's own face, drawn on every row that names one - repeated freely, because
         miniFaceEl is a styled span rather than an SVG and costs almost nothing to repeat */
      /* no face for the sentinel: it is not a marker on the body, and drawing one would say it is */
      if (i === 1 && text && it.m && it.m.id !== NO_MARKER_ID) {
        /* MEASURED: the rung changes nothing a face draws for a REAL marker - a live one takes
           its number from its slot and an archived one shows an en-dash either way. So the walk
           this used to do per row bought an argument with no effect. It is handed the map's
           answer rather than dropped, because miniFaceEl's other callers pass a SYNTHETIC rung
           that does matter - a preview entry with none falls into the archived branch. */
        const face = miniFaceEl(it.m, rungs.get(it.m.id) || 0, undefined, o.ix);
        face.classList.add('lad-face');
        c.insertAdjacentElement ? c.insertAdjacentElement('afterbegin', face) : c.appendChild(face);
      }
      /* Hu: clicking a date or time in the ladder opens the same quick popup a marker does. Cells 2
         and 3 are Date and Time; the click is stopped here so the row's own gesture - find, or
         hold to edit - does not fire behind it. It edits the record the cell's date came FROM,
         which for a folded run is the one the row is showing rather than the run as a whole. */
      if ((i === 2 || i === 3) && text && it.run) {
        c.classList.add('lad-when');
        c.addEventListener('click', evt => {
          evt.stopPropagation();
          const src = (it.run.all || []).find(v => v.eid === it.run.eid) || (it.run.all || [])[0];
          if (src) openQuickWhen(src, c, { details: true });
        });
      }
      // An aggregate cannot be edited as though it were one observation.
      if (i===4 && text && it.g && it.g.type!=='tally' && it.run?.all?.length===1) {
        const ev=it.run.all[0];
        c.classList.add('lad-quantity');
        c.addEventListener('click',evt=>{
          evt.stopPropagation();
          window.editRecordQuantity(ev);
        });
      }
      li.appendChild(c);
    });

    /* THE TWO WAYS OUT OF BEING A STRAY. It is a decision waiting to be made, so the row
       carries the decision: give it a group, or delete it. Showing a stray without either
       would only move the puzzle from the body map to the ladder. */
    if (it && it.m && isStray(it.m)) {
      const why = document.createElement('span');
      why.className = 'lad-cell lad-why';
      why.textContent = 'no medication';
      li.appendChild(why);
      const attach = document.createElement('button');
      attach.type = 'button'; attach.className = 'btn small lad-attach';
      attach.textContent = 'Attach\u2026';
      attach.addEventListener('click', evt => {
        evt.stopPropagation();
        offerAttachStray(it.m.id);
      });
      const gone = document.createElement('button');
      gone.type = 'button'; gone.className = 'btn small danger lad-erase';
      gone.textContent = 'Delete';
      gone.addEventListener('click', async evt => {
        evt.stopPropagation();
        /* THE SAME PATH EVERY OTHER DELETE TAKES. This called the raw mutator, so it asked
           nothing about the records, wrote nothing to the store, repainted nothing, and -
           because it is save() that records an undo step - could not be undone. */
        if (!await deleteEntryAsking(it.m.id)) return;
        save(); renderAll(); toastU('Deleted');
      });
      li.append(attach, gone);
    }

    /* ITEM 22 and 24. THE PAGE SAYS WHAT A PRESS MEANS, and what a row carries beyond its cells.
       History puts a selection button on rows that stand for a MARKER - selection is marker-based, because
       bulk archive, move and delete all mean something for a marker and only delete means anything
       for a record. An event row under headers-off stands for a record, and carries none. */
    if (o.selectable && it.m && it.m.id !== NO_MARKER_ID && (row.kind === 'marker' || !row.rule.headers)) {
      const cb = statusButton('', selection.has(it.m.id), { className: 'lad-pick', compact: true });
      cb.dataset.marker = it.m.id;
      cb.setAttribute('aria-label', ['Select marker', it.g?.name, markerName(it.m),
        it.run && fmtDay(it.run.at), it.run && fmtClock(it.run.at)].filter(Boolean).join(' · '));
      cb.addEventListener('click', ev => ev.stopPropagation());
      cb.addEventListener('change', () => {
        if (cb.checked) selection.add(it.m.id); else selection.delete(it.m.id);
        for (const other of list.querySelectorAll('.lad-pick')) {
          if (other.dataset.marker === it.m.id) other.checked = cb.checked;
        }
        recentIdx = -1;
        updateToolbar();
      });
      /* the ternary that stood here fell back to appendChild when insertBefore was absent - a
         bend around the check harness, not around any browser, and it put the box at the wrong
         end of the row in exactly the place a row would look. The harness has insertBefore now. */
      li.insertBefore(cb, li.firstChild);
    }

    if (o.selectable && it.g) {
      const groupRow = row.kind === 'group' || (it.rolled > 1 && it.run.all.some(v => v.mid !== it.m?.id));
      const record = !groupRow && (row.kind === 'event' || it.orphan) && !(it.rolled > 1) && it.run;
      const ref = { gid: it.g.gid, mid: groupRow ? null : it.m?.id, eid: record?.eid, at: record?.at };
      li.insertBefore(recordReminderButton(ref, true), li.querySelector('.lad-cell'));
    }

    const attachment = it.orphan && it.run && (row.kind !== 'group' || row.rule.group);
    const pending = attachment && it.run.all[0].pendingLocation;
    if (pending) {
      li.dataset.pendingEid = it.run.eid;
      li.addEventListener('click', () => placePendingRecord(it.run.eid));
      li.title = 'Place a marker for this completed record';
    } else if (attachment) {
      // The sentinel cannot be placed, focused or edited as a real marker.
      li.addEventListener('click', () => attachOrphans(it.run));
      li.title = 'Press to attach the detached records to a marker';
    } else if (o.onOpen) {
      /* History: one gesture, open the thing. There is no map to find a marker on from here. */
      if (it.m && it.m.id !== NO_MARKER_ID) li.addEventListener('click', () => o.onOpen(it.m.id));
    } else if (row.kind === 'group' && it.g) {
      li.addEventListener('click', () => { setLadderRule({ group: ladderRule.group ? 0 : 1 }); });
    } else if (row.kind === 'marker' && it.m) {
      /* Hu: click FINDS the marker; hold or right-click EDITS it - the same gesture map the body
         map uses (REF-14), so the gesture means one thing in both places.

         AND A MARKER WITH NO SPOT HAS NOTHING TO FIND, which is not an exception to that rule but
         the same rule met by a marker that cannot answer it. focusMarker returns false for
         x === null, so this click used to reach a dead end - no camera move, no toast, nothing -
         while the flow that asks for a spot sat in app/gestures.js with no caller at all. Taking
         you to the marker and asking where it goes are the same intent; only one of them is
         possible for a marker that has no place yet. */
      li.addEventListener('click', () => {
        if (justLadderLp()) return;             // that was a hold opening the page, not a tap
        if (it.m.x === null) beginPlacing(it.m.id); else focusMarker(it.m.id);
      });
      li.addEventListener('contextmenu', evt => { evt.preventDefault(); openModal(it.m.id); });
      wireHold(li, () => openModal(it.m.id));
    } else if (row.kind === 'event' && it.run) {
      li.addEventListener('click', () => openEventEditor(it.run, it.g, it.m));
    }

    // Give each action its own keyboard target. Making the whole row a
    // button would bury the selection and date controls in its accessible name.
    const action = pending ? 'Place marker' : attachment ? 'Attach record'
      : o.onOpen ? (it.m && it.m.id !== NO_MARKER_ID ? 'Open marker' : '')
      : row.kind === 'group' ? 'Toggle medication'
      : row.kind === 'marker' ? 'Find marker' : it.run ? 'Edit record' : '';
    const focusCell = action && [...li.querySelectorAll('.lad-cell')].find(c =>
      !c.classList.contains('lad-blank') && !c.classList.contains('lad-when') && !c.classList.contains('lad-quantity'));
    const wireAction = (cell, label) => {
      cell.tabIndex = 0;
      cell.setAttribute('role', 'button');
      cell.setAttribute('aria-label', label);
      cell.addEventListener('keydown', evt => {
        if (evt.key !== 'Enter' && evt.key !== ' ') return;
        evt.preventDefault();
        if (!evt.repeat) cell.click();
      });
    };
    if (focusCell) wireAction(focusCell, action + ' ' + cells.filter(Boolean).join(' '));
    const qty=li.querySelector('.lad-quantity');
    if (qty) wireAction(qty,'Edit record amount · '+quantityText(recordedQuantity(it.run.all[0],it.g))+' · '+fmtShort(it.run.at));
    for (const cell of li.querySelectorAll('.lad-when')) {
      wireAction(cell, 'Edit date and time ' + cell.textContent);
    }
    list.appendChild(li);
  };
  for (const row of drawn) drawRow(row);

  /* AND WHAT IS BEING HELD BACK, said out loud and reachable. A list quietly showing a fraction
     of the log is a list that lies: whoever reads the bottom row believes it is the last one.
     A BUTTON, not only a scroll trigger. An IntersectionObserver makes it arrive on its own for
     anyone scrolling with a finger or a wheel - but a list whose remainder can be reached ONLY
     by scrolling has no keyboard way to the rest of the log, and the check harness has no
     layout to intersect with either. The button is the mechanism; the observer presses it. */
  /* GROWTH APPENDS. It draws the next page onto the end and moves the control down - it does
     not re-render, because re-rendering would rebuild every row already on screen and take the
     reader's scroll position with it. Nothing is ever removed, so no row can move under a finger
     that is scrolling. */
  let at = drawn.length;
  const offer = () => {
    if (at >= rows.length) return;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'btn small lad-more';
    more.textContent = 'Showing ' + at + ' of ' + rows.length
      + ' \u2014 show ' + Math.min(ROW_PAGE, rows.length - at) + ' more';
    more.addEventListener('click', () => {
      more.remove();
      const to = Math.min(rows.length, at + ROW_PAGE);
      for (let i = at; i < to; i++) drawRow(rows[i]);
      at = to;
      offer();
    });
    list.appendChild(more);
    /* the observer is an ENHANCEMENT and its absence changes nothing: without it the button is
       still there and still works. It PRESSES the button rather than duplicating what it does,
       so there is one way to grow a list and not two that could disagree - and the harness,
       which has no layout to intersect with, drives exactly what a finger drives. */
    if (typeof IntersectionObserver === 'function') {
      const io2 = new IntersectionObserver(es => {
        if (es.some(e => e.isIntersecting)) { io2.disconnect(); more.click(); }
      });
      io2.observe(more);
    }
  };
  offer();

}

/* THE SHARED HEADER (O1, Hu's ruling): one control language for both pages. Extracted from
   renderLadder and parameterised on the rule it drives - the ladder passes ladderRule and
   setLadderRule, History passes historyRule and setHistoryRule. The rep-dim reads the rows the
   caller is about to draw. */
function buildLadHead(rule, apply, rows) {
  const head = document.createElement('li');
  head.className = 'lad-row lad-head';
  if (rule === historyRule) {
    for (const label of ['Pick', 'Alert']) {
      const heading = document.createElement('span');
      heading.className = 'history-action-label';
      heading.textContent = label;
      head.appendChild(heading);
    }
  }
  /* Hu: one icon per column, each cycling its own axis, split out from the sort. group, marker
     and date are two-stop; amount is three. */
  const AXES = { group: 2, marker: 2, sum: 2, date: 2, headers: 2 };
  const cycle = axis => apply({ [axis]: (rule[axis] + 1) % AXES[axis] });
  for (const [label, key, axis] of [['Medication', 'group', 'group'], ['Marker', 'marker', 'marker'],
                                    ['Date', 'event', 'date'], ['Time', 'time', null], ['Amount', null, 'sum']]) {
    const c = document.createElement('span');
    c.className = 'lad-cell';
    if (axis === 'date') {
      /* THE REP TOGGLE (Hu, 2026-08-19): which record a rolled-up row displays. '1st' answers
         "what day did we start this series" and is the default; 'new' is the most recent. It
         always FUNCTIONS - the choice is remembered - and DIMS when no row on screen is a
         rollup standing for more than one record, because then it has nothing to change. */
      const anyChoice = rows.some(r => r.it && Number.isFinite(r.it.rolled) && r.it.rolled >= 2);
      const rp = document.createElement('button');
      rp.type = 'button';
      rp.className = 'lad-rep' + (anyChoice ? '' : ' dim');
      rp.textContent = rule.rep === 'recent' ? 'new' : '1st';
      rp.title = (rule.rep === 'recent'
        ? 'Rolled-up rows show their MOST RECENT record - press for the day the series started'
        : 'Rolled-up rows show the day the series STARTED - press for the most recent record')
        + (anyChoice ? '' : ' (dimmed: nothing on screen is rolled up right now)');
      rp.addEventListener('click', evt => {
        evt.stopPropagation();
        apply({ rep: rule.rep === 'recent' ? 'first' : 'recent' });
      });
      c.appendChild(rp);
    }
    if (axis) {
      const ic = document.createElement('button');
      ic.type = 'button'; ic.className = 'lad-axis';
      ic.textContent = rule[axis] === 0 ? '▾' : rule[axis] === 1 ? '▸' : '▪';
      /* amount is the one axis that does not collapse ROWS - it chooses what number the row
         prints, so a title saying "collapse or expand" would have been a lie about it */
      ic.title = axis === 'sum'
        ? (rule.sum ? 'Showing the total for the whole row - press to show only what the row displays'
                          : 'Showing what the row displays - press for the total of everything it stands for')
        : 'Collapse or expand ' + label.toLowerCase();
      ic.setAttribute('aria-label', ic.title);
      ic.addEventListener('click', evt => { evt.stopPropagation(); cycle(axis); });
      c.appendChild(ic);
    }
    if (key) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lad-sort';
      const live = rule.key === key;
      const clock = key === 'time' && rule.timeMode === 'clock';
      /* Time is the one column with two TYPES as well as two directions, so its label has to say
         which of the four it is in: the clock glyph marks time-of-day, its absence the full
         instant. */
      b.textContent = label + (live ? (clock ? ' ◷' : '') + (rule.dir === 'desc' ? ' ↓' : ' ↑') : '');
      if (key === 'time') {
        b.title = !live ? 'Sort by time'
          : (clock ? 'Time of day, the date ignored' : 'Date and time') +
            (rule.dir === 'desc' ? ', latest first' : ', earliest first') +
            ' — press for the next of four';
      }
      b.addEventListener('click', () => {
        /* every press goes through setLadderRule, the one door. It used to write rule and
           call renderLadder itself, so "Last view" never saw a sort happen - and Hu asked for the
           collapse and the sort to be ONE rule set, which means one way in. */
        if (key === 'time') { apply(nextTimeSort(rule)); return; }
        if (rule.key === key) apply({ dir: rule.dir === 'desc' ? 'asc' : 'desc' });
        else apply({ key: key, dir: 'desc' });
      });
      c.appendChild(b);
    } else {
      /* append, never textContent - setting it wipes the axis icon appended just above, which is
         why Amount was the one column with no collapse icon */
      const t = document.createElement('span');
      t.textContent = label;
      c.appendChild(t);
    }
    head.appendChild(c);
  }
  return head;
}

function renderLadder() {
  const list = $('ladder');
  list.textContent = '';
  /* AND THE LADDER'S OWN, for the same reason and a bigger number: measured at 200 markers and
     8000 records it walked the record list 1600 times - 12.8 million comparisons, 202 ms - most
     of them from the mini face on every row, which is drawn per row rather than per marker. */
  const ix = eventIndex();
  const rows = ladderRows(ix);
  const shownIds = new Set(mapEntries(ix).map(r => r.e.id));
  $('ladder-empty').hidden = rows.length > 0;

  list.appendChild(buildLadHead(ladderRule, setLadderRule, rows));

  renderRows(list, rows, { onFind: id => focusMarker(id), onEdit: id => openModal(id), ix: ix });

  /* BOTH COUNTERS ANSWER THE SAME QUESTION: how many records is this ladder showing. One counted
     rows of kind 'event', which since the first run moved onto its marker's line is never the
     number of events; the other counted the whole store, filter and group visibility ignored. They
     read "0 events" and "3 events" side by side for one log. Count what is drawn, once. */
  const shownEvents = rows.reduce((n, r) => {
    /* a row only counts when it is the LINE the run is drawn on. An expanded group row shares its
       item with the marker row beneath it - it is a header, not a record - so counting every row
       with a run counted that item twice. A collapsed group row IS the line, so it counts. */
    /* AND AN OPENED TAP IS NOT A ROW THIS COUNTS EITHER, for the same reason: it is one of the
       records the folded line above it already stands for, so counting both says the ladder is
       showing more events than the store holds. */
    const carries = (r.kind === 'marker' || r.kind === 'event' ||
                    (r.kind === 'group' && ladderRule.group)) && !r.it.opened;
    return n + (carries && r.it.run ? r.it.run.all.length : 0);
  }, 0);
  const label = shownEvents + (shownEvents === 1 ? ' event' : ' events');
  const count = $('ladder-count');
  if (count) count.textContent = label;
  const dc = $('drawer-count');
  if (dc) dc.textContent = label;
}

/* HU'S HALF-DISTANCE RULE. The full move is whatever would put the marker at the centre of the
   camera. We take HALF of it - but if half still leaves the marker off screen, which deep zoom
   makes likely, we keep going until it renders. And if it is already on screen and already
   inside that half-distance, the camera does not move at all. */
let lastFocusedMarker = null;

function focusMarker(id) {
  const e = byId(id);
  if (!e || e.x === null) return false;
  lastFocusedMarker = id;
  if (e.side !== side) setSide(e.side);
  const v = viewOf(side), b = bodyScale(), vb = stage.viewBox.baseVal;
  // the marker in body space, then where it currently lands on the stage
  const bx = 100 + (e.x / 100 * FIG_W - 100) * b.bw;
  const by = FIG_H + (e.y / 100 * FIG_H - FIG_H) * b.bh;
  const cx = vb.x + vb.width / 2, cy = vb.y + vb.height / 2;
  const full = { tx: cx - bx * v.s, ty: cy - by * v.s };        // would centre it
  const onScreen = t => {
    const sx = t.tx + bx * v.s, sy = t.ty + by * v.s;
    const m = 12;                                              // a marker's own width of margin
    return sx >= vb.x + m && sx <= vb.x + vb.width - m && sy >= vb.y + m && sy <= vb.y + vb.height - m;
  };
  if (onScreen(v)) { renderStage(); peekPastLadder(); flashMarker(id, 'find'); return true; }   // already there, and near enough
  let t = null;
  for (let f = 0.5; f <= 1.0001; f += 0.1) {                    // half first, further only if it must
    t = { tx: v.tx + (full.tx - v.tx) * f, ty: v.ty + (full.ty - v.ty) * f };
    if (onScreen(t)) break;
  }
  v.tx = t.tx; v.ty = t.ty;
  clampView(v); save(); applyView(); renderStage();
  peekPastLadder();
  flashMarker(id, 'find');
  return true;
}

/* clicking an event opens it. Date, time and a tally's value are editable; GROUP and MARKER are
   not - they are the record of what happened, and the app has no other way to say so. */
function openEventEditor(run, g, m) {
  if (run.taps.length > 1) {                 // a summed line opens out into its taps first
    ladderOpenRun = ladderOpenRun === run.eid ? null : run.eid;
    renderLadder();
    return;
  }
  const ev = run.taps[0];
  if(!classicLayout&&ev?.eid&&groupById(ev.gid))return RecordSheet.edit(ev.eid);
  /* WHAT IT WOULD PUT BACK. It writes a date AND an amount as you change them, and offered
     only Done - no way back from either. The date popup captures one value; this needs two. */
  const wasAt = ev.at, wasAmount = ev.amount;
  const eid = ev.eid;
  const live = () => state.events.find(v => v.eid === eid) || null;
  const pop = $('tally-value-pop');
  pop.textContent = '';
  const head = document.createElement('div');
  head.className = 'menu-head';
  head.textContent = (g ? g.name : 'Event') + (m ? ' · ' + ladderCell({ g, m }) : '') +
    (ev.pos ? ' · position ' + ev.pos : '');
  pop.appendChild(head);

  const when = document.createElement('input');
  when.type = 'datetime-local'; when.step = '1'; when.className = 'btn small';
  when.setAttribute('aria-label', 'Record date and time');
  when.value = toLocalInput(ev.at);
  when.addEventListener('change', () => {
    const t = fromLocalInput(when.value);
    const cur = live();
    if (t && setEventTime(cur, t)) { save(); renderAll(); if (modalId) renderModalEvents(modalId); }
    else when.value = toLocalInput(cur?.at || wasAt);
  });
  pop.appendChild(when);

  if (g && g.type === 'tally') {
    const host = document.createElement('div');
    pop.appendChild(host);
    numberControl(host, { min: 1, max: TALLY_MAX, value: ev.amount, name: 'Amount for this event',
      onChange: v2 => {
        const cur = live(); if (!cur) return;
        cur.amount = clamp(Math.round(v2), 1, TALLY_MAX);
        save(); renderAll(); if (modalId) renderModalEvents(modalId);
      } });
  }

  if (g && g.type!=='tally') {
    const edit=document.createElement('button');
    const amount=recordedQuantity(ev,g);
    edit.type='button'; edit.className='btn small';
    edit.textContent=amount?'Edit amount · '+quantityText(amount):'Add amount';
    edit.onclick=()=>{
      closeTallyValuePop(true);
      window.editRecordQuantity(live());
    };
    pop.append(edit);
  }
  if (ev.gid) pop.appendChild(recordReminderButton(ev));
  const row = document.createElement('div');
  row.className = 'tvp-row';
  const done = document.createElement('button');
  done.type = 'button'; done.className = 'btn small primary'; done.textContent = 'Done';
  const cancel = document.createElement('button');
  cancel.type = 'button'; cancel.className = 'btn small'; cancel.textContent = 'Cancel';
  cancel.title = 'Put it back to ' + fmtDay(wasAt) + ' ' + fmtClock(wasAt);
  cancel.addEventListener('click', () => {
    const cur = live();
    if (cur && !setEventTime(cur, wasAt)) return;
    if (cur && wasAmount !== undefined) cur.amount = wasAmount;
    save(); renderAll(); if (modalId) renderModalEvents(modalId);
    pop.hidden = true; tallyValueId = null;
  });
  row.appendChild(cancel);
  done.addEventListener('click', () => { pop.hidden = true; tallyValueId = null; });
  row.appendChild(done);
  pop.appendChild(row);
  showValuePop();
  tallyValueId = null;                        // this popup edits an event; it places no marker
  if (m) positionPlacePop(modalId ? NO_MARKER : m, pop);
}

/* Hu: with the ladder shut, the last marker you picked out of it can be lit again from here.
   It only exists while there IS one, so it never sits there meaning nothing. */
function renderRefocus() {
  const b = $('refocus-marker');
  if (!b) return;
  const live = lastFocusedMarker && byId(lastFocusedMarker) && !byId(lastFocusedMarker).archived;
  setHidden(b, !(live && !drawerOpen));
}

/* every change to the ladder goes through here, so "Last view" always has somewhere to go back
   to and nothing has to remember a tree of open nodes. */
function setLadderRule(patch, remember) {
  if (remember !== false) ladderLastRule = Object.assign({}, ladderRule);
  Object.assign(ladderRule, patch);
  renderLadder();
}

/* BUG-28: THE FACT OF A HOLD HAS TO OUTLIVE THE FINGER. On touch a tap-and-hold still delivers a
   click when the finger lifts, so the hold that opens a marker's page also clicks the row beneath
   it. This is what stops the row acting on that click.

   STAMPED WHEN THE FINGER LIFTS, NOT WHEN THE PAGE OPENED. BUG-28's own review found the earlier
   shape - a fixed window taken at open - outlived by any hold long enough to read what it had
   opened, about a second, and the click ran the row action anyway.

   IT HAD BEEN INERT. ladderLpUntil was declared in the shell and assigned by nothing, so this
   could only ever return false; both were deleted as dead code and are back here, working, with a
   row that presses the row for real. Nothing caught the first death because BUG-28's coverage sat
   in the quarantined suite, which the gate did not run - a file since measured to be unrunnable and
   thrown away. The row that presses the row for real is the coverage.

   app/groupbar.js CARRIES THE OLDER SHAPE - groupLpUntil is stamped inside the timeout, giving a
   400ms window from when the menu opens rather than from when the finger lifts. Same question, two
   answers. It is not changed here because no symptom has been reported against it and a guard has
   no business being rewritten on a hunch; it is named so the next person finds both. */
let ladderLpUntil = 0;
const justLadderLp = () => Date.now() < ladderLpUntil;

/* a press-and-hold, matching the body map's own long press */
function wireHold(el, fn) {
  let t = null, at = null, fired = false;
  el.addEventListener('pointerdown', evt => {
    if (evt.pointerType === 'mouse') return;          // a mouse uses right-click
    at = { x: evt.clientX, y: evt.clientY };
    fired = false;
    t = setTimeout(() => { t = null; fired = true; fn(); }, LONG_PRESS_MS);
  });
  const kill = evt => {
    if (t && at && evt && evt.clientX !== undefined &&
      (Math.abs(evt.clientX - at.x) > DRIFT_PX || Math.abs(evt.clientY - at.y) > DRIFT_PX)) { clearTimeout(t); t = null; }
    else if (t && (!evt || evt.type !== 'pointermove')) { clearTimeout(t); t = null; }
  };
  for (const e of ['pointermove', 'pointerup', 'pointercancel']) el.addEventListener(e, kill);
  /* a press that never became a hold leaves `fired` false and stamps nothing, so a scroll and an
     ordinary tap both keep their click */
  for (const e of ['pointerup', 'pointercancel']) el.addEventListener(e, () => {
    if (fired) { ladderLpUntil = Date.now() + 400; fired = false; }
  });
}

/* what a COLLAPSED group or marker shows in place of its children: the most recent line beneath
   it. For a tally that is the summed run - which carries its EARLIEST time, per Hu - not the
   latest individual tap. */
/* ladderSummaryFor stood here and is deleted. It answered "the most recent run for this group or
   marker" and no surface asked: the ladder collapses through ladderRollup inside buildRows, and
   the only call anywhere was the golden row that tested it. The unreferenced sweep reads checks/
   and so counted it live - correctly, by its own rule, and the rule is right; what it could not
   see is that the reference was the row FOR this function and nothing else. The claim that row
   made is now made against ladderRows, where the ladder really does collapse a marker. */

/* the drag's travel bound: how far down the panel's own box the finger may take it. This is a
   POINTER input measured at interaction time, not a layout input - nothing else consumes it and
   nothing is published. The replay-bar term it used to carry is gone: the bar lifts the whole
   drawer via the CSS `bottom` composition, so travel is within the panel box alone. */
const panelEl = () => $('ladder-panel');

function collapsedOffset() {
  const p = panelEl();
  return Math.max(0, p.offsetHeight - $('drawer-handle').offsetHeight);
}

function paintDrawer(offset) {
  panelEl().style.transform = 'translateY(' + offset + 'px)';
}

/* BUG-21: shut, the drawer is only translated off the bottom of the screen - its search box,
   its four tool buttons and every ladder row stayed in the tab order, so tabbing from the map
   walked into controls nobody could see. Everything below the handle is made inert while it is
   shut; the handle keeps its own place in the order, and answers Enter and Space like the
   button its role says it is. A part-dragged drawer counts as open, so its contents stay live. */
function syncDrawerInert() {
  for (const el of panelEl().children) {
    if (el.id === 'drawer-handle') continue;
    if (drawerOpen) el.removeAttribute('inert');
    else el.setAttribute('inert', '');
  }
}

/* the flag, the body class, the aria state and the tab order move together - a drag that ends
   open sets them too, so this is the one place that writes them */
function markDrawer(open) {
  drawerOpen = open;
  /* one bottom band, both directions: the sheet yields to the ladder exactly as the ladder
     yields to the sheet (Stage 2, D-d) */
  /* the one-band rule made the ladder and the group sheet yield to each other. The sheet is
     gone, and the chip menu that replaced it is a popover that closes itself. */
  /* the flag and the body class ARE the drawer's resting position now - the stylesheet owns
     both rest states, so there is nothing here to measure and nothing to publish (the 746px
     mid-collapse peek of f84b419 is structurally impossible) */
  renderRefocus();
  document.body.classList.toggle('drawer-open', open);
  $('drawer-handle').setAttribute('aria-expanded', String(open));
  syncDrawerInert();
  /* Hu: "pause when the ladder covers it". The ladder covers the MAP the replay draws on, so a
     running clock would burn through the log unwatched - opening the ladder stops it where it
     stands. The bar itself stays visible on its own strip below the open drawer (v2.117.1);
     collapsing shows the map again, same step, still paused. */
  if (open && replay.playing) replayPause();
}

function setDrawer(open, offset) {
  markDrawer(open);
  const p = panelEl();
  /* REST STATES BELONG TO THE STYLESHEET: closed is translateY(calc(100% - --handle-h)) and
     open is translateY(0), both driven by body.drawer-open. The inline transform survives for
     exactly one thing - a pinned or part-open position, which is a per-user px offset. BUG-20's
     guard shrank to the pin path: an unmeasurable panel (display:none off the body view) simply
     takes the class rest, which is correct on every view because nothing is measured. */
  if (!open) { p.style.transform = ''; return; }
  const pin = state.settings.drawerPin;
  const target = Number.isFinite(offset) ? offset
    : (Number.isFinite(pin) && p.offsetHeight && pin < collapsedOffset() - 4 ? Math.max(0, pin) : NaN);
  // After rotation an old pin can put the handle at the closed position.
  // Fall back to full height on that viewport, preserving the original pin.
  if (Number.isFinite(target) && target > 0) paintDrawer(target);
  else p.style.transform = '';
}

function currentDrawerOffset() {
  const m = /translateY\(([-\d.]+)px\)/.exec(panelEl().style.transform || '');
  return m ? parseFloat(m[1]) : (drawerOpen ? 0 : collapsedOffset());
}

function renderPin() {
  const pinned = Number.isFinite(state.settings.drawerPin);
  const b = $('drawer-pin');
  b.classList.toggle('on', pinned);
  b.setAttribute('aria-pressed', String(pinned));
  b.title = pinned ? 'Opening height is pinned here — tap to unpin' : 'Pin this height as where the ladder opens to';
}

/* ---------- the ladder opens itself ----------
   This line was the last of app.js's boot sequence. It stayed there when the ladder moved and
   became a call to a function that no longer existed at that point - auditLoadOrder named it by
   line and refused the build. It belongs here anyway: whether the ladder starts open is the
   ladder's business, not the shell's.

   IT RUNS BEFORE recordHistory(), not after, and the note here said after. This file is 39th
   of the 42 app scripts and app.js is last, so this line has already run by the time the
   shell's boot sequence starts. Nothing depends on the order: closing the drawer clears the
   inline transform and returns, reading no state and writing none - the closed rest position
   is the stylesheet's. Measured rather than argued, because the note asserted an ordering it
   did not have. */
setDrawer(false); // FEAT-08: the ladder starts as a closed drawer on every screen

/* ---------- THE LADDER'S OWN TOOLBAR ----------
   Expand, collapse, jump to the last one, and the refocus button. Four listeners that call
   setLadderRule and read lastFocused - both of which have been in this file since C1.
   The ladder was the first surface out and it went out without its own controls, left in the shell because the extractor could not carry top-level
   statements until C8. */

/* Hu: reaching for the measure tool is not a reason to lose the list you were reading. */
/* the three standard states. Expanded and Collapsed are the two ends of the same axis set;
   Last view goes back to whatever the rule was before the previous change, which is possible at
   all because the rule is ONE object rather than a tree of open nodes. */
/* O4 (Hu, 2026-08-19): these two patches wrote `amount`, a key the rule lost in v2.112.0
   when the axis became `sum` - so Collapsed never totalled and Expanded never un-totalled */
$('lad-expand').addEventListener('click', () => setLadderRule({ group: 0, marker: 0, date: 0, sum: 0 }));

$('lad-collapse').addEventListener('click', () => setLadderRule({ group: 1, marker: 1, date: 1, sum: 1 }));

$('lad-last').addEventListener('click', () => {
  if (!ladderLastRule) return;
  const back = ladderLastRule;
  ladderLastRule = Object.assign({}, ladderRule);   // so Last view toggles between the two
  setLadderRule(back, false);
});

$('refocus-marker').addEventListener('click', () => { if (lastFocusedMarker) focusMarker(lastFocusedMarker); });

/* ---------- AND THE PEEK PAST IT ----------
   Its only two callers are in this file - focusMarker and the row that scrolls a marker into view -
   and it was in app.js under the REPLAY banner, which it has nothing to do with. */

/* Hu: with the ladder up, a marker press moves the camera behind it - so the ladder gets out of
   the way for a moment and comes back. It fades out fast, holds, and fades back in fast, and the
   whole thing is deliberately SHORTER than the marker's own pulse, so whatever you were sent to
   find is still moving when the ladder has finished uncovering it. */
function peekPastLadder() {
  if (!drawerOpen) return;
  const p = panelEl();
  p.classList.remove('peeking');
  void p.getBoundingClientRect();      // restart it, exactly as flashMarker does
  p.classList.add('peeking');
}
/* ---------- AND THE HANDLE THAT WORKS IT ----------
   Tap, keyboard, drag and pin. This was the last of the drawer left in the shell, and
   the tenth module to be reunited with its own controls. It reached seven names in
   this file and none in the shell, so the move takes six crossings out and adds one -
   uiScaleFactor, which the drag needs to read the panel at the user scale.

   THE SWEEP DID NOT FIND IT, and that is worth knowing: halfmodules asked for a
   statement reaching exactly one moved module, and $ and clamp made this one look
   like three. Foundation is discounted now. */

/* ---------- FEAT-08: the ladder drawer ---------- */
(function wireDrawer() {
  const panel = $('ladder-panel');
  const handle = $('drawer-handle');
  let drag = null;

  // pointerup clears `drag` before the click arrives, so the fact of a drag has to outlive
  // it - without this the drawer snapped straight back after every mouse drag
  let draggedUntil = 0;
  const justDragged = () => Date.now() < draggedUntil;

  handle.addEventListener('click', evt => {
    if (evt.target.closest('#drawer-pin')) return;   // the pin is its own control
    if (justDragged()) return;                       // that was a drag, not a tap
    setDrawer(!drawerOpen);
  });

  /* BUG-21: the handle claims role="button" and takes focus, but only a pointer could work
     it - Enter and Space did nothing, so the ladder was unreachable without a touchscreen.
     Space is prevented as well as handled, or the page scrolls underneath it. */
  handle.addEventListener('keydown', evt => {
    if (evt.target.closest('#drawer-pin')) return;  // that is a button already
    if (evt.key !== 'Enter' && evt.key !== ' ' && evt.key !== 'Spacebar') return;
    if (evt.preventDefault) evt.preventDefault();
    setDrawer(!drawerOpen);
  });

  /* FEAT-21, as written: while it is expanded, a click or touch anywhere in it collapses it.
     Controls and ladder rows keep their own jobs - they were specified too - so this fires
     on the bare drawer surface between them. */
  panel.addEventListener('click', evt => {
    if (!drawerOpen || justDragged()) return;
    if (evt.target.closest('button, input, select, textarea, label, a, li, .drawer-handle, .chip, .grabber, .drawer-count, svg')) return;
    setDrawer(false);
  });

  handle.addEventListener('pointerdown', evt => {
    if (evt.target.closest('#drawer-pin')) return;
    drag = { y: evt.clientY, moved: false, base: currentDrawerOffset() };
    panel.classList.add('dragging');                 // no transition while a finger is on it
    try { handle.setPointerCapture(evt.pointerId); } catch (err) { /* best effort */ }
  });

  handle.addEventListener('pointermove', evt => {
    if (!drag) return;
    const fingerDy = evt.clientY - drag.y;            // viewport px: a finger's own travel
    if (!drag.moved && Math.abs(fingerDy) > 6) drag.moved = true;
    if (!drag.moved) return;
    /* BUG-55: drag.base comes from the transform and the clamp from offsetHeight, both in the
       panel's own scaled pixels - but the finger is measured in viewport ones. Added raw, the
       drawer travelled 1.5x the finger at 150% interface scale, so a slow peek-drag reached the
       bottom and latched shut while the finger was two thirds of the way down. The threshold
       above stays on the raw travel: that one is a question about the hand, not the geometry. */
    paintDrawer(clamp(drag.base + fingerDy / uiScaleFactor(), 0, collapsedOffset()));
  });

  const release = () => {
    if (!drag) return;
    panel.classList.remove('dragging');
    if (drag.moved) {
      draggedUntil = Date.now() + 400;   // outlive the click this release will generate
      // it stops exactly where it was let go — only a drag right to the bottom counts as closed
      const off = currentDrawerOffset();
      const shut = off >= collapsedOffset() - 4;
      markDrawer(!shut);
      /* a drag to the bottom is a CLOSE: the inline transform clears so the stylesheet's rest
         position owns the panel again; a part-open release keeps its px as the live position */
      if (shut) panel.style.transform = '';
    }
    drag = null;
  };
  handle.addEventListener('pointerup', release);
  handle.addEventListener('pointercancel', release);

  $('drawer-pin').addEventListener('click', evt => {
    evt.stopPropagation();
    if (Number.isFinite(state.settings.drawerPin)) {
      state.settings.drawerPin = null;
      toast('The ladder will open fully again');
    } else {
      /* BUG-27: the pin sits in the always-visible handle, so it could be pressed while the
         drawer was SHUT - which pinned the CLOSED height. After that, tapping the handle to
         open targeted clamp(pin, 0, collapsedOffset()) = the closed offset and repainted it
         shut, so the ladder simply would not open, and the value survived a reload. Your words
         were that the pin keeps "that dragged position"; a shut drawer is not one. */
      const off = Math.round(currentDrawerOffset());
      if (!drawerOpen || off >= collapsedOffset() - 4) {
        toast('Open the ladder to the height you want first, then pin it');
        return;
      }
      state.settings.drawerPin = off;
      toast('The ladder will open to here');
    }
    save(); renderPin();
  });
})();
