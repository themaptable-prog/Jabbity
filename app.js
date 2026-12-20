/* Jabbity — tap-a-spot body map logger. Zero dependencies; runs from disk or any static host. */
'use strict';

/* APP_VER moved to app/base.js */

/* THE ERROR BANNER. Set to false for a shipping "complete" build; it stays in the code either way.
   Why it exists: BUG-82 threw during top-level evaluation and killed the boot from v2.64.0 to
   v2.68.0. The app looked fine, 917 checks passed, and the only trace was one line in a console
   nobody had open. There is no browser setting that flags a console error, so the app says so
   itself - and because it lives inside the single file, anyone the build is shared with gets it too.

   This MUST be the first thing after the version. window.onerror only catches what throws AFTER
   the listener is registered, and the whole point is to catch a throw in this file's own top-level
   run. Nothing above it may fail. It uses getElementById directly for the same reason: $ is not
   defined yet, and neither is anything else. */
/* THE LIBRARY IS A HARD DEPENDENCY NOW. Every cap and vocabulary below is read from it rather
   than written out a second time here - a limit that exists in two files is a limit that will one
   day disagree with itself. If it is missing the app cannot be trusted to clamp anything, so it
   says so plainly instead of running with undefined bounds. */
if (typeof Jab === 'undefined' || !Jab.limits || !Jab.vocab) {
  throw new Error('Jabbity: the record library did not load - check the lib/ script tags in index.html');
}
/* ERROR_BANNER moved to app/base.js */
(function () {
  if (!ERROR_BANNER) return;
  let shown = false;
  const say = what => {
    if (shown) return;                       // one error is the signal; a cascade is noise
    shown = true;
    try {
      const el = document.getElementById('error-dot');
      if (!el) return;
      /* Hu: a floating indicator rather than a message. The banner said too much and took the
         top of the screen for a fault the console already describes in full. The title carries
         the detail for a hover.
         THE SECOND HALF OF THIS PARAGRAPH WAS A QUARANTINE NOTE and it outlived the quarantine:
         it read "once Reports and History are deliberately broken, a red bar over the body page
         is noise about something we have chosen not to fix yet". Both surfaces are live and both
         carry golden rows, so the sentence described a build that no longer exists while sitting
         in the one place a reader goes to find out what an error means. */
      el.title = 'Jabbity hit an error (v' + APP_VER + '): ' + what +
        ' — open the browser console for the detail';
      el.removeAttribute('hidden');
    } catch (e) { /* if even this fails there is nothing left to report with */ }
  };
  window.addEventListener('error', e => say(e && e.message ? e.message : 'script error'));
  window.addEventListener('unhandledrejection', e =>
    say('unhandled promise rejection' + (e && e.reason ? ': ' + e.reason : '')));
})();
/* STORE_KEY moved to app/base.js */
/* SVG_NS moved to app/base.js */

/* PALETTE moved to app/base.js */
/* RECENT_COLOUR moved to app/base.js */
/* BASE_COLOUR moved to app/base.js */
/* SYMBOLS moved to app/base.js */
/* EMOJI moved to app/base.js */
/* THEMES moved to app/base.js */
/* SHAPES moved to app/base.js */

/* KEY_ACTIONS, defaultKeys and cleanKeys lived in app/base.js and are deleted with the whole
   keyboard system (2.189.0, Hu's ruling: this is a phone app) - base.js records what survived */


/* FORMS moved to app/base.js */
/* SELECTORS moved to app/base.js */
/* MAX_STYLES moved to app/base.js */
/* UNITS moved to app/base.js */
/* UNIT_MS moved to app/base.js */
/* MAX_RECENTS moved to app/base.js */
/* HEX moved to app/base.js */

/* SIZE_MIN moved to app/base.js */
/* HISTORY_DEFAULT moved to app/base.js */
/* HIST_SORT_KEY moved to app/base.js */

/* ZOOM_MIN moved to app/base.js */
/* FIG_HEAD_Y moved to app/base.js */
/* LABEL_GAP moved to app/camera.js */
/* FRAME_PAD_TOP moved to app/camera.js */
/* CAM_KEEP moved to app/base.js */
/* TALLY_MAX moved to app/base.js */
/* TALLY_WINDOW_S moved to app/base.js */
/* MAX_GROUPS moved to app/base.js */
/* MAX_TALLY moved to app/base.js */

/* NO_MARKER_ID moved to app/base.js */
/* NO_MARKER moved to app/base.js */
/* isOrphanEvent moved to app/base.js */

/* storeTooNew moved to app/store.js */
/* storeTooOld moved to app/store.js */
/* storeUnreadable moved to app/store.js */
/* trimNotes moved to app/base.js */
/* noteTrim moved to app/base.js */
/* FIG_W moved to app/base.js */

/* radiusFor moved to app/base.js */

/* textOn moved to app/base.js */

/* memStore moved to app/store.js */
/* STORAGE_MB_MIN / MAX moved to app/base.js - applySettings reads them inside load(),
   which is why they were hoisted up here in the first place; the reasoning travelled
   with them. */
/* storageWarned moved to app/store.js */

/* rawLoad moved to app/store.js */
/* rawSave moved to app/store.js */
/* B1: this lives up here because load() -> applySettings -> cleanExportPresets reads it.
   Declared beside its old home it sat in the temporal dead zone during load, threw, and the
   blanket catch swallowed the throw - silently dropping groups, the passcode and every
   setting assigned after it, permanently, as soon as one export preset existed. */
/* the EXPORT_FIELDS/preset vocabulary stood here until R3: the new exports are option-light
   (one events checkbox, one split select, a side per PNG button), so there is nothing left for
   a preset to remember and the options panel it fed is gone (R4). */

/* rawClear moved to app/store.js */

/* BODY_CM_REF moved to app/defaults.js */
/* BODY_W_MIN moved to app/defaults.js */

/* defaultView moved to app/defaults.js */

/* defaultSettings moved to app/defaults.js */
/* defaultZoomViews moved to app/defaults.js */
/* cleanZoomViews moved to app/defaults.js */

/* defaultQuickTimes moved to app/defaults.js */

/* cleanQuickTimes moved to app/defaults.js */

/* quickISO moved to app/defaults.js */

/* ---------- IDEA-20/39/31: groups ----------
   A group collects markers and can style them as one. Kinds:
     plain — a category (injections, injuries, a rash...)
     set   — a rotation: ordered sites used in turn, with a due rule
     tally — counting markers: tapping a member adds a timestamped line
   Precedence for every visual aspect, decided once and used everywhere:
     the marker's own value > its group's value (per-field, when apply-to-all is on)
     > a matching rule > the app-wide setting. A marker the user pinned stays pinned. */


/* cleanRotation moved to app/store.js */
/* cleanTallyCfg moved to app/store.js */

/* cleanGroups moved to app/store.js */

/* groupOf moved to app/groups.js */
/* isStray moved to app/groups.js */
/* groupById moved to app/groups.js */

/* newGroup moved to app/groups.js */
/* groupKindLabel moved to app/groups.js */
/* ensureAnyGroup moved to app/groups.js */
/* homeGroup moved to app/groups.js */
/* homeOrphans moved to app/store.js */


/* nextGroupName moved to app/groups.js */

/* fitName moved to app/groups.js */
/* nameTakenIn moved to app/groups.js */
/* freeNameIn moved to app/groups.js */
/* groupNameTaken moved to app/groups.js */
/* styleNameTaken moved to app/groups.js */
/* ruleNameTaken moved to app/groups.js */
/* renameStyle moved to app/groups.js */
/* renameRule moved to app/groups.js */
/* renameGroup moved to app/groups.js */

/* dropFromRotations moved to app/groups.js */
/* resolvePinClash moved to app/groups.js */

/* assignGroup moved to app/groups.js */

/* attachStray moved to app/groups.js */
/* offerAttachStray moved to app/groups.js */

/* IS THIS MARKER DRAWN ON THE BODY MAP? Three levels, the same three states, read TOP DOWN -
   app, then its group, then the marker itself - and the first level that does not say 'auto'
   decides. Beneath all three the RULES still speak: a rule whose form is 'hidden' hides what it
   takes, which is why this answers only the record's half and resolveLook answers the other.

   HIDING IS A BODY-MAP IDEA. The map, the heat layer and the replay honour it; the ladder,
   History, Reports and every export never do, because those report the record rather than the
   screen. Off the map a hidden rule is SKIPPED and the next matching rule supplies the look,
   which is what resolveLook's offMap already does.

   This is NOT the chip row. That is a view - session-only, never stored, outside undo - and it
   answers "what am I looking at"; this answers "what is this record". They compose. */
/* ---------- SCHEDULES: what a group expects, and when ---------- */

/* TIME IS COMPUTED HERE, NEVER WALKED. The first version of this stepped one interval at a time
   from the anchor to now, and every fault the review found came from that single decision:
   a migrated "every 1 minute" schedule anchored at 1970 took 74 SECONDS in one call; a six-rhythm
   schedule took 26; the cap trimmed the OLDEST slots so recent misses were unreachable; and each
   slot was derived from the previous one, so a monthly schedule anchored on the 31st lost the
   31st forever the first time it met a short month.
   Every slot is now worked out from the ANCHOR by arithmetic - O(1), and slot i never depends on
   slot i-1, which is what lets the anchor day survive February. */

/* slotAt moved to app/schedule.js */

/* slotsBy moved to app/schedule.js */

/* repeatMs moved to app/schedule.js */

/* slotLimit moved to app/schedule.js */

/* lastActionAt moved to app/schedule.js */

/* scheduleStopped moved to app/schedule.js */

/* nextDue moved to app/schedule.js */

/* missedFor moved to app/schedule.js */

/* handleOccurrence moved to app/schedule.js */

/* cleanOccurrences moved to app/schedule.js */

/* ---------- THE SCHEDULE STRIP ---------- */

/* spanText moved to app/schedule.js */
/* allowanceText moved to app/schedule.js */

/* schedGroups moved to app/schedule.js */

/* slotAnswered moved to app/schedule.js */

/* satisfySchedule moved to app/schedule.js */

/* ignoreMissed moved to app/schedstrip.js */
/* renderSchedBanner moved to app/schedstrip.js */

/* ruleHides moved to app/look.js */

/* hiddenWhy moved to app/look.js */

/* visibleOf moved to app/look.js */

/* bodyHidden moved to app/groupbar.js */
/* groupShown moved to app/groupbar.js */
/* shownGids moved to app/groupbar.js */

/* setDefaultGroup moved to app/groupbar.js */

/* pressGroup moved to app/groupbar.js */

/* showAllGroups moved to app/groupbar.js */
/* showActiveOnly moved to app/groupbar.js */

/* setMembers moved to app/rotation.js */
/* nextInSet moved to app/rotation.js */
/* lastZoomView moved to app/camera.js */
/* isCircuit moved to app/rotation.js */
/* circuitPlacing moved to app/rotation.js */


/* closeCircuit moved to app/rotation.js */

/* startRotationLayout moved to app/rotation.js */
/* stopRotation moved to app/rotation.js */
/* placingActiveGroup moved to app/rotation.js */
/* cancelRotationLayout moved to app/rotation.js */

/* offerCloseCircuit moved to app/rotation.js */

/* offerExtendCircuit moved to app/rotation.js */

/* placeIntoCircuit moved to app/rotation.js */

/* recordCircuitEvent moved to app/rotation.js */

/* advanceSet moved to app/rotation.js */

/* setLoopCount moved to app/rotation.js */
/* setSiteName moved to app/rotation.js */
/* setLastText moved to app/rotation.js */
/* setDueText moved to app/rotation.js */

/* tallyUnit moved to app/events.js */
/* tallyAmountOf moved to app/events.js */
/* tallyEvents moved to app/events.js */

/* localDay moved to app/format.js */
/* sameDay moved to app/events.js */
/* tallyToday moved to app/events.js */
/* groupToday moved to app/events.js */
/* tallyAdd moved to app/events.js */

/* defaultState moved to app/store.js */

/* cleanEvents moved to app/store.js */

/* syncEventGroups moved to app/events.js */

/* reportedAt moved to app/events.js */
/* reportedIso moved to app/events.js */

/* eventIndex moved to app/events.js */
/* eventsOfMarker moved to app/events.js */
/* eventsOfGroup moved to app/events.js */
/* groupEventRoom moved to app/events.js */

/* addEvent moved to app/events.js */

/* A per-entry display override, rebuilt from scratch: only a known mode, and only a face
   value we can vouch for. Never pass a stored/imported object through — its values reach
   style.background and style.fill. */

/* tallyIn moved to app/store.js */
/* sanitizeEntries moved to app/store.js */

/* newRid stood here: a rule-id minter with collision avoidance and no callers, while the live
   minter inside newRule has none. Two answers to "how do you mint a rule id", and the app kept
   the one that cannot see a clash.
   MEASURED BEFORE DELETING RATHER THAN PROMOTING IT: a rid is 'r-' plus seven base-36 characters,
   which is 78 billion values against a cap of MAX_RULES, and cleanRuleList does not re-mint on a
   clash the way cleanGroups does for gids - so promoting collision avoidance here would have
   guarded a door with nothing behind it. It was dead before the migration ladder went; the
   ladder's deletion is not what stranded it. */

/* cleanList stood here: keep only the allowed members, fall back to all of them. It was recorded
   as callerless in C7 and again in the rotation and events headers, and left in place each time.
   It is gone now.

   THE Q7 COMMENT THAT SAT WITH IT IS GONE TOO, AND WAS ALREADY WRONG. It described an app-wide
   colour cycle that refilled to a fixed palette when its list was empty or unreadable. There is
   no such refill and no such app-wide cycle: a cycle is the rule record's own `turn` list
   (lib/record.rule.js:49), a textlist capped at MAX_TURN of 20 whose default is EMPTY, and what
   it holds follows the rule's form - colours under shape, symbols under symbol. Nothing refills
   it. Written down rather than paraphrased, because the first replacement written here named a
   cleanCycle in app/store.js that does not exist. */

/* cleanView moved to app/store.js */

/* applySettings moved to app/store.js */

/* C7: ONE pure, idempotent transform from any older raw store to the current schema.
   Pure so it can be tested; idempotent so running it twice is harmless. It is committed by
   the first ordinary save - there is no special boot write. */
/* THE MIGRATION LADDER STOOD HERE - six hops back to schema 5, and it is gone (Hu: no
   pre-release store needs to survive). What replaces it is a REFUSAL rather than an absence:
   see storeTooOld above. Deleting the hops without one would not have refused an old store,
   it would have let one load and be gutted in silence.

   THREE OF ITS BLOCKS WERE NEVER MIGRATION, and two of them were wrong:
     - a home-group mint, which is an invariant and is already done inside load() below;
     - a marker rehoming that CONTRADICTED load()'s own stated policy nineteen lines later,
       where a marker whose group is gone is kept as a stray rather than repaired into a group
       it never belonged to;
     - a tally harvest that stamped the literal unit 'unit' on every event it made, which is the
       exact defect tallyIn exists to prevent - it made the field truthy and put every reader's
       fallback to the group's own unit out of reach. Deleting it is a fix.

   AND THE LADDER LOST DATA ITSELF. A schema-5 ring written loose migrated to a forever loop;
   the same ring written as a rotation block migrated to a single pass. Two shapes of one store,
   two answers, because a block rebuilt the rotation without cycleModeSet and then deleted the
   original before the hop that read it. */


/* load moved to app/store.js */

/* state moved to app/store.js */

/* overBudget moved to app/store.js */
/* saveBlockedWhy moved to app/store.js */
/* save moved to app/store.js */

/* HISTORY_MAX moved to app/undo.js */
/* UNDO_KEY moved to app/undo.js */
/* histPast moved to app/undo.js */
/* histSuspend moved to app/undo.js */
/* saveCoalesced moved to app/undo.js */

/* storageBudgetBytes moved to app/store.js */
/* STORAGE_KEYS moved to app/store.js */
/* storageUsed moved to app/store.js */

/* persistUndo moved to app/undo.js */
/* loadUndo moved to app/undo.js */

/* snapNow moved to app/undo.js */
/* snapRestore moved to app/undo.js */
/* recordHistory moved to app/undo.js */

/* applyHistory moved to app/undo.js */
/* undo moved to app/undo.js */
/* redo moved to app/undo.js */

/* renderHistoryButtons moved to app/undo.js */

/* mintId moved to app/markers.js */

/* actives moved to app/markers.js */
/* archivedList moved to app/markers.js */
/* byId moved to app/markers.js */
/* isTallyEntry moved to app/markers.js */
/* seriesActives moved to app/markers.js */
/* tallyActives moved to app/markers.js */
/* tallyGids moved to app/markers.js */
/* rungOf moved to app/markers.js */

/* rungMap moved to app/markers.js */

/* clamp moved to app/base.js */
/* round2 moved to app/markers.js */

/* normalize moved to app/markers.js */

/* addEntry moved to app/markers.js */

/* hotId moved to app/markers.js */
/* nudgeHot moved to app/markers.js */

/* moveToRung moved to app/markers.js */

/* archiveEntry moved to app/markers.js */

/* unarchiveEntry moved to app/markers.js */

/* deleteEntryAsking moved to app/markers.js */
/* dropEventsOf moved to app/markers.js */
/* dropEventMarker moved to app/markers.js */
/* markerName moved to app/markers.js */

/* deleteEntry moved to app/markers.js */

/* lockEntry moved to app/markers.js */
/* unlockEntry moved to app/markers.js */

/* knownLabels moved to app/markers.js */

/* setActive moved to app/markers.js */

/* fmtShort moved to app/format.js */
/* fmtDate moved to app/format.js */
/* fmtTime moved to app/format.js */
/* fmtFull moved to app/format.js */
/* toLocalInput moved to app/format.js */
/* fromLocalInput moved to app/format.js */

/* ---------- FEAT-13: age / position rules ---------- */

/* FEAT-13, as specified: the rules are evaluated INDEPENDENTLY. List order never decides
   WHETHER a rule applies to a marker - only which of two rules claiming the SAME effect
   wins, and there the topmost one does. So "older than a week -> a colour" and "older than
   a month -> hidden" both hold at once, whichever order they sit in: a two-month-old
   marker takes the colour AND is hidden. */

/* ---------- THE STYLE SYSTEM: styles, rules, and the floor ----------
   A style is a name, a type and an ordered list of rule ids. A rule says "for THESE markers, look
   like THIS". A group points at a style; a marker points at one or defers to its group. The TOP
   matching rule takes a marker WHOLE - nothing merges, because a merged appearance is one nobody
   can predict by reading the list. */

/* FLOOR_RULE moved to app/look.js */

/* tintIndex moved to app/look.js */
/* groupTint moved to app/look.js */
/* nextCycleStyleId moved to app/look.js */

/* shippedStyles moved to app/look.js */
/* ensureStyles moved to app/look.js */

/* cleanRuleList moved to app/store.js */
/* cleanStyleList moved to app/store.js */

/* reconcileStyleRefs moved to app/store.js */

/* styleById moved to app/look.js */
/* ruleById moved to app/look.js */

/* styleFor moved to app/look.js */
/* rulesOf moved to app/look.js */
/* defaultStyle moved to app/look.js */

/* newRule moved to app/look.js */
/* newStyle moved to app/look.js */


/* matchRule moved to app/look.js */

/* orderingOf moved to app/markers.js */

/* ringPos moved to app/markers.js */

/* numberForIndex moved to app/markers.js */
/* numberFor moved to app/markers.js */

/* HAS THIS COURSE BEEN RUN? A countdown is finished when it holds as many live markers as its
   total. Deleting one does NOT move the total - you place one more to finish it - which is why
   this counts markers against g.start rather than tracking a remaining figure. */
/* lastRecordAt stood here and it was a SECOND ANSWER to reportedAt's question - "the moment
   this marker was last recorded against, or its placement if it has none", which is word for
   word what reportedAt is for. The two did not agree by construction: reportedAt parses each
   date and compares NUMBERS, skipping any it cannot parse; this compared the ISO strings raw and
   would have kept an unparseable one. They agree today only because the declaration will not
   store a date that cannot be parsed - a property of a third piece of code entirely.
   Found while threading the index: leaving it would have left one of the two walks walking. */

/* countdownReuseTarget moved to app/markers.js */

/* reuseCountdownMarker moved to app/markers.js */

/* countdownDone moved to app/markers.js */

/* cycle moved to app/markers.js */

/* slotCache moved to app/markers.js */
/* invalidateSlots moved to app/markers.js */

/* slots moved to app/markers.js */

/* A43: pushForInsert - the Pass F "push rule" - stood here. It was never called by anything, in
   any commit that contained it: an incoming marker would take the next integer in its group and
   shift the markers on one side away. What shipped instead is the pin-clash rule
   (resolvePinClash), which gives up the incoming pin rather than moving anybody. Removed rather
   than left as a second, unreachable answer to the same question. */

/* slotOf moved to app/markers.js */


/* markerPos moved to app/markers.js */
/* groupCountCache moved to app/markers.js */
/* groupCount moved to app/markers.js */
/* numberOf moved to app/markers.js */

/* numberSuppressed moved to app/markers.js */

/* numberAt moved to app/markers.js */

/* annoLines moved to app/look.js */

/* markerTextLines moved to app/look.js */

/* paintRule moved to app/look.js */

/* resolveLook moved to app/look.js */

/* faceFor moved to app/look.js */

/* explainLook moved to app/look.js */

/* size is part of the appearance now, so the rule that won says it - unless this marker was
   given one of its own, which still beats the style. A caller that already holds a resolved
   face passes it in rather than paying for a second identical walk. */
/* sizeBounds stood here. It is now up with SIZE_MIN and SIZE_MAX, above load() - sanitizeEntries
   calls it while the store is being read, and a const bound this far down the file does not exist
   yet at that moment. See the note there. */

/* sizeOf moved to app/look.js */

/* resetMarkerSize moved to app/modal.js */
/* labelOf moved to app/markers.js */

/* previewMarkerEl moved to app/preview.js */

/* previewRow moved to app/preview.js */

/* miniFaceEl moved to app/preview.js */

/* miniMarkerCell moved to app/preview.js */

/* emptyFilter moved to app/filter.js */
/* filter moved to app/filter.js */

/* filterIsOn moved to app/filter.js */

/* filterStateTextPass moved to app/filter.js */
/* filterDateTimePass moved to app/filter.js */
/* matchesFilter moved to app/filter.js */

/* filterChips moved to app/filter.js */
/* dropChip moved to app/filterui.js */
/* renderFilterGroups moved to app/filterui.js */

/* filterChanged moved to app/filterui.js */

/* sortEntries stood here until O1 - dead since History moved onto buildRows in v2.113 (its
   only remaining caller was the gate). The invariant it carried, sort by reportedAt and never
   by the dead marker.at, lives in buildRows' own sort and its gated rows. */

/* cleanSavedViews moved to app/filter.js */
/* applyView2 moved to app/filterui.js */

/* B3: every place a group id is REMEMBERED outside state.groups. Deleting a group used to
   leave its id in the filter and in saved views, which emptied the map, the ladder, History and
   Reports at once - and hid the one control that could have cleared it. Every path that can
   remove a group (delete, restore, merge, undo, load) calls this: they all end in
   groupsChanged, which is D1, and undo calls it directly because a step back can restore
   entries whose group has since gone.

   THE FILTER IS NO LONGER ONE OF THOSE PLACES, and the paragraph above reads as though it is.
   History never grew a group facet and the stored field was shed (app/filter.js:109), so the
   live filter holds no gid - emptyFilter carries q, from, to, timeFrom, timeTo and the two
   include flags, and nothing else. Saved views are cleaned once at load by cleanSavedViews.
   The three fields below are every place today, which is what a reader needs to know before
   deciding this function has a gap in it. */
function reconcileGroupRefs() {
  const live = new Set(state.groups.map(g => g.gid));
  const keep = gid => gid === '__none' || live.has(gid);
  let changed = 0;
  if (typeof replay === 'object' && Array.isArray(replay.gids)) {
    const before = replay.gids.length;
    replay.gids = [...new Set(replay.gids.filter(keep))];
    changed += before - replay.gids.length;
  }
  if (state.settings.activeGid && !live.has(state.settings.activeGid)) { state.settings.activeGid = null; changed++; }
  if (state.settings.activeSetGid && !live.has(state.settings.activeSetGid)) { state.settings.activeSetGid = null; changed++; }
  return changed;
}

/* ---------- ui state ---------- */
let side = 'front';           // spec: default to front
let movingId = null;
let pulseId = null;
let selection = new Set();
let recents = [];             // session-only: last selection sets, newest first
let recentIdx = -1;
/* drawerOpen moved to app/ladder.js - it is the ladder s own state, and setDrawer reads it */
let activeId = null;          // FEAT-22: the marker last touched or changed, this session
/* the one-shot arrival, consumed and cleared by the render that draws it - the same idiom
   pulseId uses three lines above, and for the same reason: a class that survived the render
   would replay the animation on every repaint for as long as the marker stayed active */
let activeLandId = null;

/* $ moved to app/dom.js */
/* setHidden moved to app/dom.js */

/* stage moved to app/camera.js */
/* scene moved to app/camera.js */
/* menu moved to app/menu.js */

/* darkMq moved to app/appearance.js */
/* applyTheme moved to app/appearance.js */
/* darkMq.addEventListener moved to app/appearance.js */

/* sizing moved to app/camera.js */
/* setSizing moved to app/camera.js */
/* $('size-toggle').addEventListener moved to app/camera.js */

/* $('zoom-view').addEventListener moved to app/camera.js */
/* $('zoom-view-reset').addEventListener moved to app/camera.js */
/* $('zoom-view-save').addEventListener moved to app/camera.js */

/* wireSizeHandle moved to app/camera.js */
/* SIZE_ARM_Y moved to app/camera.js */
/* SIZE_ARM_X moved to app/camera.js */

/* sceneUnitsPerPx moved to app/mapdraw.js */

wireSizeHandle('size-h-top', (d, evt) => {
  // dragging UP is taller, which is why the sign is inverted
  const units = (d.y - evt.clientY) * sceneUnitsPerPx();
  state.settings.bodyCm = clamp(Math.round(d.cm + units * (BODY_CM_REF / SIZE_ARM_Y)),
    BODY_CM_MIN, BODY_CM_MAX);
});
wireSizeHandle('size-h-right', (d, evt) => {
  // away from the centre is wider, toward it is narrower
  const units = (evt.clientX - d.x) * sceneUnitsPerPx();
  state.settings.bodyW = clamp(round2(d.w + units / SIZE_ARM_X), BODY_W_MIN, BODY_W_MAX);
});

/* viewOf moved to app/camera.js */

/* clampView moved to app/camera.js */

/* bodyScale moved to app/camera.js */

/* figureFrame moved to app/camera.js */

/* heightText moved to app/camera.js */

/* applyView moved to app/camera.js */

/* zoomAt moved to app/camera.js */

/* renderZoomViews moved to app/camera.js */

/* zoomViewDefault moved to app/camera.js */
/* zoomViewChanged moved to app/camera.js */
/* resetZoomView moved to app/camera.js */

/* resetView moved to app/camera.js */

/* zoomViewById moved to app/camera.js */

/* cameraCentre moved to app/camera.js */

/* applyZoomView moved to app/camera.js */

/* saveZoomView moved to app/camera.js */

/* currentZoomView moved to app/camera.js */

/* fitStage moved to app/camera.js */

/* toStagePoint moved to app/camera.js */

/* toScenePoint moved to app/camera.js */

/* toScene moved to app/camera.js */

/* svgEl moved to app/dom.js */

/* mapEntries moved to app/mapdraw.js */

/* appendMarkerBody moved to app/mapdraw.js */

/* HEAT_MODES moved to app/heat.js */
/* heatMode moved to app/heat.js */

/* heatPopulation moved to app/heat.js */
/* passesHeatFacets moved to app/heat.js */

/* renderHeat moved to app/heat.js */

/* measure moved to app/measure.js */
/* measureDrag moved to app/measure.js */

/* measureCounts moved to app/measure.js */

/* measurePill moved to app/measure.js */

/* renderMeasure moved to app/measure.js */

/* replay moved to app/replay.js */
/* REPLAY_STEP_MS moved to app/replay.js */

/* replayPool moved to app/replay.js */

/* replaySteps moved to app/replay.js */
/* replayFirstIdx moved to app/replay.js */
/* replayLast moved to app/replay.js */
/* replayInterval moved to app/replay.js */

/* renderReplayGroups moved to app/replay.js */
/* replayOpen moved to app/replay.js */
/* replayClose moved to app/replay.js */
/* replayPause moved to app/replay.js */
/* replayGoTo moved to app/replay.js */
/* replayFlash moved to app/replay.js */
/* replayTick moved to app/replay.js */
/* replayPlayPause moved to app/replay.js */
/* renderReplayBar moved to app/replay.js */
/* publishReplayH stood here until Phase 3+4: it measured #replay-bar.offsetHeight after every
   text write and published --replay-h, because the old single-row bar wrapped with its content
   (133px measured growing to 170 mid-replay). The bar is a two-deck grid with a FIXED height
   now - a constant cannot go stale, so there is nothing to measure and nothing to republish.
   The stale paths died with it: markDrawer stomping 56px through a display:none bar, and the
   window resize that never refreshed it. */
/* relayCollapsedDrawer stood here until Phase 3+4: when the run bar appeared or vanished it
   re-seated the collapsed ladder by hand - transition suppressed, repaint, forced layout,
   republish. The ladder's bottom is the lift composition in CSS now, so a bar appearing moves
   it by class flip alone; the snap-not-slide behaviour it protected lives in the stylesheet
   (`transition: transform .22s ease, bottom 0s`). */

/* BUG-28's ladder guard stood here - ladderLpUntil, stamped when the finger lifted, and
   justLadderLp reading it - so the click behind a long press did not also run the row's action.

   IT WAS ALREADY INERT: nothing assigned ladderLpUntil anywhere in the program, so justLadderLp
   could only ever return false. Deleting it changes no behaviour, and the four rows that covered
   it sat in the quarantined suite - a file the gate did not run and, as it turned out, could not:
   it has been thrown away, and the guard's live coverage is in the golden set.

   WHAT IS OPEN, AND IS FOR HU: the group bar still carries this guard and it works there
   (groupLpUntil, stamped at app/groupbar.js:355). The ladder's hold has none. Today the row's
   click calls focusMarker, not the beginPlacing that BUG-28 was written about, so the symptom
   Hu reported - the drawer shutting behind the menu - cannot happen the same way; whether a
   camera move should run behind an open modal is a question about behaviour, and inventing a
   guard to answer it is not a sweep's job. Recorded rather than restored. */
/* groupLpUntil moved to app/groupbar.js */
/* groupLpJust moved to app/groupbar.js */
/* tallyPlacing moved to app/gestures.js */
/* placeTallyHere moved to app/gestures.js */
/* nextDueId and lastUsedId stood here - the followed set's two indicator globals. Retired
   2026-08-26: the rings are derived per circuit inside renderStage, and no checkbox gates them. */
function renderStage() {
  /* ONE INDEX FOR THE WHOLE PAINT, built here and handed to everything below. This is the render
     the ruling was made for: it runs on every pointermove of a marker nudge, and at 200 markers
     with 8000 records and one age rule it walked the record list 800 times a frame - 6.4 million
     comparisons, 63 ms, a 16 fps ceiling on a gesture. Four separate paths asked, each once per
     marker: mapEntries' own resolveLook, hiddenWhy's, the faceFor in the draw loop, and
     markerTextLines' reportedIso. Building this costs 0.3 ms.
     It lives exactly as long as this function does, which is the whole of R2: there is no
     invalidation step to forget, because there is nothing that outlives the paint. */
  const ix = eventIndex();
  /* the intent line describes the STATE, so it repaints with the state. It hung off applyView -
     the camera - which a group change never calls, so switching to a tally group left the line
     still promising "a new marker and event". renderStage is what every state change goes
     through, which is why it belongs here. */
  renderClickIntent();
  renderRefocus();
  /* EVERY RUNNING CIRCUIT WEARS ITS OWN NEXT-SITE RING (Hu, 2026-08-26). This read the ONE
     followed set - state.settings.activeSetGid, armed by a card checkbox nothing reachable
     ticked once circuits were born placing - so the only indicator that pointed where the next
     event goes never drew. Derived per group now, no checkbox anywhere in the path: a running
     circuit always knows its next site, so it always says so.
     THE LAST-USED RING IS OPT-IN: the group's own showLast wins, 'inherit' falls to the
     app-wide circuitShowLast, which ships off - a circuit draws ONE indicator unless asked. */
  const circNext = new Map(), circLast = new Map();
  for (const cg of state.groups) {
    if (!isCircuit(cg) || !cg.rotation || cg.rotation.state !== 'running') continue;
    const nx2 = nextInSet(cg);
    if (nx2) circNext.set(cg.gid, nx2.id);
    const wantLast = cg.showLast === 'on'
      || (cg.showLast !== 'off' && state.settings.circuitShowLast);
    if (wantLast && cg.rotation.lastId) circLast.set(cg.gid, cg.rotation.lastId);
  }
  $('side-label').textContent = side.toUpperCase();
  const layer = $('markers');
  layer.textContent = '';
  const inv = 1 / viewOf(side).s; // FEAT-10: cancel the scene zoom so screen size is constant
  const st = state.settings;

  renderHeat();
  renderMeasure();
  // FEAT-25 / FEAT-30: two separate options, front only
  $('ref-nipples').style.display = (side === 'front' && st.refNipples) ? '' : 'none';
  $('ref-navel').style.display = (side === 'front' && st.refNavel) ? '' : 'none';
  /* BUG-80: this asked showHeight ALONE while setSizing asks (sizing || showHeight), and a
     resize drag calls renderStage on every pointermove - so with the setting off, which is the
     default, the first pixel of the drag took away the number the drag exists to read. One rule,
     both owners. */
  const hl = $('height-label');
  setHidden(hl, !(sizing || st.showHeight));
  if (sizing || st.showHeight) hl.textContent = heightText();
  let rows = mapEntries(ix).filter(r => r.e.side === side);
  /* the cap's disclosure, written on every paint from what mapEntries just measured - a map
     quietly showing 200 of 300 reads as the whole log, and the ladder's "show more" already
     made this promise for lists */
  const capNote = $('map-cap-note');
  if (capNote) {
    capNote.hidden = mapCapDropped === 0;
    capNote.textContent = mapCapDropped === 0 ? ''
      : 'Showing the newest ' + Jab.limits.MAP_SHOWN + ' markers — '
        + mapCapDropped + ' older ' + (mapCapDropped === 1 ? 'one is' : 'are')
        + ' in the ladder and History';
  }
  if (heatMode !== 'none') rows = [];      // IDEA-19: the heat field replaces the markers
  if (replay.on) {
    const rm = rungMap();                        // BUG-18: one pass for the whole replay pool
    rows = replayPool()
      /* by INDEX now, not by a timestamp: a marker is on the map from its first step onward */
      .filter(e => e.side === side &&
        replay.firstIdx.has(e.id) && replay.firstIdx.get(e.id) <= replay.i)
      // I5: an archived marker holds no rung - forcing it to 1 gave it rung 1's colour and
      // the most-recent ring, which is exactly what the archived face exists to avoid
      .map(e => ({ e, rung: rm.get(e.id) || 0 }))
      /* a hide rule hides on the map, and a replay IS the map - drawing a hidden marker here
         while mapEntries drops it made the same rule mean two things on one surface */
      .filter(r => {
        const look = resolveLook(r.e, r.rung, undefined, undefined, ix);
        return look.fade < 100 && visibleOf(r.e, ix, look);
      });
  }
  // oldest first, so rung 1 paints topmost and stays clickable in a stack
  for (const { e, rung } of rows.slice().reverse()) {
    const cx = e.x / 100 * FIG_W;
    const cy = e.y / 100 * FIG_H;
    const f = faceFor(e, rung, undefined, undefined, ix);
    const r = radiusFor(sizeOf(e, f));

    const g = svgEl('g', { class: 'marker', transform: 'translate(' + cx + ',' + cy + ') scale(' + inv + ')' });
    g.dataset.id = e.id;

    /* A CIRCUIT MEMBER WEARS CIRCUIT RINGS AND NOTHING ELSE (Hu): the rung ring answers "which
       is newest" and the active ring answers "which did I touch" - series questions. The one
       question a circuit's marker answers is "am I next". */
    const inCircuit = circNext.has(e.gid) || (groupOf(e) && isCircuit(groupOf(e)));
    if (rung === 1 && !inCircuit) g.appendChild(svgEl('circle', { class: 'ring' + (pulseId === e.id ? ' pop' : ''), cx: 0, cy: 0, r: r + 4.5 }));
    // FEAT-22: a second, distinct highlight for the marker you last touched or changed
    if (e.id === activeId && !inCircuit) {
      g.appendChild(svgEl('circle', {
        class: 'active-ring' + (activeLandId === e.id ? ' landed' : ''),
        cx: 0, cy: 0, r: r + 8
      }));
      /* A11, Hu's ruling: the active marker wears the proximity distance as a ring - it says
         which marker is active AND shows how far a second one has to be, since a tap inside
         it lands on this marker rather than making a new one. One distance, one meaning (B2):
         the same setting that decides the tap target draws this. */
      const px = state.settings.tapSlop;
      if (px) {
        let a2 = 0;
        /* BUG-45, Hu spotted it: this sampled the ROOT svg, whose transform never contains the
           zoom - v.s lives on the inner #scene group - so the drawn ring scaled with zoom while
           markerNear() catches in true screen pixels at every zoom. The LAYER the ring is drawn
           in carries the full chain (fit, zoom, body size), so its CTM is the right divisor. */
        try { const ctm = layer.getScreenCTM(); a2 = ctm ? ctm.a : 0; } catch (err) { a2 = 0; }
        /* r is in figure units inside a group scaled by inv, so this is the radius that comes
           out as `px` SCREEN pixels whatever the zoom. Without layout there is no CTM, so it
           falls back to something sane rather than drawing nothing. */
        const rp = a2 ? px / (a2 * inv) : px * 0.5;
        g.appendChild(svgEl('circle', { class: 'prox-ring', cx: 0, cy: 0, r: round2(r + rp), 'pointer-events': 'none' }));
      }
    }
    // IDEA-20 restated: the next site of THIS marker's own circuit, whichever circuit that is
    if (circNext.get(e.gid) === e.id) g.appendChild(svgEl('circle', { class: 'due-ring', cx: 0, cy: 0, r: r + 11 }));
    // and the last-used site only where a group (or the app-wide setting) asked to see it
    else if (circLast.get(e.gid) === e.id) g.appendChild(svgEl('circle', { class: 'last-ring', cx: 0, cy: 0, r: r + 11 }));

    /* THE FORM DRAWS THE MARKER; THE ANNOTATION DRAWS ITS NUMBER. The old four "modes" said
       both at once - 'number' meant a shape with a digit on it and 'colour' meant the same
       shape without one - which is why the number could never appear on a symbol. A picture
       stands alone; a symbol and a shape both draw a body, and either may carry the number. */
    /* the rule's fade, applied where the marker is drawn. It is a body-map idea only: the
       ladder and History never fade, which is why miniFaceEl asks off-map and never sees one. */
    if (f.fade) {
      const op = Math.max(0, 1 - f.fade / 100);
      g.style.opacity = String(op);
      /* faded ALL the way out: invisible and untappable together, so a tap lands on the body
         behind it as the user plainly intends. A rule that wants a marker gone from the map
         AND out of the way has form 'hidden'; this is the honest end of the fade scale. */
      if (op === 0) g.style.pointerEvents = 'none';
    }
    if (f.form === 'picture') {
      const t = svgEl('text', { class: 'emoji-face', x: 0, y: 0, dy: '0.36em', 'font-size': r * 1.7 });
      t.textContent = f.glyph || '';
      g.appendChild(t);
    } else {
      appendMarkerBody(g, f, r);
      /* the group's own copy: gL is declared further down, and the number drawn ON the face
         has to obey the suppressor too or the setting would only half work */
      const supN = numberSuppressed(e);
      const onFace = f.form === 'symbol' ? f.glyph
                   : (!supN && numberAt(f) === 'on') ? f.num : '';
      if (onFace) {
        const t = svgEl('text', { class: 'glyph', x: 0, y: 0, dy: '0.36em',
                                  'font-size': r * (f.form === 'symbol' ? 1.15 : 1) });
        t.style.fill = f.shape === 'ring' ? f.colour : textOn(f.colour);
        t.textContent = onFace;
        g.appendChild(t);
      }
    }

    // FEAT-11: optional label / date / time beneath the marker
    const txt = markerTextLines(f, e, st, undefined, ix);
    const anno = { above: txt.above };
    const lines = txt.below;
    lines.forEach((text, i) => {
      const t = svgEl('text', { class: 'marker-text', x: 0, y: r + 7 + i * 7, 'font-size': 6 });
      t.textContent = text;
      g.appendChild(t);
    });
    /* above the marker, nearest line first - the slot the date and the number default to */
    anno.above.forEach((text, i) => {
      const t = svgEl('text', { class: 'marker-text', x: 0, y: -(r + 3) - i * 7, 'font-size': 6 });
      t.textContent = text;
      g.appendChild(t);
    });

    g.appendChild(svgEl('circle', { class: 'hit', cx: 0, cy: 0, r: Math.max(r + 4, 9) }));
    layer.appendChild(g);
  }
  pulseId = null;
  activeLandId = null;      // spent by the render that drew it, exactly as the pop above is
}

function flashMarker(id, kind) {
  const host = $('markers');
  /* Hu: "when a new animation start for a find marker the last must end immediately". Clearing
     the class off the TARGET only was not enough - a marker found a moment ago went on pulsing
     out its remaining cycles beside the new one, so two markers claimed to be the answer. Every
     marker is cleared, so exactly one is ever animating. */
  for (const el of host.querySelectorAll('.marker')) el.classList.remove('flash', 'bursting');
  for (const el of host.querySelectorAll('.fire-arrow')) el.remove();
  const g = host.querySelector('.marker[data-id="' + CSS.escape(id) + '"]');
  if (!g) return;
  void g.getBoundingClientRect(); // restart animation

  /* AN EVENT FIRING is an arrow driven into the marker from above, and an arrow is an element - it
     comes from somewhere the marker is not, so no transform on the disc can say it. Drawn here and
     taken away when it finishes, so nothing accumulates on a marker pressed a hundred times. */
  if (kind === 'fire') {
    const arrow = svgEl('path', { class: 'fire-arrow', d: 'M0,-19 L5,-9 L1.6,-9 L1.6,-2 L-1.6,-2 L-1.6,-9 L-5,-9 Z' });
    /* TWO WAYS OUT, and the second is not belt and braces - it is the only one that works in the
       case that matters. Under reduced motion the arrow's animation is `none !important`, so
       animationend can NEVER fire and every arrow ever drawn would stay on the marker forever. A
       backgrounded tab does the same thing for a different reason. The timer is bounded by the
       slowest the registry can make it (1.8s at data-anim="slow") with room to spare. */
    if (arrow.addEventListener) arrow.addEventListener('animationend', () => arrow.remove());
    if (typeof setTimeout === 'function') setTimeout(() => arrow.remove(), 2500);
    g.appendChild(arrow);
    return;
  }
  /* Hu: the find animation IS the create one. A marker being found and a marker arriving are the
     same event to the eye - "here it is" - and the old findpulse said something else entirely. */
  g.classList.add(kind === 'find' || kind === 'create' ? 'bursting' : 'flash');
}

/* peekPastLadder moved to app/ladder.js */

/* ---------- ladder ---------- */
/* ladderRow stood here - the old single-line row, marker and event in one. The tree draws
   group, marker and event rows separately now, so nothing built a row this way any more. */

/* LADDER_DEFAULT moved to app/ladder.js */
/* TIME_SORTS moved to app/ladder.js */
/* nextTimeSort moved to app/ladder.js */
/* ladderRule moved to app/ladder.js */
/* historyRule moved to app/rows.js */
/* ladderLastRule moved to app/ladder.js */
/* ladderOpenRun moved to app/rows.js */

/* ladderRun moved to app/rows.js */

/* eventRuns moved to app/rows.js */

/* ladderRollup moved to app/rows.js */

/* one row per thing to draw. The tree is emitted here rather than in the DOM builder, so the
   sort and the header-on-change rule are testable without a screen. */
/* MERGING means a header stops taking a row OF ITS OWN and appears inline on the rows beneath -
   Hu's "rather than group having its own row, the marker would join that row". It does not make
   the events disappear; that is the date axis's job. So the four axes are independent:
     group  0 its own header row      1 inline on the rows beneath
     marker 0 its own header row      1 inline on the rows beneath
     date   0 every run               1 only the most recent run per marker
     amount 0 every event  1 fifteen-second runs  2 one total
   With group and marker both merged and date open you get exactly the flat view from the
   original spec: every event, one after another, carrying its marker and its group. */
/* mergedTo() stood here. It answered "which row have the headers been merged INTO", a question
   the layout-merge model asked. Collapse is a ROLLUP now and it is hierarchical - the outermost
   collapsed axis decides the row set and the inner ones have nothing left to do - so no row ever
   carries another level's header and there is nothing to merge into. */

/* buildRows moved to app/rows.js */

/* ladderRows moved to app/rows.js */

/* ladderCell moved to app/rows.js */

/* runAmount moved to app/rows.js */
/* _fmtDayF moved to app/format.js */
/* fmtDay moved to app/format.js */
/* fmtClock moved to app/format.js */

/* ladderCells moved to app/ladder.js */

/* ROW_PAGE moved to app/ladder.js */

/* renderRows moved to app/ladder.js */
/* buildLadHead moved to app/ladder.js */


/* renderLadder moved to app/ladder.js */
/* lastFocusedMarker moved to app/ladder.js */
/* focusMarker moved to app/ladder.js */

/* openEventEditor moved to app/ladder.js */

/* renderRefocus moved to app/ladder.js */

/* setLadderRule moved to app/ladder.js */

/* wireHold moved to app/ladder.js */

/* ladderSummaryFor moved to app/ladder.js */


/* panelEl moved to app/ladder.js */
/* collapsedOffset moved to app/ladder.js */

/* publishDrawerPeek stood here until Phase 3: it measured the collapsed panel's on-screen
   strip and published --drawer-peek for main's padding to consume - the canonical JS-measured
   layout input, and the site of the 746px mid-collapse publish (f84b419's story). The strip is
   the declarative constant --handle-h now, nothing consumes a peek, and the invariant "opening
   or closing cannot change how much of the collapsed drawer shows" holds by construction. */

/* paintDrawer moved to app/ladder.js */

/* syncDrawerInert moved to app/ladder.js */

/* markDrawer moved to app/ladder.js */

/* settleDrawerPeek stood here until Phase 3: a transitionend-or-timeout race that existed
   only to time the measurement publishDrawerPeek no longer makes. */

/* setDrawer moved to app/ladder.js */

/* currentDrawerOffset moved to app/ladder.js */

/* renderPin moved to app/ladder.js */

/* pruneSelection moved to app/history.js */

/* historyRow stood here - one hand-built row per MARKER, with a rung badge, a side tag and a date
   read off the marker. History renders through the shared builder now, so this had no caller: the
   row is the same row the ladder draws, and the badge was the Marker column's number printed a
   second time. The side tag went with it; if a row needs to say which side it is on, that is a
   COLUMN both pages can have rather than a thing History alone bolts on.
   ITEM 21, and the reason it is a deletion rather than a change. */

/* setHistoryRule moved to app/history.js */

/* renderHistory moved to app/history.js */

/* updateToolbar moved to app/history.js */

/* snapshotSelection moved to app/history.js */

/* cycleRecent moved to app/history.js */

/* toastTimer moved to app/notify.js */
/* animMs moved to app/notify.js */
/* clearSwipe moved to app/notify.js */
/* wireToastSwipe moved to app/notify.js */

/* toast moved to app/notify.js */
/* toastU moved to app/notify.js */

/* confirmResolve moved to app/notify.js */
/* confirmBox moved to app/notify.js */
/* settleConfirm moved to app/notify.js */

/* menuAnchorX moved to app/menu.js */
/* menuCommit moved to app/menu.js */

/* closeMenu moved to app/menu.js */

/* menuButton moved to app/menu.js */

/* attachOrphans moved to app/menu.js */
/* attachOrphansTo moved to app/menu.js */

/* chooserEl moved to app/menu.js */
/* closeChooser moved to app/menu.js */
/* openChooser moved to app/menu.js */

/* copyEntryInto moved to app/markers.js */

/* crossesType moved to app/markers.js */

/* moveEntryToGroup moved to app/markers.js */

/* openGroupPicker moved to app/menu.js */

/* openMenu moved to app/menu.js */

/* fixedPlacer moved to app/dom.js */

/* groupStatusText moved to app/menu.js */

/* openGroupMenu moved to app/menu.js */

/* placeMenu moved to app/menu.js */

/* INFO moved to app/help.js */

/* infoBtn moved to app/help.js */

/* infoTextOf moved to app/help.js */

/* infoBtnOpen moved to app/help.js */

/* closeInfo moved to app/help.js */

/* openInfo moved to app/help.js */

/* an (i) inside a <label> would otherwise toggle that label moved to app/help.js */

/* infoOpenedByHover moved to app/help.js */
/* lastPointerType moved to app/help.js */
/* if (typeof ev.pointerType === 'string' && ev.pointerType) la moved to app/help.js */
/* if (hit && infoBtnOpen !== hit) { openInfo(hit); infoOpenedB moved to app/help.js */

/* if (ev.key === 'Escape' && infoBtnOpen) moved to app/help.js */

/* attachInfo moved to app/help.js */

/* Object.assign(INFO, { moved to app/help.js */

/* INFO_ANCHORS moved to app/help.js */

/* mountInfoIcons moved to app/help.js */

/* menuEditTime stood here - "Edit time..." on the marker menu, one of five paths that edited a
   MARKER's date. A marker's date is its create stamp now, and nothing edits a create stamp: the
   date that can be corrected belongs to the event, and it is edited from the event's own editor.
   Deleting this is what stops a marker's date drifting away from its records (BUG-104). */

/* menuEditRung moved to app/menu.js */

/* placePopId moved to app/placepop.js */
/* placeQuickPick moved to app/placepop.js */

/* tallyValueId moved to app/placepop.js */
/* showValuePop moved to app/placepop.js */

/* closeTallyValuePop moved to app/placepop.js */
/* openTallyValuePop moved to app/placepop.js */

/* closePlacePop moved to app/placepop.js */

/* renderPlacePop moved to app/placepop.js */

/* positionPlacePop moved to app/placepop.js */

/* repositionPlacePop moved to app/placepop.js */

/* openPlacePop moved to app/placepop.js */

/* numberControl moved to app/dom.js */

/* modalId moved to app/modal.js */
/* modalSizeCtl moved to app/modal.js */


/* syncSizeCtl moved to app/modal.js */

/* renderModalEvents moved to app/modal.js */

/* openQuickWhen moved to app/modal.js */

/* openModal moved to app/modal.js */

/* syncRungField moved to app/modal.js */

/* placeMarkerCard moved to app/modal.js */
/* markerCardOffset moved to app/modal.js */
/* syncMarkerCardStrip moved to app/modal.js */
/* resetMarkerCard moved to app/modal.js */

/* closeModal moved to app/modal.js */

/* commitModal moved to app/modal.js */
/* dismissModal moved to app/modal.js */

/* paintStyleBlock moved to app/modal.js */

/* fillStylePicker moved to app/modal.js */

/* applyModal moved to app/modal.js */

/* addRecordFromModal moved to app/modal.js */

/* saveModal moved to app/modal.js */

/* markerNear moved to app/camera.js */

/* LONG_PRESS_MS moved to app/gestures.js */
/* DRIFT_PX moved to app/gestures.js */
/* press moved to app/gestures.js */
/* pointers moved to app/gestures.js */
/* pinch moved to app/gestures.js */
/* menuDismissId moved to app/gestures.js */

/* endGesture moved to app/gestures.js */

/* stage.addEventListener('pointerdown' moved to app/gestures.js */

/* const rec = pointers.get(evt.pointerId); moved to app/gestures.js */

/* finishPointer moved to app/gestures.js */

/* stage.addEventListener('pointerup' moved to app/gestures.js */

/* clickIntent moved to app/gestures.js */

/* circuitDoneText moved to app/gestures.js */

/* hoverMarkerId moved to app/gestures.js */
/* renderClickIntent moved to app/gestures.js */

/* clickOnMarker moved to app/gestures.js */

/* clickOnSpace moved to app/gestures.js */

/* if (evt.pointerType === 'touch' || press) return; moved to app/gestures.js */
/* stage.addEventListener('pointerleave' moved to app/gestures.js */

/* stage.addEventListener('pointercancel' moved to app/gestures.js */

/* for (const type of ['pointerup', 'pointercancel' moved to app/gestures.js */

/* stage.addEventListener('contextmenu' moved to app/gestures.js */

/* stage.addEventListener('wheel' moved to app/gestures.js */

/* placeMoving moved to app/gestures.js */

/* cancelMove moved to app/gestures.js */

/* $('btn-undo').addEventListener moved to app/undo.js */
/* $('btn-redo').addEventListener moved to app/undo.js */
/* $('hist-undo').addEventListener moved to app/undo.js */
/* $('hist-redo').addEventListener moved to app/undo.js */
document.addEventListener('keydown', evt => {
  const tag = evt.target && evt.target.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' &&
      !views.body.hidden && hotId && !evt.ctrlKey && !evt.metaKey) {
    const step = evt.shiftKey ? 0.2 : 1;
    if (evt.key === 'ArrowLeft') { if (nudgeHot(-step, 0)) { evt.preventDefault(); return; } }
    if (evt.key === 'ArrowRight') { if (nudgeHot(step, 0)) { evt.preventDefault(); return; } }
    if (evt.key === 'ArrowUp') { if (nudgeHot(0, -step)) { evt.preventDefault(); return; } }
    if (evt.key === 'ArrowDown') { if (nudgeHot(0, step)) { evt.preventDefault(); return; } }
  }
  if (!(evt.ctrlKey || evt.metaKey)) return;
  const t = evt.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  const k = evt.key.toLowerCase();
  if (k === 'z' && !evt.shiftKey) { evt.preventDefault(); undo(); }
  else if (k === 'y' || (k === 'z' && evt.shiftKey)) { evt.preventDefault(); redo(); }
});

/* $('zoom-in').addEventListener moved to app/camera.js */
/* $('zoom-out').addEventListener moved to app/camera.js */
/* $('zoom-reset').addEventListener moved to app/camera.js */

/* IDEA-10 "log now, place later" is DROPPED, on Hu's instruction - not parked. addUnplaced and
   its three + Add buttons are gone. The ladder is being rebuilt as group | marker | event, and an
   entry with no marker has no row to sit in; a record with no marker is exactly what the new model
   forbids at creation. */

/* beginPlacing moved to app/gestures.js */

/* ---------- side toggle ---------- */
function setSide(s) {
  side = s;
  $('side-front').classList.toggle('active', s === 'front');
  $('side-back').classList.toggle('active', s === 'back');
  $('side-front').setAttribute('aria-pressed', String(s === 'front'));
  $('side-back').setAttribute('aria-pressed', String(s === 'back'));
  applyView();   // each side remembers its own zoom and pan
  renderStage();
}
$('side-front').addEventListener('click', () => setSide('front'));
$('side-back').addEventListener('click', () => setSide('back'));

/* ---------- tabs ---------- */
const views = { body: $('view-body'), history: $('view-history'), reports: $('view-reports'), settings: $('view-settings') };
function showView(name) {
  if (!views[name].hidden) return;
  const from = Object.keys(views).find(key => !views[key].hidden);
  window.dispatchEvent(new CustomEvent('jabbity:view', { detail: { from, to: name } }));
  if (!views.history.hidden) snapshotSelection(); // leaving history stores the ticked set
  /* BUG-79: a stale query must not outlive the visit that made it. The search deliberately opens
     every sub-page at once, so leaving Settings mid-search and coming back used to re-enter that
     flat state with no page selected. Cleared on the way out, so a return always lands on a page. */
  if (!views.settings.hidden && name !== 'settings' && $('set-search').value) {
    $('set-search').value = '';
    filterSettings();
  }
  closeMenu();
  closePlacePop();
  if (name !== 'body') setDrawer(false);
  for (const k in views) views[k].hidden = k !== name;
  document.body.classList.toggle('on-body', name === 'body');   // it is the one view that fills
  document.querySelectorAll('.tab').forEach(t => {
    const on = t.dataset.view === name;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
    /* THE ROVING TABINDEX. A tablist is ONE stop in the tab order and the arrows move inside it -
       that is what role="tab" promises a screen reader, and four native buttons were four stops
       instead, in front of every page, with the announced arrow keys doing nothing. The opening
       state is declared in index.html beside aria-selected, for the same reason: this function
       returns early when the view asked for is already showing, so it never runs at boot. */
    t.setAttribute('tabindex', on ? '0' : '-1');
  });
  if (name === 'history') renderHistory();
  if (name === 'reports') renderReports();
  /* the styles list is gated on being visible inside renderSettings, so the moment it BECOMES
     visible is the one moment nothing else covers - the same reason the two lines above exist */
  if (name === 'settings') renderStyles();
  // BUG-20: the drawer could not be measured while this view was hidden, so it is repainted
  // here - the first moment its panel has a real height again
  if (name === 'body') { fitStage(); applyView(); renderStage(); setDrawer(drawerOpen); }
  if (typeof flushAutoBackup === 'function') flushAutoBackup(); // FEAT-17: on every view change
}
document.querySelectorAll('.tab').forEach(t =>
  t.addEventListener('click', () => showView(t.dataset.view)));

/* THE OTHER HALF OF THE PROMISE. Left and Right move between the tabs, Home and End go to the
   ends, and it WRAPS - four tabs are quick to cross either way round. The moved-to tab is opened
   and focused together, because a tablist that moved a highlight without the keyboard following
   would leave the two in different places.
   Every other key is left alone, deliberately: Tab still leaves the bar, and a handler that ate
   what it does not claim would break the very thing this exists to fix. */
(function wireTabKeys() {
  const TAB_KEYS = { ArrowLeft: -1, ArrowRight: 1, Home: 'first', End: 'last' };
  const tabs = () => [...document.querySelectorAll('.tab')];
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('keydown', evt => {
    const move = TAB_KEYS[evt.key];
    if (move === undefined) return;
    const list = tabs();
    const here = list.indexOf(t);
    if (here < 0 || !list.length) return;
    const to = move === 'first' ? 0
             : move === 'last' ? list.length - 1
             : (here + move + list.length) % list.length;
    evt.preventDefault();
    showView(list[to].dataset.view);
    list[to].focus();
  }));
})();

/* the FEAT-08 drawer wiring moved to app/ladder.js - it reached seven names in that
   file and none in this one */


/* $('sel-all').addEventListener moved to app/history.js */
/* $('sel-none').addEventListener moved to app/history.js */
/* $('sel-recent').addEventListener moved to app/history.js */

$('bulk-delete').addEventListener('click', async () => {
  const n = selection.size; if (!n) return;
  const ids = [...selection];
  /* ITEM 29. This called deleteEntry directly, walking straight past deleteEntryAsking - the door
     that asks whether to keep the records. Deleting twenty markers destroyed every event on them
     silently, with no prompt and no orphan, while deleting one at a time always asked. Asked ONCE
     for the whole selection rather than once per marker: the question is the same twenty times over
     and answering it twenty times is not consent, it is attrition. */
  const recs = ids.reduce((t, id) => t + eventsOfMarker(id).length, 0);
  if (!await confirmBox('Delete ' + n + (n === 1 ? ' entry' : ' entries') + ' permanently?')) return;
  let keep = false;
  if (recs) {
    const ans = await confirmBox(
      'Between them they hold ' + recs + ' record' + (recs === 1 ? '' : 's') +
      '. Delete those with them, or keep them without a marker?',
      'Delete them', 'Keep them');
    if (!ans) return;                       // cancelled at the second question: nothing happens
    keep = ans === 'extra';
  }
  snapshotSelection();
  for (const id of ids) {
    if (keep) dropEventMarker(id);          // the records survive, pointing at the sentinel
    deleteEntry(id);
  }
  recentIdx = -1;
  save(); renderAll();
  toastU(n + ' deleted' + (recs ? (keep ? ', ' + recs + ' record(s) kept' : ', with their records') : ''));
});
$('bulk-archive').addEventListener('click', () => {
  snapshotSelection();
  let n = 0;
  for (const id of selection) { const e = byId(id); if (e && !e.archived) { archiveEntry(id); n++; } }
  save(); renderAll();
  toastU(n + ' archived');
});
$('bulk-unarchive').addEventListener('click', () => {
  snapshotSelection();
  if (!canRestoreMarkers([...selection].map(byId).filter(e => e && e.archived))) return;
  let n = 0;
  for (const id of [...selection]) { const e = byId(id); if (e && e.archived) { unarchiveEntry(id); n++; } }
  save(); renderAll();
  toastU(n + ' restored');
});

/* renderGroupSelects moved to app/settings.js */

$('bulk-group').addEventListener('change', () => {
  const v = $('bulk-group').value;
  if (!v) return;
  /* A SELECTION MAY HOLD BOTH KINDS, so this one cannot filter its list the way the other doors
     do - it takes the markers that may go and says how many it left, rather than crossing them
     silently or refusing the whole action over one. */
  const dest = v === '__clear' ? homeGroup().gid : v;
  const eligible = [...selection].map(byId).filter(e => e && !crossesType(e, dest));
  if (!checkGroupCapacity(dest, eligible)) { $('bulk-group').value = ''; return; }
  let n = 0, left = 0;
  for (const id of selection) {
    const e = byId(id);
    if (!e) continue;
    if (crossesType(e, dest)) { left++; continue; }
    assignGroup(e, dest);   // J6: never ungrouped
    n++;
  }
  $('bulk-group').value = '';
  save(); renderAll();
  const said = v === '__clear' ? n + ' removed from their group'
    : n + ' put in ' + (groupById(v) ? groupById(v).name : 'the group');
  toastU(said + (left ? ' — ' + left + (left === 1 ? ' was' : ' were')
    + ' left, because a tally and a placement are not the same kind of record' : ''));
});

/* ============ THE REPORTS DATA LAYER (R1) ============
   The replacement page's one truth (docs/reports-plan.md): EVENTS ARE THE FACT TABLE. The old
   layer below aggregated markers, so kept orphan records were counted nowhere (the ladder and
   History both show them) and its time chart moved history between buckets whenever a marker
   gained a record. The old functions survive until their last callers die with the old page and
   its exports; nothing new may call them. Scope is the shared filter only - Hu's A2 ruling:
   group visibility is a body-page control and never reaches Reports or an export. */

/* matchesOrphanEvent moved to app/filter.js */

/* whyIn moved to app/reports.js */

/* exportOpts moved to app/reports.js */

/* reportData moved to app/reports.js */

/* isAmount moved to app/reports.js */
/* amountUnit moved to app/reports.js */

/* reportFacts moved to app/reports.js */

/* reportSeries moved to app/reports.js */

/* reportFortnight moved to app/reports.js */

/* csvText moved to app/reports.js */

/* reportUnit moved to app/reports.js */

/* chartMarkup moved to app/reports.js */

/* unitChartsMarkup moved to app/reports.js */

/* renderReports moved to app/reports.js */

/* csvEscape moved to app/reports.js */

/* downloadText stood here: blob, object URL, a synthetic anchor, revoke. Nothing called it - the
   comment above it described the CSV rows, which left for app/reports.js without it. Every
   download the app performs goes through shareOrDownload, which offers the share sheet first. */

function inlineStageStyles(clone, original) {
  const src = original.querySelectorAll('*');
  const dst = clone.querySelectorAll('*');
  for (let i = 0; i < src.length; i++) {
    const cs = getComputedStyle(src[i]);
    for (const prop of ['fill', 'stroke', 'stroke-width', 'opacity', 'font-family', 'font-weight', 'font-size', 'stroke-dasharray', 'stroke-linejoin', 'text-anchor', 'dominant-baseline', 'letter-spacing']) {
      const v = cs.getPropertyValue(prop);
      if (v && v !== 'none' || prop === 'fill' || prop === 'stroke') dst[i].style.setProperty(prop, v);
    }
  }
}

function stageSvgMarkup(sideName, transparent, only) {
  /* BUG-62 / BUG-60 / A22: an export is a report of the RECORD, not a photograph of the screen.
     This used to clone whatever renderStage last painted, so every session-only view control
     reached the PNG, the printed sheet and the snapshot: a hidden group vanished from the
     figure while the table printed directly beneath it - built from reportPool(), which
     consults the filter and nothing else - still listed those markers. One document, two answers
     to "which markers exist". Heat and replay were worse: they exported an EMPTY figure. And the
     proximity ring's radius is a screen-pixel correction frozen at render time, so it is camera
     state by construction rather than geometry that could be recomputed.
     THE FILTER IS PARKED NOW TOO. It used to stay, "because the sheet already names it" - and
     that is exactly where this fault came back through a different door. The filter's date facet
     is a MARKER test here (mapEntries asks matchesFilter, which asks reportedAt) and a RECORD
     test in the table (O5: markers stand as DIMENSIONS whatever their latest record's date), so
     one sheet drew 2 markers over a table listing 3. A time-of-day window emptied the figure
     while the table stayed full. And the two export selects governed the table alone, so
     "Archived only" drew the active markers above a list of the archived one - every marker on
     the page in exactly one of the two surfaces and none in both.
     So the caller says which markers the report holds, and this draws those. `only` is a Set of
     ids, or null for "whatever the map would show". */
  const cam = {
    side, hidden: bodyHidden, heat: heatMode,
    replaying: replay.on, measuring: measure.mode, active: activeId, filter: filter
  };
  bodyHidden = new Set();
  heatMode = 'none';
  replay.on = false;
  measure.mode = 'off';
  activeId = null;
  /* the report decides which markers exist; this draws the body they sit on. With the filter
     parked, mapEntries offers every marker the map could show and `only` narrows it to the
     report's own set - which is the one list the whole sheet is built from. */
  if (only) filter = emptyFilter();
  /* the map's own cap is parked with the rest of the screen state: an export is a report of the
     RECORD, and a figure that silently dropped the oldest markers would disagree with the table
     printed beneath it - the exact two-answers fault this function exists to end */
  const camCapped = mapDrawUncapped;
  mapDrawUncapped = true;
  if (sideName) side = sideName;
  renderStage();

  const clone = stage.cloneNode(true);
  inlineStageStyles(clone, stage);
  const sc = clone.querySelector('#scene');
  if (sc) sc.setAttribute('transform', ''); // the whole figure, not the zoom
  clone.setAttribute('viewBox', '0 0 ' + FIG_W + ' ' + FIG_H); // and not the widened camera (FEAT-23)
  // I2: each marker counter-scales against the on-screen zoom (FEAT-10). The clone has just
  // had that zoom removed, so the counter-scale has to go with it or the markers shrink.
  const mkClones = clone.querySelectorAll('#markers .marker');
  for (const m of mkClones) {
    if (only && !only.has(m.getAttribute('data-id'))) { m.remove(); continue; }
    const t = m.getAttribute('transform') || '';
    m.setAttribute('transform', t.replace(/\s*scale\([^)]*\)/, ''));
  }
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '400');
  clone.setAttribute('height', '952');
  if (!transparent) {
    const bg = svgEl('rect', { x: 0, y: 0, width: 200, height: 476 });
    bg.style.fill = getComputedStyle(document.body).backgroundColor;
    clone.insertBefore(bg, clone.firstChild);
  }
  const markup = new XMLSerializer().serializeToString(clone);
  bodyHidden = cam.hidden;
  heatMode = cam.heat;
  replay.on = cam.replaying;
  measure.mode = cam.measuring;
  activeId = cam.active;
  side = cam.side;
  filter = cam.filter;           // parked with the rest of the camera, and put back with it
  mapDrawUncapped = camCapped;   // the cap comes back before the repaint below re-applies it
  renderStage();                 // put the screen back exactly as the person left it
  return markup;
}

/* reportFigure moved to app/reports.js */

/* runPngExport moved to app/reports.js */

/* IDEA-49's PRINT BANNER STOOD HERE, WITH NOTHING UNDER IT. It described a dedicated sheet
   being built, printed and torn down, and a print stylesheet forcing ink on white. Neither
   exists: no line in the program calls print, nothing builds a #print-sheet, and the only
   other remains were a display:none rule in styles.css for an element nothing makes. Both
   are gone now, and a row holds the stylesheet to ids something actually makes.

   IT WAS NOT LOST IN THE SPLIT - movecheck from 996088f reports no function LOST but the two
   deleted on purpose, so print had already gone before the restructure began. WHETHER IT
   SHOULD COME BACK IS FOR HU. What exists today is the HTML report, which the browser can
   print; whether that was meant to replace a dedicated print sheet is not something the code
   records either way, so it is written down here rather than guessed at. */
/* reportRows moved to app/reports.js */

/* reportHtml moved to app/reports.js */

/* runReportCsv moved to app/reports.js */

/* runReportHtml moved to app/reports.js */

/* R7 and shareOrDownload moved to app/reports.js - reports is the only caller, three
   times over, and the shell had none */



/* renderFilterUI moved to app/filterui.js */

/* renderViewsRow moved to app/filterui.js */

/* openFilterPanel moved to app/filterui.js */
/* closeFilterPanel moved to app/filterui.js */

/* $('fp-close').addEventListener moved to app/filterui.js */
/* $('fp-from').addEventListener moved to app/filterui.js */
/* $('fp-to').addEventListener moved to app/filterui.js */
/* $('fp-tfrom').addEventListener moved to app/filterui.js */
/* $('fp-tto').addEventListener moved to app/filterui.js */
/* $('fp-active').addEventListener moved to app/filterui.js */
/* $('fp-arch').addEventListener moved to app/filterui.js */
/* clearFilterAll moved to app/filterui.js */
/* $('fp-clear').addEventListener moved to app/filterui.js */
/* $('fp-clear-alt').addEventListener moved to app/filterui.js */
/* document.querySelectorAll('#filter-panel [data-range]') moved to app/filterui.js */

/* $('fp-view-save').addEventListener moved to app/filterui.js */

/* searchDebounce moved to app/filterui.js */
/* wireSearch moved to app/filterui.js */
/* wireSearch('lad-search') moved to app/filterui.js */
/* wireSearch('hist-search') moved to app/filterui.js */

/* $('hist-filter-btn').addEventListener moved to app/filterui.js */
/* $('vt-filter').addEventListener moved to app/filterui.js */
/* $('view-save').addEventListener moved to app/filterui.js */
/* the five-name sort select and its bridge stood here until O1: the shared header drives
   historyRule directly now, and the one thing the old names still do is convert saved views
   (HIST_SORT_KEY, beside cleanSavedViews). */

/* $('vt-heat').addEventListener moved to app/heat.js */
/* $('lad-expand').addEventListener moved to app/ladder.js */
/* $('lad-collapse').addEventListener moved to app/ladder.js */
/* $('lad-last').addEventListener moved to app/ladder.js */

/* $('refocus-marker').addEventListener moved to app/ladder.js */

/* $('vt-measure').addEventListener moved to app/measure.js */
/* $('vt-replay').addEventListener moved to app/replay.js - the last of the seven */
/* $('replay-play').addEventListener moved to app/replay.js */
/* $('replay-close').addEventListener moved to app/replay.js */
/* $('replay-rate').addEventListener moved to app/replay.js */
/* $('replay-groups').addEventListener moved to app/replay.js */
/* $('replay-arch').addEventListener moved to app/replay.js */
/* $('replay-slider').addEventListener moved to app/replay.js */

/* the Reports page wires its own controls, in app/reports.js - they call functions that
   live there, and it loads before this file, which is last on the page. The note here
   said app.js loads first, which was true when reports was cut and stopped being true
   when the split finished. */

/* const fp = $('filter-panel'); moved to app/filterui.js */

/* $('detail-form').addEventListener moved to app/modal.js */
/* $('f-cancel').addEventListener moved to app/modal.js */
/* $('f-duplicate').addEventListener moved to app/modal.js */

/* $('f-delete').addEventListener moved to app/modal.js */
/* $('f-size-own').addEventListener moved to app/modal.js */
/* $('f-archived').addEventListener moved to app/modal.js */
/* $('modal-overlay').addEventListener moved to app/modal.js */

/* $('confirm-yes').addEventListener moved to app/notify.js */
/* $('confirm-extra').addEventListener moved to app/notify.js */
/* $('confirm-no').addEventListener moved to app/notify.js */
/* $('confirm-overlay').addEventListener moved to app/notify.js */

/* $('move-cancel').addEventListener moved to app/gestures.js */
/* const tvp = $('tally-value-pop'); moved to app/gestures.js */
/* if (evt.key !== 'Escape') return; moved to app/gestures.js */

/* THE RULE EDITOR AND ITS LIST ARE GONE with the global rule list they served. Rules are
   records of the style system now - shared, named, listed inside a style and ordered there -
   so the editor, its drag-reorder and Q6's dismiss-DISCARDS ruling all return in Stage 1b,
   built for those. */


/* Only the selected style's extra options are shown. TWO code paths own `hidden` on these
   panels - this one and the settings search - so it lives here and both call it. Hu, 2026-08-09:
   "the whole screen changes, and that choice seems to no longer appear". */
/* applyStyleGate is gone with the panels it gated. Its last surviving line asked whether the
   app-wide marker style was 'number' - a setting the style system deleted - so it was hiding
   the Numbering block on every render and both search paths. There is nothing left to gate:
   what a marker looks like is a style, and numbering is not a look. */

/* ---------- FEAT-14: which faces are in the cycle ---------- */
/* Q7 (2026-08-19): ONE editor for the three sequences - ordered rows, reorder by the arrows
   or by dragging a row, remove at the \u00d7 (never below one), and an add control at the end:
   the colour cycle takes ANY hex from a swatch (the old fixed eight are gone as a limit), the
   symbol and picture cycles offer the shipped faces not yet playing. The order you see is the
   order the map plays. Same immediate-write grammar as the rules list. */

/* openStyleSid moved to app/styles.js */

/* styleSampleRow moved to app/styles.js */

/* deadRules moved to app/styles.js */

/* wearers moved to app/styles.js */
/* wearerText moved to app/styles.js */

/* renderStyles moved to app/styles.js */

/* renderStyleDetail moved to app/styles.js */
/* moveRule moved to app/styles.js */

/* lookText moved to app/styles.js */
/* ordinal moved to app/styles.js */
/* selectorText moved to app/styles.js */

/* SELECTOR_OPTS moved to app/styles.js */
/* FORM_OPTS moved to app/styles.js */
/* CAPTION_OPTS moved to app/styles.js */
/* STAMP_OPTS moved to app/styles.js */
/* NUM_OPTS moved to app/styles.js */

/* fillSel moved to app/styles.js */

/* renderRuleDetail moved to app/styles.js */

/* turnEditor moved to app/styles.js */

/* syncRuleForm moved to app/styles.js */

/* openStyleDetail moved to app/styles.js */
/* closeStyleDetail moved to app/styles.js */
/* openRuleDetail moved to app/styles.js */
/* closeRuleDetail moved to app/styles.js */

/* collectOrphanRules moved to app/styles.js */

/* singleSafe moved to app/styles.js */

/* stylesUsing moved to app/styles.js */

/* deleteStyle moved to app/styles.js */
/* deleteRule moved to app/styles.js */

/* ---------- settings ---------- */

/* renderSettings moved to app/settings.js */

/* document.querySelectorAll('#theme-picker .option-card') moved to app/appearance.js */


/* $('opt-heat-colour').addEventListener moved to app/settings.js */
/* heatStrengthCtl moved to app/settings.js */
/* heatRadiusCtl moved to app/settings.js */

/* slopCtl moved to app/settings.js */

/* IDEA-20/39/31: the groups editor */

/* openGroupGid moved to app/settings.js */

/* groupRow moved to app/settings.js */

/* openGroupDetail moved to app/settings.js */
/* closeGroupDetail moved to app/settings.js */

/* renderGroups moved to app/settings.js */

/* FEAT-26: ONE builder for a group's fields, per Hu - "use the same field components the
   Settings page renders, the two shouldn't be duplicated". The Settings page lays these out
   one card per group; the "+ group" popup shows exactly this card for the group being made. */

/* cardMounts moved to app/groupcard.js */
/* mountGroupCard moved to app/groupcard.js */
/* repaintGroupCards moved to app/groupcard.js */

/* groupCard moved to app/groupcard.js */

/* for (const [id, type] of [['grp-new-series', 'series'] moved to app/groupbar.js */

/* $('grp-back').addEventListener moved to app/settings.js */

/* $('sty-back').addEventListener moved to app/styles.js */
/* $('rl-back').addEventListener moved to app/styles.js */
/* $('sty-new-set').addEventListener moved to app/styles.js */
/* $('sty-new-single').addEventListener moved to app/styles.js */
/* $('sty-name').addEventListener moved to app/styles.js */
/* $('sty-type').addEventListener moved to app/styles.js */
/* $('sty-incycle').addEventListener moved to app/styles.js */
/* $('sty-rule-add').addEventListener moved to app/styles.js */

/* for (const [id, apply] of [ moved to app/styles.js */
/* $('rl-colour').addEventListener moved to app/styles.js */
/* cleanSel moved to app/styles.js */

/* HOLD_MS moved to app/styles.js */
/* wireHoldErase moved to app/styles.js */
/* wireHoldErase($('sty-erase') moved to app/styles.js */
/* wireHoldErase($('rl-erase') moved to app/styles.js */

/* $('reveal-mode').addEventListener moved to app/settings.js */

/* $('f-add-record').addEventListener moved to app/modal.js */
/* $('f-size-mode').addEventListener moved to app/modal.js */
/* $('f-size-reset').addEventListener moved to app/modal.js */
/* $('f-group-page').addEventListener moved to app/modal.js */

/* $('f-style-page').addEventListener moved to app/modal.js */

/* $('set-reset-defaults').addEventListener moved to app/settings.js */
/* $('set-storage-mb').addEventListener moved to app/settings.js */

/* renderQuickTimes moved to app/settings.js */
/* $('qt-add').addEventListener moved to app/settings.js */

/* The app-wide size and markers-shown controls left with the settings behind them: size is a
   field on a RULE now, and markers-shown is a "past the Nth is hidden" rule. FEAT-10's
   carry-every-custom-marker behaviour goes with the slider - a marker's own size is its own. */

/* for (const [id, key] of [['opt-label', 'showLabel'] moved to app/settings.js */

/* backupFilename moved to app/backup.js */

/* backupPayload moved to app/backup.js */

/* exportBackup moved to app/backup.js */

/* importBackup moved to app/backup.js */

/* importPayloadText moved to app/backup.js */

/* eraseAll moved to app/backup.js */

/* AUTO_KEY moved to app/backup.js */
/* AUTO_FILE moved to app/backup.js */
/* fileApiOk moved to app/backup.js */
/* opfsOk moved to app/backup.js */

/* autoHandle moved to app/backup.js */
/* autoHandleName moved to app/backup.js */
/* autoNeedsPermission moved to app/backup.js */
/* autoLastAt moved to app/backup.js */
/* autoTimer moved to app/backup.js */
/* autoWriting moved to app/backup.js */

/* idbTx moved to app/backup.js */
/* idbGet moved to app/backup.js */
/* idbSet moved to app/backup.js */
/* idbDel moved to app/backup.js */

/* handleUsable moved to app/backup.js */

/* AUTO_LIST_KEY moved to app/backup.js */
/* DAILY_KEEP_OPFS moved to app/backup.js */
/* dayStamp moved to app/backup.js */
/* dailyName moved to app/backup.js */

/* opfsWrite moved to app/backup.js */

/* writeSafetyCopy moved to app/backup.js */

/* readSafetyCopy moved to app/backup.js */

/* listSafetyCopies moved to app/backup.js */

/* deleteSafetyCopy moved to app/backup.js */

/* runAutoBackup moved to app/backup.js */

/* scheduleAutoBackup moved to app/backup.js */
/* flushAutoBackup moved to app/backup.js */
/* window.addEventListener('p moved to app/backup.js */
/* document.addEventListener( moved to app/backup.js */

/* renderAuto moved to app/backup.js */

/* $('remind-on').addEventLis moved to app/backup.js */
/* $('remind-days').addEventL moved to app/backup.js */

/* $('auto-on').addEventListe moved to app/backup.js */

/* $('auto-choose').addEventL moved to app/backup.js */

/* $('auto-forget').addEventL moved to app/backup.js */

/* $('auto-restore').addEvent moved to app/backup.js */

/* renderAutoList moved to app/backup.js */

/* await idbGet('autoHandle') moved to app/backup.js */

/* $('btn-export').addEventListener moved to app/backup.js */
/* $('btn-import').addEventListener moved to app/backup.js */
/* $('btn-erase').addEventListener moved to app/backup.js */
/* $('import-file').addEventListener moved to app/backup.js */

/* reminded moved to app/backup.js */
/* maybeRemindBackup moved to app/backup.js */

/* renderStorageHealth moved to app/backup.js */

/* syncSaveBanner moved to app/backup.js */

/* hashPin moved to app/covers.js */
/* hex8 moved to app/covers.js */
/* legacyHash stood here, reconstructing the UNPADDED hash a passcode set before v2.20.0 was
   stored as, so such a passcode still opened the app. SCHEMA reached 11 at v2.153.0, a hundred
   and thirty versions later, and both doors refuse anything but the current schema - so every
   store that could hold an unpadded hash is refused before this could be reached. It unlocked
   nobody. Found by asking what else the ladder's deletion made unreachable. */

/* UNLOCK_WAIT_MS moved to app/covers.js */
/* lockAttempts moved to app/covers.js */
/* appLocked moved to app/covers.js */

/* lockWaitMs moved to app/covers.js */

/* setPasscode moved to app/covers.js */

/* tryUnlock moved to app/covers.js */

/* requestUnlock moved to app/covers.js */

/* COVERABLE moved to app/covers.js */
/* syncCoverInert moved to app/covers.js */

/* showLock moved to app/covers.js */
/* hideLock moved to app/covers.js */
/* renderLockMsg moved to app/covers.js */

/* applyPrivacyCover moved to app/covers.js */

/* ANIMATIONS moved to app/settings.js */
/* animSetting moved to app/appearance.js */
/* applyAnimSpeed moved to app/appearance.js */
/* motionMq moved to app/appearance.js */
/* if (motionMq && motionMq.addEventListener) { moved to app/appearance.js */

/* applyReadingComfort moved to app/appearance.js */
/* $('opt-reading').addEventListener moved to app/settings.js */
/* applyUiScale moved to app/appearance.js */

/* clampPanelMove moved to app/modal.js */

/* uiScaleFactor moved to app/modal.js */
/* applyHandMode moved to app/appearance.js */

/* THE KEYBOARD SYSTEM'S TOMBSTONES stood here - kbdPlace, the crosshair, the cheat sheet, the
   bindings editor, anyOverlayOpen and their listeners, all moved to app/keys.js in the
   restructure and all DELETED with it in 2.189.0. Escape's chain lives in app/gestures.js, the
   drawer handle's Enter/Space in app/ladder.js, Ctrl+Z in app/undo.js - kept, as conventions an
   external keyboard expects rather than an interface of our own. */
/* $('keys-reset').addEventListener moved to app/keys.js */

/* $('lock-go').addEventListe moved to app/covers.js */
/* $('lock-pin').addEventList moved to app/covers.js */
/* $('lock-forgot').addEventL moved to app/covers.js */

/* promptPin moved to app/covers.js */
/* $('pc-set').addEventListen moved to app/covers.js */
/* $('pc-remove').addEventLis moved to app/covers.js */
/* $('pv-screen').addEventLis moved to app/covers.js */

/* document.addEventListener( moved to app/covers.js */
/* window.addEventListener('b moved to app/covers.js */
/* window.addEventListener('f moved to app/covers.js */

/* for (const [id, v] of [['an-system', null] moved to app/appearance.js */
/* for (const [id, v] of [['sc-100', 100] moved to app/appearance.js */
/* for (const [id, v] of [['hm-two', 'two'] moved to app/appearance.js */
document.querySelectorAll('#hand-bar [data-hb]').forEach(b =>
  b.addEventListener('click', () => showView(b.getAttribute('data-hb'))));
$('hb-side').addEventListener('click', () => setSide(side === 'front' ? 'back' : 'front'));
/* $('hb-undo').addEventListener moved to app/undo.js */
/* $('hb-zin') and $('hb-zout') moved to app/camera.js - the camera owns the zoom, and
   its two buttons were the last of its controls still wired from the shell */

/* renderAnimList moved to app/settings.js */

/* WALKTHROUGH moved to app/walkthrough.js */
/* wtSlides moved to app/walkthrough.js */

/* openWalkthrough moved to app/walkthrough.js */
/* closeWalkthrough moved to app/walkthrough.js */
/* renderWalkthrough moved to app/walkthrough.js */
/* $('wt-next').addEventListener moved to app/walkthrough.js */
/* $('wt-back').addEventListener moved to app/walkthrough.js */
/* $('wt-skip').addEventListener moved to app/walkthrough.js */
/* $('wt-basic').addEventListener moved to app/walkthrough.js */
/* $('wt-advanced').addEventListener moved to app/walkthrough.js */

/* SET_CATS moved to app/setnav.js */
/* headingWords moved to app/setnav.js */

/* settingsSections moved to app/setnav.js */
/* setChipEls moved to app/setnav.js */
/* setPages moved to app/setnav.js */

/* buildSettingsPages moved to app/setnav.js */
/* showSetPage moved to app/setnav.js */
/* buildSetNav moved to app/setnav.js */
/* markSetChip moved to app/setnav.js */
/* filterSettings moved to app/setnav.js */
/* $('set-search').addEventListener moved to app/setnav.js */

/* setActiveGroup moved to app/groupbar.js */
/* setActiveSet moved to app/groupbar.js */

/* renderGroupBar moved to app/groupbar.js */

/* renderGroupRow moved to app/groupbar.js */

/* canDeleteGroup moved to app/groupbar.js */

/* deleteGroupCounts moved to app/groupbar.js */

/* deleteGroupNow moved to app/groupbar.js */

/* deleteOrResetGroup moved to app/groupbar.js */

/* comeToBody moved to app/groupbar.js */

/* resetMarkerDefaults moved to app/settings.js */

/* mergeGroupInto moved to app/groupbar.js */
/* changeOrdering moved to app/groupbar.js */

/* offerMergeGroup moved to app/groupbar.js */

/* wireGroupLongPress moved to app/groupbar.js */

/* addGroupFromBar moved to app/groupbar.js */

/* openNewGroup moved to app/groupbar.js */

/* A dead element id used to be able to kill the whole app: a listener bound to something the
   markup no longer had threw during boot, and every line after it - the settings sub-pages,
   the navigation, the header measurement - simply never ran. The page still looked alive,
   which is what made it so hard to see. $ throws with the id in the message now, so the next
   one says what it is instead of "cannot read properties of null". */
/* ---------- render all ---------- */
/* D1: every group mutation ends here. renderAll covers most surfaces, but two are built
   outside it - replay's own picker and the filter panel's copy of the group row - and those
   two are exactly where the stale-repaint bugs lived. One entry point, no exceptions.

   THE SECOND ONE WAS CALLED CHECKBOXES HERE and has not been for some time: renderFilterGroups
   draws renderGroupRow into #fp-groups, the same row of group buttons the bar shows, at a
   relative size (A3) - so you never have to close the filter to change which group you are
   looking at. It carries no filter state of its own, which is why the filter shed its group
   field entirely. */
function groupsChanged() {
  reconcileGroupRefs();          // D2: no id outlives its group, and none repeats
  ensureAnyGroup();              // there is always a group
  ensureStyles();                // and always a style for it to wear
  save();
  renderAll();
  if (replay.on) renderReplayGroups();
  if (!$('filter-panel').hidden) renderFilterGroups();
}

function renderAll() {
  renderGroupBar();
  /* the strip sits above the group row and answers to the same repaint - it is body-page
     furniture, so it goes where the group bar goes */
  renderSchedBanner();
  invalidateSlots();
  renderStage();
  renderLadder();
  if (!views.history.hidden) renderHistory(); else pruneSelection();
  if (!views.reports.hidden) renderReports();
  renderSettings();
  renderHistoryButtons();
  renderFilterUI();
  renderPin();
  if (typeof renderAuto === 'function') renderAuto();
  if (typeof renderAutoList === 'function') renderAutoList();
  if (typeof renderStorageHealth === 'function') renderStorageHealth();
}

/* ---------- boot ---------- */
normalize(); // restore the actives-first invariant if the stored order drifted
loadUndo();  // IDEA-03: the last steps survive a refresh
{
  const dv = state.settings.savedViews.find(v => v.isDefault); // IDEA-26: open with the chosen view
  /* O1 closed a latent fault here: this line set histSort and never mapped it into the rule,
     so a default view's saved sort was silently ignored at start-up */
  if (dv) { filter = Object.assign(emptyFilter(), JSON.parse(JSON.stringify(dv.filter))); Object.assign(historyRule, dv.rule || {}); }
}
ensureAnyGroup();      // there is always a group, so a marker always has one
ensureStyles();        // and one style at least, so every marker resolves to something
/* FEAT-26 / Hu's A1 ruling: the flagged group owns START-UP, and only start-up. From here the
   most recently pressed group takes over and holds it for the rest of the session; the flag
   wins again on the next load. So it belongs HERE, once, and nowhere else - putting it in the
   group-change path would have let it seize the active group every time a group was edited. */
{
  const startup = state.groups.find(g => g.defaultActive);
  if (startup) state.settings.activeGid = startup.gid;
}
applyTheme();
applyAnimSpeed();
applyUiScale();
applyReadingComfort();
applyHandMode();
fitStage();
applyView();
renderAll();
if (trimNotes.length) toast('Some stored data was trimmed on load: ' + trimNotes.join(', '));  // J8
if (storeTooNew) toast('This log was written by a newer version of Jabbity \u2014 nothing has been changed. Update the app to open it.');
/* the way on is a control the app already has - and the first version of this named the WRONG
   one. "Start afresh" is a heading whose button resets the marker defaults and whose own hint
   says "Nothing in the log is touched", so a user whose store had just been refused was being
   sent to a control that could not help them. The one that empties a store is "Erase
   everything", under Your data. A refusal with no way forward is a dead end; one pointing at the
   wrong door is worse, because it looks like help. */
if (storeTooOld) toast('This log was written by an older version of Jabbity \u2014 nothing has been changed. Use \u201cErase everything\u201d, on the Settings page, to start a new one.');
/* Hu, 28: the library returns the association states, and the app is what SAYS them - a critical
   log with the detail, and a message naming what did not resolve rather than a silent repair. It
   reports and repairs nothing: a validator that quietly fixed things would hide the fault that made
   them, which is how a store loses records without anybody noticing. */
(function () {
  let bad = [];
  try { bad = Jab.validate(state, { extraMarkerIds: [NO_MARKER_ID] }); } catch (e) { return; }
  if (!bad.length) return;
  try { console.error('Jabbity: ' + bad.length + ' reference(s) did not resolve', bad); } catch (e) {}
  const first = bad[0];
  toast(bad.length + (bad.length === 1 ? ' record points' : ' records point') + ' at something that is not there \u2014 ' +
    first.kind + ' ' + first.field + ': ' + first.state + '. The console has the full list.');
})();
if (storeUnreadable) toast('Your saved data could not be read \u2014 nothing has been changed or overwritten. The browser console has the detail.');
buildSettingsPages();
buildSetNav();
mountInfoIcons();   // every static (i). MUST be here, at boot - see the harness check that pins it.
/* $('lock-wait').textContent moved to app/covers.js */
document.body.classList.add('on-body');   // body is the boot view; showView returns early for it
showSetPage(state.settings.setPage || SET_CATS[0][1], false);
if (state.settings.lock) showLock(); // IDEA-62: opening the app asks for the code
else if (!state.settings.walkthroughSeen && state.entries.length === 0) openWalkthrough('basic'); // IDEA-60
recordHistory();                       // the opening state is the first undo baseline
/* the ladder decides its own opening state, in app/ladder.js - which loads BEFORE this file,
   so it has already closed itself by the time this line is reached */
/* one card host: the group's own page in Settings. The registry repaints it from state. */
mountGroupCard($('grp-detail-body'), () => openGroupGid);

/* (function wireMarkerCardMove() { moved to app/modal.js */
setTimeout(maybeRemindBackup, 1500);
window.addEventListener('resize', () => {
  fitStage(); // FEAT-23: the camera window follows the element's shape
  setDrawer(drawerOpen); // FEAT-08: the drawer is the ladder at every width now
  repositionPlacePop();  // FEAT-27: it must stay clear of its marker, and on screen
});
observeStage();

/* PWA: only over http(s), and only in the folder edition — the single-file build ships no
   manifest link and no sw.js beside it, so it must never try to register one. */
if (!window.JabbityNative && location.protocol.startsWith('http') &&
    document.querySelector('link[rel="manifest"]') &&
    'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {
    if ($('offline-status')) $('offline-status').textContent = 'Offline setup failed. Reconnect and reload to try again.';
  });
}
