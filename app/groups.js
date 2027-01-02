/* ---------- WHAT A GROUP IS ----------
   Which group a marker belongs to, which markers have lost theirs, how a group is made, named,
   renamed and joined. The MODEL, not the page.

   THE BEST RATIO LEFT IN THE FILE: 158 lines reaching OUT to five names and reached in by
   sixty-nine. groupOf and groupById alone are asked by twenty-two functions each.

   THE GROUP CARD DID NOT COME WITH IT, and that was measured rather than assumed. The card host
   is 566 lines reaching out to twenty-three names - groupsChanged, setLoopCount, infoBtn,
   setDueText, setMembers, allowanceText - and almost none of those are in this file. They are in
   the tally, schedule-strip and settings surfaces, which have not moved. Pulling the card in with
   the model was tried and made it WORSE: 23 outward names became 24, while what reached in went
   from 2 to 69. The card is a composition point, like renderAll, and it waits for the surfaces it
   composes.

   THERE IS ALWAYS A GROUP. ensureAnyGroup and homeGroup are why: a marker can never be left
   without one, because an ungrouped marker has no group style, is absent from every group filter,
   is never a tally member, and is only rescued on a restore. */
'use strict';

const groupOf = e => (e && e.gid) ? state.groups.find(g => g.gid === e.gid) || null : null;

/* HAS THIS MARKER LOST ITS GROUP? Either it names one that is gone, or it names none at all.
   It used to be impossible to see one: every load, restore and merge quietly moved it into the
   one undeletable group, so a marker could acquire a home it never had and a group could
   acquire records it never made. */
/* ARCHIVED OR NOT. Excluding archived markers left one with a dangling group invisible to the
   whole feature: it drew in History's Archived section as an ordinary row with an empty group
   cell, no flag and no way out, while homeOrphans counted it as a stray - the two halves
   disagreeing about what a stray is. The ladder shows actives only, so including archived here
   adds nothing there and gives the archived row the same marking and the same two ways out. */
const isStray = e => !!e && e.id !== NO_MARKER_ID && !groupOf(e);

/* strays() stood here and nothing called it. isStray is the live one - app/ladder.js:166
   sorts by it, and History counts strays through homeOrphans. */

const groupById = gid => state.groups.find(g => g.gid === gid) || null;

/* a new group is born wearing a copy of the ONE visible template (Q2) */
function newGroup(type, name, schedule) {
  /* BUG-49: refuse at the cap rather than accept a group the next load will throw away. The
     loader keeps the FIRST 60, so the one silently lost was always the newest - the one just
     made and used all session - and its markers were rehomed into Site. */
  if (state.groups.length >= MAX_GROUPS) {
    toast('That is the most medications you can keep (' + MAX_GROUPS + ')');
    return null;
  }
  /* one name, one group - creation obeys the same case-insensitive rule renaming does.
     UNREACHABLE FROM THE APP TODAY, and deliberately kept. openNewGroup is the only caller and it
     passes no name, so every group the user makes is named by nextGroupName, which walks past a
     taken name by construction. What fires this is a caller that hands a name in - the checks do,
     and the next feature that does will find the rule already here rather than discover its
     absence. Written down because "this looks dead" is how a guard gets deleted and a door gets
     opened. */
  if (name && groupNameTaken(name, null)) {
    toast('There is already a medication called \u201c' + String(name).trim() + '\u201d');
    return null;
  }
  /* the style system: a new group POINTS at a style rather than carrying a copy of one, so
     editing that style later moves every group wearing it. Which style: the next one flagged
     into the cycle that nothing is using yet, else the default. */
  /* THE TYPE IS CHOSEN HERE AND NOWHERE ELSE. It decides what a marker's number means, so
     nothing in the app may write it onto a group that already exists. A circuit is born with
     its ring; a countdown without a course total until one is set. */
  const g = cleanGroups([{ gid: 'g-' + Math.random().toString(36).slice(2, 9), type: type,
                           name: name || nextGroupName(), styleId: nextCycleStyleId(type),
                           rotation: type === 'circuit' ? { order: [] } : null,
                           schedule: schedule || null }])[0];
  state.groups.push(g);
  return g;
}

/* a group says what it IS, in one word, wherever it is named */
function groupKindLabel(g) {
  return (g && g.type && g.type !== 'series') ? ' \u00b7 ' + g.type : '';
}

/* THERE IS ALWAYS AT LEAST ONE GROUP. That was the whole of what the Site flag guaranteed, and
   this says it without a privileged record: no group outranks another, none is undeletable,
   and the only rule left is that the last one cannot go. A store arriving with no groups at
   all - a hand-edited backup, a merge of two empty ones - gets one made rather than a body
   page with nowhere to put a tap. */
function ensureAnyGroup() {
  if (!state.groups.length) {
    const g = cleanGroups([{ gid: 'g-' + Math.random().toString(36).slice(2, 9),
                             name: SITE_NAME, type: 'series' }])[0];
    state.groups.push(g);
  }
  return state.groups[0];
}

/* the group a homeless marker joins: any real one, and the first is as good as another now
   that none of them is special */
const homeGroup = () => ensureAnyGroup();

function nextGroupName() {
  let n = 1;
  while (groupNameTaken('Medication ' + n, null)) n++;   // case-insensitive, like every name check
  return 'Medication ' + n;
}

/* ONE ANSWER TO "IS THIS NAME TAKEN", and every door asks it of the list it is about. Stage 0
   of the groups review settled the rule for groups - one name, one group, case ignored because
   two names differing only in case read as the same record everywhere a name is shown - and
   styles and rules had no such rule at all. MEASURED: two presses of "+ New style" made two
   styles both called "New style", and the rule button did the same.
   The list is passed in rather than reached for, because the merge arm has to ask about the LIVE
   list while it is still growing, and a second copy of this comparison written for that door is
   exactly how two pieces of code come to answer one question differently. */
/* THE NAME AS IT WILL BE STORED, which is the only one worth asking a question about. The
   declaration caps every name at NAME_MAX and every door used to ask BEFORE that cut - so two
   names differing only past the cap both passed the check and both landed identical. Measured on
   groups, which had a check already: forty-five B's, then the same forty-five plus ZZZZZ, and
   two groups whose stored names are the same forty characters. The check answered about a name
   that no longer existed by the time it was written.
   The cap is read from the declaration's own limit rather than written out again here. */
function fitName(raw) {
  return String(raw == null ? '' : raw).trim().slice(0, Jab.limits.NAME_MAX);
}

function nameTakenIn(list, key, name, exceptId) {
  const n = fitName(name).toLowerCase();
  return (list || []).some(x => x && x[key] !== exceptId
    && fitName(x.name).toLowerCase() === n);
}

/* and the way PAST a taken name, for the doors that must not go dead at a collision. A group is
   born from a typed name and says no; a style or a rule is born from a button carrying a canned
   one, so refusing would make the button do nothing. It walks, exactly as nextGroupName does. */
function freeNameIn(list, key, base) {
  const b = fitName(base) || 'untitled';
  if (!nameTakenIn(list, key, b, null)) return b;
  /* THE BASE GIVES WAY TO THE NUMBER, not the other way round. A suffix appended past the cap is
     a suffix the declaration cuts straight off again, which would hand back the very name the
     walk was avoiding and loop for ever. The app makes such a name for itself: switching a style
     to single copies its rule and marks the copy " (every marker)", and on a rule already at the
     cap that mark vanished exactly when it was needed to tell the two apart.
     The bound is provable rather than arbitrary: among N+1 candidates that are all different
     from each other, at most N can be taken. */
  const cap = Jab.limits.NAME_MAX;
  for (let n = 2; n <= (list || []).length + 2; n++) {
    const tail = ' ' + n;
    const want = b.slice(0, Math.max(1, cap - tail.length)) + tail;
    if (!nameTakenIn(list, key, want, null)) return want;
  }
  return b;   // unreachable by the count above; a name is better than nothing if it ever is not
}

function groupNameTaken(name, exceptGid) { return nameTakenIn(state.groups, 'gid', name, exceptGid); }

function styleNameTaken(name, exceptSid) { return nameTakenIn(state.styles, 'sid', name, exceptSid); }

function ruleNameTaken(name, exceptRid) { return nameTakenIn(state.rules, 'rid', name, exceptRid); }

/* THE RENAME DOORS SAY NO, where the creation doors walk past. The difference is who chose the
   name: a rename is what the user typed, so silently making it something else would be the field
   ignoring them. renameGroup has always worked this way and these two now match it - same rule,
   same shape, same refusal out loud. Each returns whether the name actually changed, so the
   caller can put the record's real name back in the box. */
function renameStyle(st, raw) {
  const name = fitName(raw);
  if (!st || !name || name === st.name) return false;
  if (styleNameTaken(name, st.sid)) {
    toast('There is already a style called \u201c' + name + '\u201d');
    return false;
  }
  st.name = name;
  return true;
}

function renameRule(r, raw) {
  const name = fitName(raw);
  if (!r || !name || name === r.name) return false;
  if (ruleNameTaken(name, r.rid)) {
    toast('There is already a rule called \u201c' + name + '\u201d');
    return false;
  }
  r.name = name;
  return true;
}

function renameGroup(g, raw) {
  const name = fitName(raw);
  if (!name || name === g.name) return false;
  if (groupNameTaken(name, g.gid)) {
    toast('There is already a medication called \u201c' + name + '\u201d');
    return false;
  }
  g.name = name;
  return true;
}

/* joining a group stamps its non-live defaults onto fields the marker has not set itself */
/* B4: an id must leave the rotation when its marker does - the list was append-only, so it
   grew forever and then lost its newest members to the cap. */
function dropFromRotations(id) {
  for (const g of state.groups) {
    if (!g.rotation) continue;
    const i = g.rotation.order.indexOf(id);
    if (i >= 0) g.rotation.order.splice(i, 1);
    if (g.rotation.lastId === id) g.rotation.lastId = null;
    if (g.rotation.skipId === id) g.rotation.skipId = null;
  }
}

/* BUG-15: numbering is per group, and a pin travels with its marker - so a pin already taken
   in the group it is joining would give two markers one number, which the reserved-set dedupe
   hides rather than resolves. The arriving marker gives its lock up; the resident keeps it.
   BUG-70/71: this used to live inside assignGroup, which meant the three paths that land a
   marker in a group WITHOUT going through it - deleting a group, homing an orphan, and merging
   a backup - each skipped the rule and could leave two markers wearing one number. It is a
   function now so a fourth path cannot quietly skip it too. */
function resolvePinClash(e, gid) {
  if (!gid || !Number.isFinite(e.pin)) return;
  const clash = state.entries.some(x => x !== e && x.gid === gid && !x.archived && x.pin === e.pin);
  if (clash) e.pin = null;
}

function assignGroup(e, gid) {
  if (e.gid && e.gid !== gid) dropFromRotations(e.id);   // it is leaving its old group
  /* Hu 2026-08-15, reversing v2.85.0: A MARKER CARRIES ITS EVENTS WITH IT. gid was frozen at the
     moment each event happened; it is a maintained copy now, so the ladder's group column can
     never disagree with the marker it sits beside. An ORPHAN keeps its frozen gid, because there
     is no marker left to follow. */
  if (gid && e.gid !== gid) {
    const records = eventsOfMarker(e.id);
    const destination = groupById(gid);
    if (destination && groupById(e.gid)?.followUps?.length) {
      moveLinkedFollowUps(linkedFollowUps(new Set([e.id]), records), destination, e.id);
    }
    for (const v of records) v.gid = gid;
  }
  if (e.gid !== gid) resolvePinClash(e, gid);
  e.gid = gid || null;
  const g = groupOf(e);
  if (!g) return;
  if (!e.archived && g.rotation && !g.rotation.order.includes(e.id)) g.rotation.order.push(e.id);
  invalidateSlots();
  /* Q1 (Stage 1): nothing is stamped at join any more. A group's size and label live-follow -
     sizeOf and labelOf read them at render - so a later group edit reaches every marker that
     has not set its own, which the old stamp-once mechanic could never do. */
}

/* GIVE A STRAY A HOME. assignGroup is the one join door - it carries the marker's records with
   it, drops it from any ring it was in, and settles a number clash - so this is a thin wrapper
   over it rather than a second way of joining a group. */
function attachStray(id, gid) {
  const e = byId(id);
  const g = groupById(gid);
  if (!e || !g || !checkGroupCapacity(gid, [e])) return false;
  assignGroup(e, gid);
  invalidateSlots();
  save(); renderAll();
  toast('Attached to \u201c' + g.name + '\u201d');
  return true;
}

function offerAttachStray(id) {
  const rows = state.groups.map(g => ({ gid: g.gid, label: g.name + groupKindLabel(g) }));
  if (!rows.length) { toast('There is no medication to attach it to'); return; }
  openChooser('Attach this marker to\u2026', rows, gid => attachStray(id, gid));
}
