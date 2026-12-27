/* ---------- ROTATION SETS AND CIRCUITS ----------
   A rotation set is a course laid out once and then walked: the markers in order, which one comes
   next, placing into the circuit, closing it, extending it, and the text its card shows - how many
   loops, the site name, what was last done and what is due.

   IT CAME OUT BECAUSE THE GESTURE LAYER CANNOT MOVE UNTIL IT HAS. The stage's pointer handling
   reaches sixteen names in the shell, and SIX of them are here: isCircuit, circuitPlacing,
   offerCloseCircuit, offerExtendCircuit, placeIntoCircuit and recordCircuitEvent. A tap on the
   body asks whether a circuit is being laid before it decides what the tap means. This batch is
   the second of three that have to happen before the gestures are cuttable - measure went first,
   tally placing is next.

   THE set* FAMILY IS THE ROTATION SET'S, NOT A SETTER'S. setMembers, setLoopCount, setSiteName,
   setLastText and setDueText read as verbs and are not: "set" is the noun here, the course itself.
   They compose the text on its card, and they were filed under a rotation banner correctly - which
   after eleven banners that were not, is worth recording.

   SEVEN NAMES REMAIN IN THE SHELL and five are the group bar - comeToBody, groupsChanged,
   renderGroupBar, repaintGroupCards, setActiveGroup - which the measurement has now refused twice
   because it waits on the very gestures this file is clearing the way for. renderStage is the
   shell's by right, and flashMarker sits under the replay banner without being replay.

   cleanList SAT UNDER THE SAME BANNER AND DID NOT COME. It had no callers anywhere in the
   repository - recorded in C7 and still true then - and moving dead code into a new module would
   have given it a home it had not earned. It is deleted now rather than moved. */
'use strict';

/* ---------- rotation sets ---------- */
function setMembers(g) {
  if (!g.rotation) return [];
  return g.rotation.order.map(id => byId(id)).filter(e => e && !e.archived && e.gid === g.gid);
}

function nextInSet(g) {
  if (!g.rotation) return null;
  const r = g.rotation;
  const mem = setMembers(g);
  /* ONE ANSWER. This asked cycleModeSet and completed - two more names for the same idea,
     which is how a looping ring could go on handing out sites while its card said it was done. */
  if (!mem.length || g.loop === 'complete') return null;
  const cursor = r.skipId || r.lastId;
  if (!cursor) return mem[0];
  const i = mem.findIndex(e => e.id === cursor);
  if (i === -1) return mem[0];
  if (i === mem.length - 1) return mem[0];   // the wrap; `complete` already returned above
  return mem[i + 1];
}

/* A CIRCUIT IS A TYPE. This read "a series group that happens to carry a rotation", which is
   why the one thing the app calls a circuit had no name of its own anywhere a user could see. */
const isCircuit = g => !!(g && g.type === 'circuit');

/* Hu's rule, and it is what repairs the circuits already out there: A CIRCUIT WITH NO MARKERS IS
   LAYING OUT, whatever its stored state says. An explicit start function existed but nothing
   reachable ever called it (Stage 0 removed it), so every circuit made through the Settings
   "Use in order (rotation)" checkbox was born running -
   and the first tap on the body answered "this circuit is complete, add more markers to it?"
   before it had a single marker. Deriving it needs no migration and cannot go stale. */
const circuitPlacing = g => isCircuit(g) && !!g.rotation &&
  (g.rotation.state === 'placing' || setMembers(g).length === 0);

/* close the ring at whatever length it has reached. Called two ways: automatically when a known
   target is met, and from the user clicking a marker during layout. */
function closeCircuit(g) {
  if (!isCircuit(g) || !g.rotation || g.rotation.state !== 'placing') return false;
  /* nothing laid yet: "closing" an empty ring is abandoning the lay-out. The old path flipped
     it to running and toasted 'closed with 0 markers' - a lie twice over, since the checkbox
     stayed ticked and zero members meant it was still laying out the moment it came back. */
  if (!g.rotation.order.length) {
    g.rotation = cleanRotation({ rotation: { order: [] } }, 'circuit');
    if (state.settings.activeSetGid === g.gid) state.settings.activeSetGid = null;
    save(); renderStage(); renderLadder(); renderGroupBar(); repaintGroupCards();
    toast('Lay-out cancelled \u2014 the circuit has no sites yet');
    return true;
  }
  g.rotation.state = 'running';
  g.rotation.target = g.rotation.order.length || null;
  save(); renderStage(); renderLadder(); renderGroupBar();
  toast('Circuit closed with ' + g.rotation.order.length + ' marker' +
    (g.rotation.order.length === 1 ? '' : 's'));
  return true;
}

/* ---------- STAGE 3: rotation setup is ONE guided lay-out ----------
   The old checkbox handler seeded the ring from live members NEWEST-first (the reverse of
   both placement order and the ring's own append order), never activated the group (the
   layout mode it armed only works on the ACTIVE group), and left the sheet covering the map
   it had just armed. The flow replaces the handler; the control stays a checkbox. */
async function startRotationLayout(gid) {
  const g = groupById(gid);
  /* refuse a circuit whose ring is already laid, not one that HAS a ring - every circuit has
     one from the moment it is made. Seeding a ring that already holds sites would silently
     throw away the order the user laid. */
  if (!g || !isCircuit(g) || !g.rotation) return false;
  /* setMembers only counts sites that still EXIST and are not archived, so a ring naming
     deleted or archived markers reads as empty and this correctly offers to lay it out again.
     A ring with live sites is refused, because seeding over it would throw away the order the
     user laid. */
  if (setMembers(g).length) return false;
  /* one lay-out at a time - the chips' 'clicking any group ends the cycle' rule, applied
     here too: a first lay-out left mid-flight closes at its count (or unticks if empty) */
  for (const og of state.groups) {
    if (og.gid !== gid && isCircuit(og) && og.rotation && og.rotation.state === 'placing') closeCircuit(og);
  }
  const members = state.entries.filter(x => x.gid === gid && !x.archived);
  if (members.length) {
    const n = members.length;
    if (!await confirmBox('Start the rotation with its ' + n + ' marker' + (n === 1 ? '' : 's') +
        ' in the order they were placed?', 'Use placement order')) {
      repaintGroupCards();               // the checkbox tells the truth again
      return false;
    }
    /* PLACEMENT order - oldest first, by seq, with the create stamp breaking ties: markers
       from a pre-seq store all carry seq 0, and without the tiebreak a stable sort kept them
       in entries order - NEWEST-first, the exact inversion this stage exists to kill. */
    const order = members.slice().sort((a, b) =>
      ((a.seq || 0) - (b.seq || 0)) || (new Date(a.created) - new Date(b.created))).map(x => x.id);
    g.rotation = cleanRotation({ rotation: { order, state: 'running' } }, 'circuit');
    setActiveGroup(gid);
    groupsChanged();
    toast('Rotation on \u2014 ' + setDueText(g));
    return true;
  }
  /* an empty group lays out on the body: the group takes the taps, the sheet gets out of the
     map's way, and one line says the whole task */
  g.rotation = cleanRotation({ rotation: { order: [], state: 'placing' } }, 'circuit');
  setActiveGroup(gid);
  comeToBody();
  groupsChanged();
  toast('Laying out ' + g.name + ' \u2014 tap the body for each site, in order. Press any marker to finish.');
  return true;
}

async function stopRotation(gid) {
  const g = groupById(gid);
  if (!g || !g.rotation) return false;
  const r = g.rotation;
  /* progress is the ring and its history - a virgin rotation switches off silently */
  if (r.order.length || r.usedCount || r.lastId) {
    if (!await confirmBox('Clear this circuit\u2019s order and progress? The markers stay, and it is still a circuit \u2014 you can lay it out again.', 'Clear it')) {
      repaintGroupCards();
      return false;
    }
  }
  /* the ring and its history are cleared; the group remains the circuit it was created as */
  g.rotation = cleanRotation({ rotation: { order: [] } }, 'circuit');
  if (state.settings.activeSetGid === gid) state.settings.activeSetGid = null;
  groupsChanged();
  return true;
}

/* Escape's cancel is for the GUIDED lay-out - a STORED placing state - never for a running
   rotation the derived rule repaired into placing because its sites were archived away: that
   one keeps its use history and stopRotation's confirm is its only exit. An empty ring undoes
   the tick; a part-laid ring closes at that count (the marker press CONFIRMS its close first;
   Escape closes immediately - a closed ring is reopenable by extending, so the lighter touch
   is deliberate). */
/* A CIRCUIT CAN HAVE NO RING, and this was the one function in the file that did not know it.
   Jab.clean defaults `rotation` to null while leaving `type` as 'circuit', so any stored group
   whose rotation field is missing or unreadable comes back in exactly that shape. Its two
   neighbours guard for it - setMembers returns [] and circuitPlacing tests !!g.rotation - and this
   read g.rotation.state straight through the isCircuit check that had just established the type.

   THE REACHABLE FAULT WAS THE ESCAPE KEY, its only caller: open a log whose circuit group lost its
   rotation, make that group active, press Escape, and the handler threw. */
function placingActiveGroup() {
  const g = state.settings.activeGid && groupById(state.settings.activeGid);
  return g && isCircuit(g) && g.rotation && g.rotation.state === 'placing' ? g : null;
}

function cancelRotationLayout(g) {
  if (g) closeCircuit(g);   // closeCircuit owns both endings: cancel-empty and close-at-count
}

/* the user clicked a marker while the active group is laying out. Any marker does this - the
   golden set's one exception to "clicking a marker does what that marker expects". */
async function offerCloseCircuit(g) {
  const n = g.rotation.order.length;
  if (!n) { toast('Place a marker before closing the circuit'); return false; }
  if (!await confirmBox('End this circuit with ' + n + ' marker' + (n === 1 ? '' : 's') + '?', 'End circuit')) return false;
  return closeCircuit(g);
}

/* a click in empty space on a CLOSED circuit places nothing - it asks whether to reopen it. */
async function offerExtendCircuit(g) {
  if (!await confirmBox('This circuit is complete. Add more markers to it?', 'Add more')) return false;
  g.rotation.state = 'placing';
  g.rotation.target = null;            // reopened circuits are always the unknown-count kind
  save(); renderStage(); renderLadder(); renderGroupBar();
  return true;
}

/* lay one marker into the ring. Records NO event - Hu: "we won't create events during that
   state" - and closes the ring itself once a known target is met. */
function placeIntoCircuit(g, evt) {
  const pt = toScene(evt);
  if (!pt) { toast('Tap on the body — or just beside it — to place a marker'); return null; }
  /* addEntry -> assignGroup already puts the marker in the ring, guarded against duplicates
     (app.js assignGroup). Pushing here as well put every marker in twice and made a
     known-count circuit close at half its length. */
  const e = addEntry(pt.x, pt.y, { noEvent: true, gid: g.gid });
  if (!e) return null;
  if (g.rotation.target && g.rotation.order.length >= g.rotation.target) closeCircuit(g);
  else { save(); renderStage(); renderLadder(); }
  return e;
}

/* the loop itself: clicking a marker in a running circuit records an event on it and moves the
   next and last round the ring. */
/* THE OFF-ORDER TAP'S TWO HONEST ANSWERS (Hu, 2026-08-26). A circuit runs in strict order now:
   a plain tap records only on the next site. Tapping any other member is a real thing people do
   - the planned site is unusable, or a dose genuinely happened out of turn - so it asks instead
   of guessing:
     MOVE the circuit here    record on this site and continue the ring from it (the old loose
                              behaviour, now a stated choice rather than a silent surprise)
     a ONE-OFF                record on this site and leave the ring where it was - the next
                              site is still the next site, still wearing its ring
   Cancel does nothing. The one-off is addEvent alone, never advanceSet, so it cannot advance
   the loop count or complete a ring - a loop is laps of the ORDER, and a one-off is not a lap. */
function offerOffOrderCircuit(g, e, nx) {
  openChooser('Not the next site', [
    { gid: 'move', label: 'Move the circuit here — record and continue from this site' },
    { gid: 'oneoff', label: 'Record a one-off here — ' + markerName(nx) + ' stays next' }
  ], pick => {
    if (groupById(g.gid) !== g || groupOf(e) !== g || e.archived || nextInSet(g) !== nx) {
      toast('The circuit changed. Check the next site.');
      return;
    }
    if (pick === 'move') { recordCircuitEvent(g, e); return; }
    if (pick !== 'oneoff') return;
    recordWithQuantity(g, e, opts => {
      const commit = beginMapActivity(g);
      const ev = addEvent(e, {...opts, noMatch:true});
      if (!ev || !commit()) return;
      renderStage(); renderLadder(); renderSchedBanner();
      flashMarker(e.id);
      const message = 'One-off recorded — ' + markerName(nx) + ' is still next';
      if (g.quantity) mapRecordToast(ev, message);
      else toast(message);
    });
  });
}

function recordCircuitEvent(g, e, manualTap=false) {
  if (!g || !e || !g.rotation || groupOf(e) !== g || e.archived || !g.rotation.order.includes(e.id)) return false;
  return recordWithQuantity(g, e, quantity => {
    const record=choice=>{
      const opts={...quantity,...choice};
      const commit = beginMapActivity(g);
      const ev = addEvent(e, opts);
      if (!ev) return false;
      if (!opts.extraRecord && opts.timingPlan?.complete!==false) advanceSet(g, e.id, false, ev.at);
      if (!commit()) return false;
      renderStage(); renderLadder(); renderSchedBanner();
      flashMarker(e.id);
      if (g.quantity) mapRecordToast(ev, 'Recorded at ' + markerName(e));
      return true;
    };
    return manualTap?recordTiming.map(g,e,record):record({});
  });
}

function advanceSet(g, id, skipped = false, actual = new Date().toISOString()) {
  if (!g.rotation) return false;
  const r = g.rotation;
  const mem = setMembers(g);
  const hit = mem.find(e => e.id === id);
  if (!hit) return false;
  // Passing a site advances the ring even on its final lap. Only an
  // actual use changes the last-used marker, time and use count.
  if (skipped) r.skipId = id;
  else {
    r.skipId = null;
    r.lastId = id;
    r.lastUsedAt = actual;
    r.usedCount = (r.usedCount || 0) + 1;
  }
  /* A LOOP COMPLETES WHEN THE RING COMES BACK ROUND - using the last site is what closes it.
     That is the only event in the model, and everything else is arithmetic on it: the count of
     loops that HAPPENED goes up, and a counted ring spends one of the ones it was given.
     Hu: "when the current count is 0 the state changes to complete when the last marker is
     used" - both halves are this one moment, which is why they are one branch. */
  if (mem.length && mem[mem.length - 1].id === id) {
    g.loopsDone = (g.loopsDone || 0) + 1;
    if (g.loop === 'counting') {
      g.loopLeft = Math.max(0, (g.loopLeft || 0) - 1);
      if (g.loopLeft === 0) g.loop = 'complete';
    }
  }
  return true;
}

/* THE ONE WRITER OF THE LOOP COUNT. A user raising it on a finished ring is how they carry on,
   so this reopens as well as sets - and it gives them the DIFFERENCE, not the whole number
   again, because loopsDone already holds what happened and asking for five when two are done
   means three to run. Passing null returns the ring to continuous. */
function setLoopCount(g, n) {
  if (!g || g.type !== 'circuit') return false;
  if (!Number.isFinite(n) || n < 1) {
    g.loop = 'continuous'; g.loopCount = null; g.loopLeft = null;
    return true;
  }
  const want = Math.min(Math.round(n), MAX_ORDER);
  g.loopCount = want;
  g.loopLeft = Math.max(0, want - (g.loopsDone || 0));
  g.loop = g.loopLeft === 0 ? 'complete' : 'counting';
  return true;
}

/* IDEA-20, as specified: a set shows which was LAST and which is next. */
function setSiteName(e) { return e ? (e.label || 'rung ' + rungOf(e.id)) : null; }

function setLastText(g) {
  const r = g.rotation;
  const last = r && r.lastId ? byId(r.lastId) : null;
  /* BUG-65: a Merge restore brings the group back without its markers - they moved to Site when
     it was deleted, exactly as the confirm promised. A marker that no longer belongs to this
     group is not this rotation's history, however faithfully lastId remembers it. */
  if (!last || last.archived || last.gid !== g.gid) return '';
  const when = r.lastUsedAt ? ' (' + fmtShort(r.lastUsedAt) + ')' : '';
  return 'last: ' + setSiteName(last) + when;
}

function setDueText(g) {
  const r = g.rotation;
  if (!r) return '';
  /* BUG-65: "nothing due" reads as "you are up to date", which is the opposite of the truth
     when the rotation holds no sites at all. */
  if (!setMembers(g).length) return 'no sites in this rotation yet';
  const lastBit = setLastText(g);
  const lead = lastBit ? lastBit + ' \u00b7 ' : '';
  if (g.loop === 'complete') return lead + 'run complete \u2014 raise the loops to carry on';
  const next = nextInSet(g);
  if (!next) return lead + 'nothing due';
  /* the due rule's interval half lived here. It answered "when is this owed again" with its
     own machinery beside the SCHEDULE that answers it properly, on the same card. */
  return lead + 'next: ' + setSiteName(next);
}
