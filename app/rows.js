/* ---------- THE ROWS BOTH LISTS ARE MADE OF ----------
   One marker, one run of taps, one line. The row builder the LADDER draws beside the body map and
   the one HISTORY draws as a page are the same builder, and this is it: what a run is, where it
   breaks, how a run is summed, and what a cell says.

   IT BELONGS TO NEITHER SURFACE, WHICH IS WHY IT IS ITS OWN FILE. C1 took the ladder out and had
   to leave this behind - `historyRule` is History's sort rule, and filing it in app/ladder.js
   because of where it happened to be written would have been a boundary that lies. The same is
   true of the builder itself. Putting it in the ladder would make History's rendering depend on
   the ladder's file for the rows on History's own page.

   IT IS A LEAF NOW AND IT WAS NOT BEFORE. When C1 measured it, it reached out to seven names in
   the shell. It reaches TWO - groupShown and isCircuit - because the marker model went out in C11
   and took actives, byId, numberFor, rungOf and slotOf with it. This is the fourth cut in a row
   made cheap by the one before it, which is the whole argument for taking the models before the
   surfaces.

   historyRule AND ladderOpenRun ARE THE TWO SURFACES' STATE, held here beside the builder they
   configure: one is how History is sorted, the other is which summed run the ladder has open.
   They are the only mutable things in the file, and both are read by the builder below.

   IT LOADS BEFORE app/ladder.js so the ladder's backward reference resolves; its own use of
   `ladderRule` runs when a row is drawn, never when the file loads. */
'use strict';

/* ITEM 19. HISTORY'S DEFAULTS, and the reason each differs from the ladder's. headers off, so every
   row carries its own group and marker rather than sitting under a header - History is read as a
   list of records, not as a tree. Nothing collapsed, because a record you are looking for should
   not be folded into a summary of its neighbours. window 0, so every record gets its own line
   whatever its group folds at. sum off, so a row prints what it is showing rather than a total
   nobody asked for. Same shape as the ladder's rule, so the same tool reads both. */
let historyRule = Object.assign({}, HISTORY_DEFAULT);

let ladderOpenRun = null;                     // a summed tally line opened out by a click

/* every tap stays its own event; this is the READING of them. Consecutive events on one marker
   inside the window become a run: summed amount, earliest time, and the taps it was made of. */
/* ONE DISPLAYABLE LINE'S WORTH OF EVENTS, shaped like a run so that everything downstream - the
   cells, the amount, the event editor - goes on reading one thing.

   `at` is what the row SAYS happened, and the two modes differ there on Hu's rulings: a 15-second
   run shows its EARLIEST tap ("a collapsed tally shows the minimum date and time of that series"),
   a rollup shows its MOST RECENT ("it's most recent event, the associated marker").

   `amount` is the axis, and the axis is now a VALUE rule only: the window around the event the row
   shows, or the total of everything the row stands for. It used to decide how many rows there
   were as well, which is how six events became eleven rows. */
function ladderRun(evs, mode, rule) {
  const all = evs.slice().sort((a, b) => new Date(a.at) - new Date(b.at));
  const rep = mode === 'recent' ? all[all.length - 1] : all[0];
  if (!rep) return null;
  /* a 'run' bucket IS the window - it was built by chaining taps 15s apart, so it can span longer
     than 15s in total and every tap in it counts. Only a rollup has to measure a window, and it
     measures BACKWARDS from the most recent: "still sum any within 15 seconds of the most recent". */
  /* A RUN'S BUCKET IS ALWAYS SUMMED - folding taps into one line is what the window means, and a
     row covering three taps that printed one tap's amount would lose the other two silently. The
     toggle governs ROLLUPS, where a row stands for records spread across time: off, it shows the
     amount of the record it is displaying; on, the total of everything it stands for. */
  const r = rule || ladderRule;
  const counted = (mode === 'run' || r.sum) ? all : [rep];
  return {
    eid: rep.eid, at: rep.at, last: all[all.length - 1].at,
    amount: counted.reduce((n, v) => n + (Number.isFinite(v.amount) ? v.amount : 1), 0),
    unit: rep.unit, pos: rep.pos, gid: rep.gid, mid: rep.mid,
    taps: counted, all: all, mode: mode
  };
}

/* the 15-second buckets. Always 15 seconds now: the amount axis no longer widens or narrows this,
   because the collapse axes alone decide how many rows there are. */
function eventRuns(list, g, winOverride, rule) {
  const evs = list.slice().sort((a, b) => new Date(a.at) - new Date(b.at));
  /* THE GROUP'S OWN WINDOW, not the app-wide one. g.tally.window has been saved and editable all
     along with nothing reading it, so a group set to fold at 60 seconds folded at 15 like every
     other. 0 means do not fold at all, which is why the test is for a finite number rather than a
     truthy one. TALLY_WINDOW_S is what a group starts on, not what every group must use. */
  /* THE CALLER MAY OVERRIDE THE GROUP'S WINDOW. History says 0 - never fold - so that every record
     gets its own line whatever the group is set to. undefined means "use the group's", which is
     what the ladder passes; 0 is a real value and must not be mistaken for absent. */
  const secs = Number.isFinite(winOverride) ? winOverride
    : (g && g.tally && Number.isFinite(g.tally.window)) ? g.tally.window : TALLY_WINDOW_S;
  const win = secs * 1000;
  const buckets = [];
  for (const ev of evs) {
    const b = buckets[buckets.length - 1];
    const gap = b ? new Date(ev.at) - new Date(b[b.length - 1].at) : Infinity;
    if (b && win > 0 && gap >= 0 && gap <= win
        && amountUnit(ev, g) === amountUnit(b[0], g)) b.push(ev);
    else buckets.push([ev]);
  }
  return buckets.map(b => ladderRun(b, 'run', rule));
}

/* A ROLLUP gathers every event its key caught and shows ONE of them - the FIRST by default
   ("what day did we start this series", Hu's ruling) or the most recent under the rep toggle -
   named by the marker that made THAT record rather than by whichever marker happened to hash
   into the bucket first. A marker with no events at all keeps its row rather than vanishing
   (Hu, earlier). `rolled` is how many records the row stands for: the rep toggle dims when no
   row on screen carries a real choice. */
function ladderRollup(items, keyOf, rule) {
  const by = new Map();
  for (const it of items) {
    // A marker-free run needs its own action. Never let attachment reach
    // live records or combine measurements expressed in different units.
    const k = JSON.stringify([keyOf(it), it.orphan ? it.run.all[0].deadCopy?.id || true : false,
      it.run?.all[0].pendingLocation ? it.run.eid : null,
      it.run ? amountUnit(it.run, it.g) : null]);
    if (!by.has(k)) by.set(k, { g: it.g, m: it.m, evs: [], empty: null });
    const b = by.get(k);
    if (it.run) b.evs.push(...it.run.all);
    else if (!b.empty) b.empty = it;
  }
  const out = [];
  const mode = (rule && rule.rep) === 'recent' ? 'recent' : 'first';
  for (const b of by.values()) {
    if (!b.evs.length) { out.push(b.empty || { g: b.g, m: b.m, run: null }); continue; }
    const run = ladderRun(b.evs, mode, rule);
    out.push({ g: b.g, m: (run && run.mid ? byId(run.mid) : null) || b.m, run: run,
               orphan: isOrphanEvent(run), rolled: b.evs.length });
  }
  return out;
}

/* THE SHARED ROW BUILDER. Items 1 to 10: the ladder's row logic is a tool now, not the ladder's -
   both the ladder and History call it, and neither owns it. Nothing here was rewritten; it moved,
   and the two things that were BODY-PAGE ASSUMPTIONS came out as arguments.

   THE ARGUMENTS, and why each has to be one:
     rule     - which axes are collapsed, what sorts, whether headers take their own rows. Each page
                owns its own object of the same shape; ladderRule stopped being the only one.
     markers  - which markers to include. The ladder passes what the group bar is showing; History
                passes what the filter matches. Group visibility is a BODY-PAGE control - Hu's own
                ruling - so History must never inherit it, and the filter applies to History and not
                to the ladder. One argument settles both.
     orphans  - the records whose marker was deleted and kept. The caller decides which, because
                "hidden groups hide their orphans too" is a body-page rule and not a general one.
     window   - how many seconds fold into one row, overriding the group's own. undefined means use
                the group's; 0 means never fold, which is what makes History one line per record.
   Every one of these was a hard-coded reach into body-page state before. */
function buildRows(opts, ix) {
  const rule = (opts && opts.rule) || ladderRule;
  const key = rule.key, desc = rule.dir === 'desc';
  const groups = new Map(state.groups.map(g => [g.gid, g]));
  const markers = (opts && opts.markers) || [];
  const orphans = (opts && opts.orphans) || [];
  const win = opts ? opts.window : undefined;

  /* THE BASE: one item per run, plus a row for a marker that has no records at all. */
  const items = [];
  for (const m of markers) {
    const runs = eventRuns(eventsOfMarker(m.id, ix), groups.get(m.gid), win, rule);
    if (runs.length) for (const r of runs) items.push({ g: groups.get(m.gid), m: m, run: r });
    else items.push({ g: groups.get(m.gid), m: m, run: null });
  }
  /* ORPHANS go through the same bucketer as everything else - wrapping each one alone split a
     group's own run into separate lines the moment its marker went, so the same taps read as one
     dose before the delete and several after it. A record whose group has also gone still gets a
     row, because a record with no line anywhere cannot be resolved. */
  const detached = new Map();
  for (const v of orphans) {
    const key = JSON.stringify([v.gid, v.deadCopy?.id || null, v.pendingLocation ? v.eid : null]);
    if (!detached.has(key)) detached.set(key, []);
    detached.get(key).push(v);
  }
  for (const evs of detached.values()) {
    const g = groups.get(evs[0].gid) || null;
    for (const r of eventRuns(evs, g, win, rule)) {
      items.push({ g, m: NO_MARKER, run: r, orphan: true });
    }
  }

  /* COLLAPSE IS HIERARCHICAL, on Hu's agreement: the outermost collapsed axis decides the row set
     and the inner ones have nothing left to do.
       group   collapsed - one row per GROUP, its most recent event and that event's marker
       marker  collapsed - every marker keeps a row, its events rolled up to the most recent
       date    collapsed - one row per marker per calendar DAY
     A key with no marker falls back to its group, so a kept record whose marker was deleted still
     gathers with its own kind rather than with every other orphan. */
  const mKey = it => it.m && !it.orphan ? 'm:' + it.m.id : 'g:' + (it.g ? it.g.gid : 'none');
  /* the marker axis is SORT-AWARE (Hu's spec, per sort): under the group and marker sorts every
     marker keeps one row (identity rollup, "all markers listed ... most recent event"); under
     the TIME sort "if the same group or marker would be listed twice in a row they occur once" -
     an ADJACENCY fold that can only run after the sort, so the time-sorted case passes through
     here and folds below. The identity rollup was a no-op on one-event-per-marker data under
     the time sort, which is exactly the store the lever was pressed on and did nothing. */
  const markerAdjacent = rule.marker && !rule.group && rule.key === 'event';
  const display =
      /* a stray keys on ITSELF: rolling several under one "no group" heading gave the row a
         single Attach and Delete that spoke for markers the user could not see */
      rule.group  ? ladderRollup(items, it => (it.g ? it.g.gid
                                  : (it.m && isStray(it.m) ? 'stray:' + it.m.id : 'none')), rule)
    : rule.marker ? (markerAdjacent ? items : ladderRollup(items, mKey, rule))
    : rule.date   ? ladderRollup(items, it => mKey(it) + '|' + (it.run ? localDay(new Date(it.run.at)) : ''), rule)
    : items;

  const gName = it => (it.g && it.g.name) || '';
  const when = it => it.run ? new Date(it.run.at).getTime() : (it.m ? reportedAt(it.m, ix) : 0);
  /* "sort by marker create order". It sorted on the marker CELL, which is the text "#1" or a
     tally's value - so #10 sorted before #2, and a tally re-sorted itself every time its value
     changed. state.entries is creation order, so its index is the answer. */
  const createdAt = new Map(state.entries.map((m, i) => [m.id, i]));
  const mOrder = it => (it.m && createdAt.has(it.m.id)) ? createdAt.get(it.m.id) : Number.MAX_SAFE_INTEGER;
  /* the CLOCK reading with the date thrown away, which is what puts 09:00 on the 1st beside 09:00
     on the 30th. Local, because every other date in the app is (BUG-77). */
  const clockOf = it => {
    const d = new Date(when(it));
    return isNaN(d) ? 0 : d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  };
  const by = {
    group: it => gName(it), marker: it => mOrder(it), event: it => when(it),
    /* Time's two types share one key: stamp is the whole instant, clock is the reading alone. The
       Date column keeps 'event', so the two columns can never both claim to be the sorted one. */
    time: it => (rule.timeMode === 'clock' ? clockOf(it) : when(it))
  };
  const primary = by[key] || by.event;
  const cmp = (a, b) => {
    const pa = primary(a), pb = primary(b);
    if (pa < pb) return desc ? 1 : -1;
    if (pa > pb) return desc ? -1 : 1;
    /* "by group, sort rows by group, within each group, sort by date time". The tie-break is date
       and time for every key, which is also what keeps equal keys from shuffling renders. */
    return desc ? when(b) - when(a) : when(a) - when(b);
  };
  display.sort(cmp);
  /* Hu, 16: orphans are held at the TOP outside the sort, so it is clear they need resolution
     rather than surfacing wherever their date happens to put them. */
  display.sort((a, b) => (b.orphan ? 1 : 0) - (a.orphan ? 1 : 0));

  /* THE ADJACENCY FOLD. A stretch of consecutive same-group rows becomes one row standing for
     the whole stretch, showing its rep record (first by default) and that record's marker. The
     folded row keeps the stretch's SLOT in the sort - the stretch earned its position, the fold
     only decides what one line stands there. Orphans and empty markers are barriers: an orphan
     needs resolution and an empty marker has no record to pool, so each keeps its own row. */
  let folded = display;
  if (markerAdjacent) {
    folded = [];
    let block = null;
    const flush = () => {
      if (!block) return;
      if (block.items.length === 1) { folded.push(block.items[0]); block = null; return; }
      const pool = block.items.flatMap(x => x.run.all);
      const run = ladderRun(pool, (rule.rep === 'recent' ? 'recent' : 'first'), rule);
      folded.push({ g: block.g, m: (run && run.mid ? byId(run.mid) : null) || block.items[0].m,
                    run: run, rolled: pool.length });
      block = null;
    };
    for (const it of display) {
      const gid = it.g ? it.g.gid : null;
      if (it.orphan || !it.run) { flush(); folded.push(it); continue; }
      const unit = amountUnit(it.run, it.g);
      if (block && block.gid === gid && block.unit === unit) block.items.push(it);
      else { flush(); block = { gid, unit, g: it.g, items: [it] }; }
    }
    flush();
  }

  /* AN OPENED RUN SHOWS ITS TAPS, AND THIS IS THE READER ladderOpenRun NEVER HAD. The ladder has
     toggled that flag on every click of a summed line since the line existed, and nothing anywhere
     read it - renderLadder redrew byte-identical rows, so a run of more than one tap could not be
     opened. It is not only a missing disclosure: openEventEditor returns early for such a run, and
     a folded tap's AMOUNT has no editor anywhere else in the app. The marker page lists every
     record with an editable date, and prints the amount as text.

     IT EXPANDS AFTER THE FOLD, so the opened line keeps the slot the sort gave it rather than
     re-collapsing, and the folded row STAYS - it is the way back. Clicking it again toggles the
     flag off, which is the close.

     IT IS PASSED IN, not read from the module. History shares this builder and has its own state;
     ladderOpenRun is the ladder's, so only ladderRows hands it over. Under a group collapse there
     are no event rows and openEventEditor is unreachable, so there is nothing to open. */
  const openRun = opts ? opts.openRun : null;
  if (openRun && !rule.group) {
    const out = [];
    for (const it of folded) {
      out.push(it);
      if (!it.run || it.run.eid !== openRun || it.run.taps.length < 2) continue;
      for (const t of it.run.taps.slice().sort((a, b) => new Date(a.at) - new Date(b.at))) {
        /* mode 'run' on a single tap counts that tap, whatever the sum toggle says: the line is
           the tap, so there is nothing else it could be showing. */
        out.push(Object.assign({}, it, { run: ladderRun([t], 'run', rule), opened: true, rolled: 0 }));
      }
    }
    folded = out;
  }

  const rows = [];
  if (rule.group) {
    /* collapsed, the group row IS the line - it carries the marker, the date, the time and the
       amount rather than heading rows that carry them. */
    for (const it of folded) rows.push({ kind: 'group', it: it, rule: rule });
    return rows;
  }
  /* ITEM 11, HEADERS OFF: no header rows at all, and every row carries its own group and marker.
     History's default, and the view the ladder had before v2.98.0. */
  if (!rule.headers) {
    for (const it of folded) rows.push({ kind: 'event', it: it, rule: rule });
    return rows;
  }
  /* HEADERS ON CHANGE, not once per distinct value - which is what lets the same group appear twice
     under a date sort and once under a group sort. */
  let lastG = null, lastM = null;
  for (const it of folded) {
    const gid = it.g ? it.g.gid : null;
    const mid = it.run?.all[0].pendingLocation ? it.run.eid
      : it.orphan ? it.run.all[0].deadCopy?.id || NO_MARKER_ID : it.m?.id || null;
    if (gid !== lastG) { rows.push({ kind: 'group', it: it, rule: rule }); lastG = gid; lastM = null; }
    /* Collapsed, every item IS a marker and takes a marker row. Expanded, a marker row opens on
       change and CARRIES THAT MARKER'S FIRST RUN - emitting a header and an event row beneath it
       put the marker's own first event one line below its name, which Hu corrected. */
    /* an OPENED tap is never a header. It is one of the records the line above it stands for, so
       it takes an event row whatever the marker axis says - otherwise opening a run under a
       collapsed marker would emit a column of marker headers for one marker. */
    if (!it.opened && (rule.marker || mid !== lastM)) { rows.push({ kind: 'marker', it: it, rule: rule }); lastM = mid; }
    else rows.push({ kind: 'event', it: it, rule: rule });
  }
  return rows;
}

/* THE LADDER'S CALL. What the group bar is showing, and the orphans of those same groups - hiding
   a group hides its records too, which is a body-page rule rather than a general one. */
function ladderRows(ix) {
  const shown = state.groups.filter(g => groupShown(g.gid)).map(g => g.gid);
  /* the index goes down as buildRows' SECOND argument, past the options object - it is not an
     option of the ladder, it is the render it belongs to */
  return buildRows({
    rule: ladderRule,
    /* a STRAY is always listed: hiding a group hides its records, but a stray belongs to no
       group, so no group's visibility can speak for it - and it was dropped entirely here,
       which is why one could sit on the body map and appear in no list at all */
    markers: actives().filter(m => (shown.includes(m.gid) || isStray(m))
      && (!filterIsOn() || matchesFilter(m, ix))),
    /* as in History: the index has the sentinel's records already grouped */
    orphans: eventsOfMarker(NO_MARKER_ID, ix).filter(v => (!v.gid || shown.includes(v.gid)) && matchesOrphanEvent(v)),
    /* the ladder's own state, and only the ladder's - History never opens a run out, because
       it never folds one: it passes window 0 so every record already has its own line. */
    openRun: ladderOpenRun
  }, ix);
}

/* what the MARKER column says. A series marker is its number; a tally marker is the VALUE it
   holds - which is a different thing from the Amount column beside it, that being what an event
   carried when it happened. One definition, so a check reads the same answer the screen does. */
function ladderCell(row, rungs) {
  if (!row || !row.m) return 'no marker';
  if (row.g && row.g.type === 'tally') return tallyAmountOf(row.m) + ' ' + tallyUnit(row.g);
  const sl = slotOf(row.m.id);   // Stage 1: the same per-group number the face wears
  /* the rung comes from the caller's ONE pass when there is one. Asked per row, rungOf walks
     every entry in the store to count to this marker - so a ladder of N rows over a store of
     M markers did N*M work to print N numbers. rungMap already existed for exactly this. */
  const rung = rungs ? (rungs.get(row.m.id) || 0) : rungOf(row.m.id);
  return '#' + (sl ? sl.num : numberFor(rung, row.g));
}

/* the DOM. Five columns on every row so the two views line up exactly, which is what makes
   expanding and collapsing read as the same list rather than two. */
/* the amount column: a tally shows its summed value and unit, a circuit shows where round the
   loop it was, a plain series has nothing to count - which is why the column is blank on a series
   row rather than showing a zero, per Hu's "if an amount the amount". */
function runAmount(g, r) {
  if (!r) return '';
  /* THE COUNT RIDES ON EVERY GROUPED LINE (Hu, 2026-08-26): a circuit site tapped three times
     folded to one row that said only 'pos 2', and nothing anywhere conveyed the three. The
     count is r.all.length - everything the line STANDS FOR - not r.taps, which under the rep
     toggle is only the record being displayed. A tally already carried a count and now counts
     the same thing as everyone else. */
  const n = (r.all || r.taps || []).length;
  const many = n > 1 ? ' ×' + n : '';
  if (isAmount(r, g)) return r.amount + ' ' + amountUnit(r, g) + many;
  if (isCircuit(g) && r.pos) return 'pos ' + r.pos + many;
  return n > 1 ? '×' + n : '';
}
