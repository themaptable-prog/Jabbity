/* ---------- ONE CARD, ANY NUMBER OF HOSTS ----------
   The group card: what a group shows about itself - its kind, its members, its schedule, its
   style, its rotation - built once and mounted wherever a page needs it, with every live mount
   repainted together so two copies can never disagree.

   IT WAS DEFERRED IN C2 AND THE REASON IS WORTH READING BACK. It reached out to TWENTY-THREE names
   then - groupsChanged, setLoopCount, infoBtn, setDueText, setMembers, allowanceText - and almost
   none of them were group model; they lived in the tally, schedule-strip, rotation and settings
   surfaces, none of which had moved. Pulling it in with the groups model was tried and made things
   WORSE: 23 outward names became 24 while what reached in went from 2 to 69. The note written then
   said it is a composition point, like renderAll, and waits for the surfaces it composes.

   THIRTY-ONE BATCHES LATER, THEY HAVE ALL MOVED. setMembers, setLoopCount, setDueText and the
   rotation controls are in app/rotation.js; allowanceText is in app/schedule.js; previewRow is in
   app/preview.js; infoBtn is in app/help.js; openStyleDetail is in app/styles.js; showSetPage is in
   app/setnav.js. It reaches THREE names in the shell - groupsChanged, renderAll and showView - and
   every one of those is repainting or navigating.

   THAT IS THE WHOLE ARGUMENT FOR THE ORDER THIS RESTRUCTURE TOOK: the card did not become cheap
   because anything about it changed. Nothing about it changed. Twenty of its outward names became
   modules, and a boundary that was impossible in C2 is ordinary now.

   cardMounts IS A MAP OF LIVE HOSTS, and repaintGroupCards walks it - which is what makes "one
   card, any number of hosts" true rather than a hope. The group page and the marker card can both
   be showing the same group, and one edit repaints both. */
'use strict';

/* ---------- STAGE 2 (Q3): ONE card, any number of hosts ----------
   The card builder stays pure; hosts register here with a getter for the gid they show.
   Every repaint rebuilds every host from state - rebuild-from-state is the correctness
   mechanism (placeholders and previews track live values) - and focus survives the rebuild
   by field key, which is what the old wipe-and-rebuild destroyed on every committed change.
   D1 stands: nothing is origin-gated. */
const cardMounts = new Map();

function mountGroupCard(hostEl, gidFn) { if (hostEl) cardMounts.set(hostEl, gidFn); }

function repaintGroupCards() {
  for (const [host, gidFn] of cardMounts) {
    const gid = gidFn();
    const g = gid ? groupById(gid) : null;
    const focused = document.activeElement;
    const fKey = focused && focused.getAttribute ? focused.getAttribute('data-f') : null;
    const selS = fKey && focused.selectionStart !== undefined && focused.selectionStart !== null
      ? focused.selectionStart : null;
    /* the rebuild must not steal the scroll: emptying the host collapses its scroller and the
       browser clamps scrollTop to 0 - a body tap with the sheet open scrolled it to the top */
    const scroller = host.parentElement;
    const keepScroll = scroller && scroller.scrollTop !== undefined ? scroller.scrollTop : null;
    host.textContent = '';
    if (!g) continue;                 // deleted-while-open: the host empties, chrome decides
    const card = groupCard(g);
    let fi = 0;
    const stamp = el => {
      if (!el || !el.children) return;
      for (const c of el.children) {
        if (c && /^(INPUT|SELECT|BUTTON|TEXTAREA)$/.test(c.tagName || '') && c.setAttribute) {
          c.setAttribute('data-f', g.gid + ':' + (fi++));
        }
        stamp(c);
      }
    };
    stamp(card);
    host.appendChild(card);
    if (keepScroll !== null && scroller) scroller.scrollTop = keepScroll;
    if (fKey && host.querySelector) {
      const again = [...host.querySelectorAll('[data-f]')].find(el => el.dataset.f === fKey);
      if (again && again.focus) {
        try { again.focus({ preventScroll: true }); } catch (err) { again.focus(); }
        if (selS !== null && again.setSelectionRange) { try { again.setSelectionRange(selS, selS); } catch (err) {} }
      }
    }
  }
}

function groupScheduleStatus(g, nowIso) {
  if (g.schedule?.pausedAt) return 'Schedule paused';
  if (scheduleStopped(g)) return 'Group complete';
  const due = currentDue(g, nowIso);
  if (due) return 'Due now · ' + fmtShort(due);
  const next = nextDue(g, nowIso);
  return next ? 'Next · ' + fmtShort(next) : 'No upcoming times';
}

// Update time-sensitive text only. Never replace the user's active inputs.
function refreshGroupScheduleStatus() {
  const now = new Date().toISOString();
  for (const [host, gidFn] of cardMounts) {
    const g = groupById(gidFn());
    if (!g?.schedule) continue;
    const status = host.querySelector('.sch-status');
    const ended = host.querySelector('.sch-ended');
    if (status) status.textContent = groupScheduleStatus(g, now);
    if (ended) ended.hidden = !scheduleEnded(g, now);
  }
}

/* A schedule can be attached to an existing log. Changes only affect the
   schedule. The old event log and answered slot identities are never rewritten. */
function drawGroupSchedule(card, g) {
  const sc = g.schedule;
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const button = (name, cls, act) => {
    const el = make('button', 'btn small ' + cls, name);
    el.type = 'button';
    el.addEventListener('click', act);
    return el;
  };
  const field = (text, el) => {
    const wrapper = make('label', 'grp-field');
    wrapper.append(make('span', '', text), el);
    card.appendChild(wrapper);
  };
  const choices = (cls, name, pairs, value) => {
    const select = make('select', cls);
    select.setAttribute('aria-label', name);
    for (const [key, label] of pairs) select.add(new Option(label, key));
    select.value = value;
    return select;
  };
  const number = (cls, name, value, min, max) => {
    const el = make('input', cls);
    el.type = 'number'; el.inputMode = 'numeric';
    el.min = String(min); el.max = String(max); el.step = '1';
    el.value = value == null ? '' : String(value);
    el.required = true;
    el.setAttribute('aria-label', name);
    return el;
  };
  const invalid = msg => { toast(msg); repaintGroupCards(); };
  const commit = async (changes, shift = false) => {
    const next = Jab.clean('schedule', { ...sc, ...changes });
    if (shift && next.anchor === 'grid' && next.endsOn &&
        Date.parse(next.startAt) > Date.parse(next.endsOn)) {
      invalid('The start is after the end. Change the end first.');
      return;
    }
    if (sc) {
      const name = '“' + g.name + '”';
      const endChanged = 'endsOn' in changes || 'endsAfter' in changes;
      let message;
      if ('pausedAt' in changes) {
        message = next.pausedAt
          ? 'Pause the main schedule for ' + name + '? Times during the pause will be skipped. Earlier missed times stay on the list when you resume.'
          : 'Resume the main schedule for ' + name + '? Times during the pause stay skipped. The original end still applies.';
      } else if (shift || endChanged) {
        const preview = { ...g, schedule: next };
        const upcoming = nextDue(preview);
        const earlier = reminderInstances(preview, new Date().toISOString(), 1).due.length;
        message = 'Change the main schedule for ' + name + '? Records keep their original times. '
          + 'Answers, moves and snoozes apply only to matching original times on the new schedule.';
        if (earlier) message += ' Earlier times may appear as due.';
        if (!scheduleStopped(preview)) message += upcoming ? ' The next time is ' + fmtShort(upcoming) + '.' : ' No future times remain.';
      } else if ('allowance' in changes) {
        message = 'Change the grace period for ' + name + ' to ' + next.allowance + '%? This also changes which past times appear as missed.';
      } else {
        message = (next.neverAsk ? 'Hide' : 'Show') + ' missed times for ' + name + ' on the map? The Reminders list and future alerts stay the same.';
      }
      if (!await confirmBox(message, 'Change schedule')) { repaintGroupCards(); return; }
    }
    // A restore, undo or another edit may have replaced this card meanwhile.
    if (groupById(g.gid) !== g || g.schedule !== sc) { repaintGroupCards(); return; }
    if (!commitReminder(g, 'schedule', next, sc ? 'Schedule updated' : 'Main schedule added')) repaintGroupCards();
  };
  const head = make('div', 'grp-row');
  card.append(make('strong', 'sch-label', 'Main schedule'),
    make('span', 'grp-status', 'Logging a record answers the matching main reminder. Extra reminders stay independent until you handle them in Reminders.'), head);
  const links = make('div', 'grp-row');
  links.append(
    button('View reminders', 'sch-device', () => window.openReminders({ gid: g.gid })),
    button('Add extra reminder', 'sch-extra', () => window.newReminder({ gid: g.gid }))
  );
  card.appendChild(links);
  if (!sc) {
    head.appendChild(button('Add schedule', 'sch-add', () => {
      const first = new Date(Math.floor(Date.now() / 60000) * 60000 + 3600000);
      commit({ sid: 'sch-' + mintId(), startAt: first.toISOString(), dayClock: 'local' });
    }));
    return;
  }
  const grid = sc.anchor === 'grid';
  if (grid && state.occurrences.length >= Jab.limits.MAX_OCCURRENCES) {
    card.appendChild(make('div', 'grp-status', 'Automatic schedule history is full. New records will no longer mark reminders complete. Use Reminders to handle them individually.'));
  }
  if (sc.changes?.length >= Jab.limits.MAX_OCCURRENCES) {
    card.appendChild(make('div', 'grp-status', 'This schedule has reached the limit for individual changes.'));
  }
  const status = groupScheduleStatus(g);
  head.append(make('strong', 'sch-status', status), make('span', 'spacer'));
  head.appendChild(button(sc.pausedAt ? 'Resume schedule' : 'Pause schedule', 'sch-pause', () => {
    if (!sc.pausedAt) {
      if (sc.pauses?.length >= Jab.limits.MAX_OCCURRENCES) {
        invalid('This schedule has reached the pause history limit.');
        return;
      }
      commit({ pausedAt: new Date().toISOString() });
      return;
    }
    const to = new Date().toISOString();
    const pauses = (sc.pauses || []).slice();
    if (Date.parse(to) > Date.parse(sc.pausedAt)) {
      pauses.push({ from: sc.pausedAt, to });
    }
    commit({ pausedAt: null, pauses });
  }));
  if (sc.pausedAt) card.appendChild(make('div', 'grp-status',
    'No reminders during a pause. Times in this period will not appear as missed.'));
  const anchor = choices('sch-anchor', 'Counted from', [
    ['grid', 'Fixed start and time'],
    ['rolling', 'Last record']
  ], sc.anchor);
  anchor.addEventListener('change', () => commit({ anchor: anchor.value }, true));
  field('Counted from', anchor);
  const start = make('input', 'sch-start');
  start.type = 'datetime-local';
  start.step = '60';
  start.min = '0100-01-01T00:00';
  start.max = '9999-12-31T23:59';
  start.required = true;
  // Existing anchors can include seconds. Preserve these until the user edits.
  const last = grid ? null : lastActionAt(g);
  start.value = toLocalInput(last || sc.startAt).slice(0, 16);
  start.disabled = !!last;
  start.addEventListener('change', () => {
    const at = fromLocalInput(start.value);
    if (!start.validity.valid || !at || toLocalInput(at).slice(0, 16) !== start.value) {
      invalid('Choose a valid local date and time. Some times are skipped when clocks change.');
      return;
    }
    commit({ startAt: at }, true);
  });
  field(grid ? 'First due date and time' : last ? 'Latest record' : 'Start counting from', start);
  if (!grid) card.appendChild(make('div', 'grp-status',
    'The next time counts from the latest record. Missed times are not queued.'));
  else if (Date.parse(sc.startAt) < Date.now()) card.appendChild(make('div', 'grp-status',
    'A past start includes earlier times. Editing the schedule keeps records at their original times.'));

  const repeats = sc.repeats.length ? sc.repeats : [Jab.clean('repeat', {})];
  repeats.forEach((rep, i) => {
    const row = make('div', 'grp-row');
    const every = number('sch-every', 'Interval ' + (i + 1), rep.every, 1, Jab.limits.REPEAT_MAX);
    const unit = choices('sch-unit', 'Interval unit ' + (i + 1),
      Jab.vocab.UNITS.map(u => [u, rep.every === 1 ? u.slice(0, -1) : u]), rep.unit);
    const update = () => {
      if (!every.validity.valid) { invalid('Enter a whole interval from 1 to ' + every.max + '.'); return; }
      const edited = repeats.slice();
      edited[i] = { every: every.valueAsNumber, unit: unit.value };
      commit({ repeats: edited }, true);
    };
    every.addEventListener('change', update);
    unit.addEventListener('change', update);
    row.append(make('span', 'grp-status', i ? 'Also every' : 'Every'), every, unit);
    card.appendChild(row);
  });
  if (repeats.some(rep => ['days', 'weeks'].includes(rep.unit))) {
    const clock = choices('sch-clock', 'Day calculation', [
      ['local', 'Same local time'],
      ['elapsed', 'Every 24 hours per day']
    ], sc.dayClock || 'elapsed');
    clock.addEventListener('change', () => commit({ dayClock: clock.value }, true));
    field('When clocks change', clock);
  }
  if (grid) {
    const allow = number('sch-allowance', 'Grace period percentage', sc.allowance, 0, 100);
    allow.addEventListener('change', () => {
      if (!allow.validity.valid) { invalid('Enter a percentage from 0 to 100.'); return; }
      commit({ allowance: allow.valueAsNumber });
    });
    field('Grace period (% of interval) · ' + allowanceText(sc) + (repeats.length > 1 ? ' on first interval' : ''), allow);
  }
  const ends = [['never', 'Never'], ['on', 'On a date']];
  if (grid) ends.push(['after', repeats.length > 1 ? 'After a count per interval' : 'After a number of times']);
  const end = choices('sch-ends', 'Ends', ends,
    sc.endsOn ? 'on' : grid && Number.isFinite(sc.endsAfter) ? 'after' : 'never');
  const date = make('input', 'sch-ends-on');
  date.type = 'date'; date.min = '0100-01-01'; date.max = '9999-12-31'; date.required = true;
  date.setAttribute('aria-label', 'Last day, inclusive');
  date.value = sc.endsOn ? localDay(new Date(sc.endsOn)) : '';
  const count = number('sch-ends-after', 'Number of occurrences', sc.endsAfter, 1, Jab.limits.MAX_OCCURRENCES);
  const sync = () => {
    date.hidden = end.value !== 'on';
    count.hidden = end.value !== 'after';
    date.disabled = date.hidden; count.disabled = count.hidden;
  };
  end.addEventListener('change', () => {
    sync();
    if (end.value === 'never') commit({ endsOn: null, endsAfter: null });
    else (end.value === 'on' ? date : count).focus();
  });
  date.addEventListener('change', () => {
    const at = new Date(date.value + 'T23:59:59.999');
    if (!date.validity.valid || isNaN(at) || (grid && at.getTime() < Date.parse(sc.startAt))) {
      invalid('Choose a valid last day on or after the start.');
      return;
    }
    commit({ endsOn: at.toISOString(), endsAfter: null });
  });
  count.addEventListener('change', () => {
    if (!count.validity.valid) { invalid('Choose a count from 1 to ' + count.max + '.'); return; }
    commit({ endsAfter: count.valueAsNumber, endsOn: null });
  });
  sync();
  field('Ends', end);
  const endValues = make('div', 'grp-field');
  endValues.append(date, count);
  card.appendChild(endValues);
  if (grid && sc.endsOn && Number.isFinite(sc.endsAfter)) card.appendChild(make('div', 'grp-status',
    'Also ends after ' + sc.endsAfter + ' occurrences, whichever comes first. Editing the end replaces both limits.'));
  if (sc.endsOn || (grid && Number.isFinite(sc.endsAfter))) {
    const row = make('div', 'grp-row sch-ended');
    row.hidden = !scheduleEnded(g);
    row.append(make('span', 'grp-status', 'This schedule has ended.'),
      button('Extend it', 'sch-extend', () => commit({ endsOn: null, endsAfter: null })),
      button('New group…', 'sch-newgroup', () => openNewGroup(g.type, true)));
    card.appendChild(row);
  }
  if (grid) {
    const hide = statusButton('Hide missed times', sc.neverAsk, { className: 'sch-never-ask' });
    hide.addEventListener('change', () => commit({ neverAsk: hide.checked }));
    card.append(hide, make('span', 'grp-status', 'Only affects the map. The Reminders list and phone alerts continue.'));
  }
  const remove = make('div', 'grp-row');
  remove.appendChild(button('Delete main schedule', 'sch-delete danger', async () => {
    if (await window.deleteReminderSeries(g)) repaintGroupCards();
  }));
  card.appendChild(remove);
}

function groupCard(g) {
  {
    const card = document.createElement('div');
    card.className = 'grp-card';
    /* declared here because both the look row and the numbering row below build fields with it */
    let fld = (text, ctl) => ctl;

    const r1 = document.createElement('div');
    r1.className = 'grp-row';
    const name = document.createElement('input');
    name.type = 'text'; name.value = g.name; name.maxLength = 40;
    name.addEventListener('change', () => {
      if (renameGroup(g, name.value)) { save(); renderAll(); }
      else name.value = g.name;                  // refused or unchanged: the field tells the truth
    });
    const kind = document.createElement('span');
    kind.className = 'grp-kind'; kind.textContent = g.type;
    const members = document.createElement('span');
    members.className = 'grp-status';
    // D5: archived members are not markers you can use - counting them made a four-site
    // rotation read "202 markers"
    const liveN = state.entries.filter(e => e.gid === g.gid && !e.archived).length;
    const archN = state.entries.filter(e => e.gid === g.gid && e.archived).length;
    members.textContent = liveN + ' marker' + (liveN === 1 ? '' : 's') + (archN ? ' (+' + archN + ' archived)' : '');
    const sp = document.createElement('span'); sp.className = 'spacer';
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'btn small danger'; del.textContent = 'Delete';
    del.textContent = g.site ? 'Reset' : 'Delete';
    del.addEventListener('click', () => deleteOrResetGroup(g.gid));
    if (!canDeleteGroup(g.gid)) {
      /* the last group can be neither deleted nor merged away, so it is offered neither -
         this branched on g.site, and with Site gone it always took the other path and drew a
         Merge that opened an empty chooser */
      r1.append(name, kind, members, sp);
    } else {
      /* Q4: first-class, beside Delete, on both hosts */
      const mrg = document.createElement('button');
      mrg.type = 'button'; mrg.className = 'btn small';
      mrg.textContent = 'Merge into\u2026';
      mrg.addEventListener('click', () => offerMergeGroup(g.gid));
      r1.append(name, kind, members, sp, mrg, del);
    }
    card.appendChild(r1);

    // E1/E3: a tally group's own settings, and the only way to put its marker on the body
    if (g.type === 'tally') {
      const tr = document.createElement('div');
      tr.className = 'grp-row';
      const mkNum = (label, val, min, max, on) => {
        const l = document.createElement('label');
        l.className = 'field'; l.style.margin = '0';
        const sp = document.createElement('span'); sp.textContent = label;
        const inp = document.createElement('input');
        inp.type = 'number'; inp.min = String(min); inp.max = String(max); inp.value = String(val);
        inp.className = 'num-box';
        inp.addEventListener('change', () => { on(inp.value); groupsChanged(); });
        l.append(sp, inp);
        return l;
      };
      const mkTxt = (label, val, ph, on) => {
        const l = document.createElement('label');
        l.className = 'field'; l.style.margin = '0';
        const sp = document.createElement('span'); sp.textContent = label;
        const inp = document.createElement('input');
        inp.type = 'text'; inp.value = val; inp.placeholder = ph; inp.maxLength = 20;
        inp.addEventListener('change', () => { on(inp.value); groupsChanged(); });
        l.append(sp, inp);
        return l;
      };
      tr.append(
        infoBtn('grp-tally', 'this amount'),
        mkNum('Each tap counts', g.tally.amount, 1, TALLY_MAX, v => { g.tally.amount = clamp(Math.round(Number(v) || 1), 1, TALLY_MAX); }),
        mkTxt('of', g.tally.unit, 'ml, mg, tablet\u2026', v => { g.tally.unit = (v || 'unit').trim().slice(0, 20) || 'unit'; }),
        mkNum('Taps within (seconds) become one event', g.tally.window, 0, 3600, v => { g.tally.window = clamp(Math.round(Number(v) || 0), 0, 3600); })
      );
      card.appendChild(tr);
      if (state.events.some(event => event.gid === g.gid)) {
        const note = document.createElement('div');
        note.className = 'grp-status';
        note.textContent = 'Changing the unit does not convert amounts already recorded.';
        card.appendChild(note);
      }

      /* HOW LONG THE MARKER SAYS WHAT WAS ADDED (Hu, 2026-08-27): a number and a unit, or
         Always for the lifetime total. Stored in minutes; shown in whatever unit reads best. */
      const rw2 = document.createElement('div');
      rw2.className = 'grp-row';
      const rLab = document.createElement('span');
      rLab.className = 'grp-status';
      rLab.textContent = 'Recently added shows for';
      const rNum = document.createElement('input');
      rNum.type = 'number'; rNum.min = '1'; rNum.max = '999';
      rNum.className = 'num-box tally-recent-n';
      const rUnit = document.createElement('select');
      rUnit.className = 'tally-recent-unit';
      const PER = { minutes: 1, hours: 60, days: 1440, weeks: 10080, months: 43200, years: 525600 };
      for (const [v, t] of [['minutes', 'minutes'], ['hours', 'hours'], ['days', 'days'],
                            ['weeks', 'weeks'], ['months', 'months'], ['years', 'years'],
                            ['always', 'always \u2014 the lifetime total']]) {
        const o = document.createElement('option'); o.value = v; o.textContent = t;
        rUnit.appendChild(o);
      }
      const cur = Number.isFinite(g.tally.recentMin) ? g.tally.recentMin : 15;
      if (cur === 0) { rUnit.value = 'always'; rNum.value = '15'; rNum.hidden = true; }
      else {
        /* the largest unit that divides it cleanly, so 60 reads as 1 hour and 90 as 90 minutes */
        const unit = ['years', 'months', 'weeks', 'days', 'hours', 'minutes']
          .find(u => cur % PER[u] === 0 && cur / PER[u] >= 1) || 'minutes';
        rUnit.value = unit; rNum.value = String(cur / PER[unit]);
      }
      const applyRecent = () => {
        if (rUnit.value === 'always') { g.tally.recentMin = 0; rNum.hidden = true; }
        else {
          rNum.hidden = false;
          const n = Math.max(1, Math.round(Number(rNum.value) || 1));
          g.tally.recentMin = clamp(n * PER[rUnit.value], 1, Jab.limits.TALLY_RECENT_MAX);
        }
        groupsChanged();
      };
      rNum.addEventListener('change', applyRecent);
      rUnit.addEventListener('change', applyRecent);
      rw2.append(rLab, rNum, rUnit);
      card.appendChild(rw2);
      const place = document.createElement('button');
      place.type = 'button'; place.className = 'btn small';
      place.textContent = 'Place a marker for this tally';
      place.addEventListener('click', () => {
        setActiveGroup(g.gid);
        /* the popup sits over the body map at z-index 50, so navigating without shutting it
           left the person tapping a scrim. And beginPlacing resolves its argument as an ENTRY
           id, so passing a gid always bailed before showing the banner. */
        showView('body');
        tallyPlacing = g.gid;
        $('move-banner-text').textContent = 'Tap the spot for ' + g.name;
        $('move-banner').hidden = false;
        toast('Tap the body once to put ' + g.name + ' there');
      });
      card.appendChild(place);
    }

    /* J10: the switch that makes a series group a rotation. Pass D removed the old
       "New rotation set" button without adding this, so nothing in the app could ever
       write g.rotation - rotation was unreachable on any store that had not been migrated
       from an older build, while the hint text still told you to turn it on. */
    if (g.type === 'circuit') {
      /* LAY IT OUT, or clear it. A circuit always has a ring; what changes is whether the ring
         holds anything, so the one control says which of those two things to do. */
      const laid = setMembers(g).length;
      const rw = document.createElement('div');
      rw.className = 'grp-row';
      const say = document.createElement('span');
      say.className = 'grp-status';
      say.textContent = laid ? laid + (laid === 1 ? ' site in the ring' : ' sites in the ring')
                             : 'no sites laid out yet';
      const act = document.createElement('button');
      act.type = 'button'; act.className = 'btn small';
      act.textContent = laid ? 'Clear the ring' : 'Lay out the sites';
      act.addEventListener('click', () => {
        if (laid) stopRotation(g.gid); else startRotationLayout(g.gid);
      });
      rw.append(say, document.createElement('span'), act);
      rw.children[1].className = 'spacer';
      card.appendChild(rw);

      /* HOW LONG THE RING GOES ON FOR - one question, one control. It was a Loop checkbox
         beside a Laps box: two controls for one idea, and the Laps box wrote a field the app
         reads as a count of SITES, so typing 3 into a ring of five made the ring three long.
         NOT LABELLED "counting down": this app already has a countdown TYPE, and two things
         called countdown one page apart is the confusion this change exists to end. */
      const lw = document.createElement('label');
      lw.className = 'grp-field';
      const lLab = document.createElement('span');
      lLab.textContent = 'Loops \u2014 how many times round the ring goes';
      const lSel = document.createElement('select');
      lSel.className = 'cir-loop';
      for (const [v, t] of [['continuous', 'Keep going \u2014 no limit'],
                            ['counting', 'For a set number of loops']]) {
        const o = document.createElement('option'); o.value = v; o.textContent = t;
        lSel.appendChild(o);
      }
      /* a COMPLETE ring shows as counted, because that is what it is: a count that ran out. The
         number beside it is how the user carries on. */
      lSel.value = g.loop === 'continuous' ? 'continuous' : 'counting';
      const lNum = document.createElement('input');
      lNum.className = 'cir-loop-count';
      lNum.type = 'number'; lNum.min = '1'; lNum.max = String(MAX_ORDER);
      lNum.value = Number.isFinite(g.loopCount) ? String(g.loopCount) : '';
      lNum.hidden = lSel.value !== 'counting';
      lSel.addEventListener('change', () => {
        if (lSel.value === 'continuous') setLoopCount(g, null);
        else setLoopCount(g, parseInt(lNum.value, 10) || (g.loopsDone || 0) + 1);
        groupsChanged();
      });
      lNum.addEventListener('change', () => {
        setLoopCount(g, parseInt(lNum.value, 10));
        groupsChanged();
      });
      lw.append(lLab, lSel, lNum);
      card.appendChild(lw);

      /* WHAT ACTUALLY HAPPENED, which is not what was asked for. A user can raise the count at
         any time, so the number asked for cannot answer "how many did I do" - and under "keep
         going" nothing else answers it at all. It has no writer but the ring itself. */
      const doneRow = document.createElement('div');
      doneRow.className = 'grp-status';
      const dn = g.loopsDone || 0;
      doneRow.textContent = dn === 0 ? 'No loops completed yet'
        : dn === 1 ? '1 loop completed' : dn + ' loops completed';
      card.appendChild(doneRow);
    }

    if (g.type === 'countdown') {
      /* THE COURSE TOTAL. Changeable after creation for the same reason ordering is (D-4): it
         renumbers, which is visible and reversible, and it cannot touch a record. */
      const cw = document.createElement('label');
      cw.className = 'grp-field';
      const cl = document.createElement('span');
      cl.textContent = 'Count of ' + (countdownDone(g) ? '\u2014 finished' : 'this course');
      const ci = document.createElement('input');
      ci.type = 'number'; ci.min = '1'; ci.max = String(Jab.limits.COUNTDOWN_MAX);
      ci.value = Number.isFinite(g.start) ? String(g.start) : '';
      ci.addEventListener('change', () => {
        const v = parseInt(ci.value, 10);
        g.start = Number.isFinite(v) && v >= 1 ? Math.min(v, Jab.limits.COUNTDOWN_MAX) : null;
        invalidateSlots();
        groupsChanged();
      });
      cw.append(cl, ci);
      card.appendChild(cw);
    }

    /* a CIRCUIT is numbered by its ring and a TALLY by its amounts, so neither has an ordering
       to offer - a select that changes nothing, behind a confirm promising a renumber that
       could never happen, is the fault this whole arc exists to remove */
    if (g.type !== 'tally' && g.type !== 'circuit') {
      /* ORDERING. Changeable, unlike the type - and the confirm names what will happen,
         because every marker in the group is about to wear a different number. */
      const ow = document.createElement('label');
      ow.className = 'grp-field';
      const ol = document.createElement('span');
      ol.textContent = 'Numbering';
      const os = document.createElement('select');
      os.className = 'grp-ordering';
      for (const [v, t] of [['decreasing', 'Newest first · renumber'],
                            ['increasing', 'Oldest first · keep numbers']]) {
        const o = document.createElement('option');
        o.value = v; o.textContent = t;
        os.appendChild(o);
      }
      os.value = orderingOf(g);
      os.addEventListener('change', () => { changeOrdering(g, os.value, os); });
      ow.append(ol, os);
      card.appendChild(ow);
    }

    /* THE APPEARANCE BLOCK IS GONE FROM HERE. A group's look, its numbering and its colour
       rules were twenty controls on this card, each with its own inherit-or-override grammar.
       They are a STYLE now - one reference, edited in one place - so the card names the style
       and offers a way in, and the twenty controls do not come back. */
    drawGroupSchedule(card, g);

    /* WHAT THIS GROUP TAKES AWAY. Three subtractions, never additions - the wording says so,
       because "never here" and "off" are different claims and only one of them is true. */
    const supRow = document.createElement('div');
    supRow.className = 'grp-row grp-text';
    supRow.setAttribute('role', 'group');
    supRow.setAttribute('aria-label', 'Marker text');
    const supLab = document.createElement('span');
    supLab.className = 'grp-status';
    supLab.textContent = 'Marker text';
    supRow.appendChild(supLab);
    const supKeys = g.type === 'tally'
      /* a tally's count IS its number, and the count is what a tally is for - so there is
         nothing here to take away, and a toggle that cannot act is not offered */
      ? [['caption', 'labels'], ['stamp', 'dates']]
      : [['caption', 'labels'], ['stamp', 'dates'], ['number', 'numbers']];
    for (const [key, word] of supKeys) {
      const cb = statusButton('Hide ' + word, g.suppress?.[key], { className: 'grp-suppress' });
      cb.addEventListener('change', () => {
        g.suppress = Object.assign({}, g.suppress || {}, { [key]: cb.checked });
        Object.assign(g, Jab.clean('group', g));
        groupsChanged();
      });
      supRow.appendChild(cb);
    }
    card.appendChild(supRow);

    /* THE START-UP GROUP. Hu's ruling: it belongs where every other group field's writer
       already lives, which is here. It had exactly one writer in the whole app - a checkbox on
       the body-page sheet - while boot still seizes on the flag, so removing that sheet would
       have left it set forever with no way to change or clear it.
       ONE HOLDER, not a flag each group carries on its own: setDefaultGroup writes every group
       in a single pass, so choosing one necessarily releases the last. */
    const suBox = statusButton('Use this group at startup', g.defaultActive, { className: 'grp-startup' });
    suBox.addEventListener('change', () => {
      setDefaultGroup(suBox.checked ? g.gid : null);
      groupsChanged();
      renderGroupBar();
    });
    card.appendChild(suBox);

    /* WHERE THIS GROUP SITS IN THE CASCADE. Not the chip row above the map - that is the view,
       and it forgets itself when the app closes. This is stored, undone, and exported with the
       record it belongs to. */
    const visRow = document.createElement('label');
    visRow.className = 'grp-field';
    const visLab = document.createElement('span');
    visLab.textContent = 'On the body map';
    const visSel = document.createElement('select');
    visSel.className = 'grp-visible';
    for (const [v, t] of [['auto', 'As each marker says'],
                          ['force', 'Show its markers \u2014 even ones set to hide'],
                          ['hidden', 'Hide its markers \u2014 even ones set to show']]) {
      const o = document.createElement('option');
      o.value = v; o.textContent = t;
      visSel.appendChild(o);
    }
    visSel.value = g.visible || 'auto';
    visSel.addEventListener('change', () => {
      g.visible = Jab.vocab.VIS.includes(visSel.value) ? visSel.value : 'auto';
      groupsChanged();
    });
    visRow.append(visLab, visSel);
    card.appendChild(visRow);

    /* THE GROUP'S ID, where a user can read it. Jab.validate reports a broken reference by
       naming the id it could not resolve, and until now there was nowhere in the app to look
       one up - the report named something the screen never showed. */
    const idRow = document.createElement('div');
    idRow.className = 'grp-row';
    const idTxt = document.createElement('span');
    idTxt.className = 'grp-status';
    idTxt.textContent = 'id — ' + g.gid;
    idRow.append(idTxt);
    card.appendChild(idRow);

    const styleRow = document.createElement('div');
    styleRow.className = 'grp-row';
    const inherited = defaultStyle(g.type);
    const stG = styleById(g.styleId) || inherited;
    /* A GROUP'S STYLE WAS DECIDED ONCE, BY nextCycleStyleId AT CREATION, AND WAS THEN
       UNCHANGEABLE FOR THE LIFE OF THE GROUP. It governs every marker in it, which makes this
       the larger of the two doors styleId was missing.

       ITS FIRST OPTION IS NULL, and null is not the same promise as choosing the default by
       name. defaultStyle() is "the first style flagged inCycle, else the first", so it MOVES:
       null means "whatever the default is, now and later". deleteStyle writes null on every
       wearer, and the first cut of this picker had no empty option and pre-selected the
       default's sid - so a group following the default read as having chosen it, and the first
       touch of the picker shut that door for good. */
    const pick = document.createElement('select');
    pick.className = 'grp-style-pick';
    const dflt = document.createElement('option');
    dflt.value = '';
    dflt.textContent = 'The default \u2014 ' + (inherited ? inherited.name : 'basic marker');
    pick.appendChild(dflt);
    /* FITS NARROWS THE OFFER (Hu, 2026-08-26): a circuit is offered circuit styles and the
       open ones, not a list where half the entries would be silently wrong on it. The style it
       already wears is always listed, fitting or not - a control that hides the current value
       is a control that lies about it. */
    for (const st of state.styles) {
      if (!fitsType(st, g.type) && st.sid !== g.styleId) continue;
      const o = document.createElement('option');
      o.value = st.sid; o.textContent = st.name;
      pick.appendChild(o);
    }
    pick.value = (g.styleId && styleById(g.styleId)) ? g.styleId : '';
    pick.addEventListener('change', () => {
      g.styleId = styleById(pick.value) ? pick.value : null;
      save(); renderAll();
    });
    /* and the way through to what it names - the same button the marker page carries */
    const styleLink = document.createElement('button');
    styleLink.type = 'button';
    styleLink.className = 'btn small grp-style-link';
    styleLink.textContent = 'Its style\u2026';
    styleLink.addEventListener('click', () => {
      const now = styleById(g.styleId) || defaultStyle(g.type);
      if (!now) { toast('This group has no style'); return; }
      openStyleDetail(now.sid);
      showView('settings');
      showSetPage('Styles');
    });
    styleRow.append(pick, styleLink);
    card.appendChild(styleRow);
    card.appendChild(previewRow(g, stG ? 'how this style draws its markers' : 'the default style'));

    /* defaults row (Q1/Q8): three plain per-field values. Set = applies to every marker that
       has not set its own, LIVE - the old live-vs-stamp selects died with the stamp mechanic.
       Blank = follows the app default (label: blank means none). */
    const r3 = document.createElement('div');
    r3.className = 'grp-row';
    /* SIZE AND MARKERS-SHOWN LEFT WITH THE MODEL. Size is a field on a RULE now and the cap
       is a "past the newest N is hidden" rule, so record.group declares neither - the two
       inputs that stood here wrote values Jab.clean dropped on the next load, and their
       placeholders read the app settings that had already been deleted, so both showed the
       literal word "undefined". The label survives: it is text, not appearance. */
    const label = document.createElement('input');
    label.type = 'text'; label.placeholder = 'no label'; label.maxLength = 60;
    label.value = g.label || '';
    label.addEventListener('change', () => { g.label = label.value.trim().slice(0, 60); save(); renderAll(); });
    r3.append(fld('Label on each marker \u2014 blank means none', label));
    const defHead = document.createElement('div');
    defHead.className = 'grp-subhead';
    defHead.append(document.createTextNode('This group’s defaults'), infoBtn('grp-defaults', 'these fields'));
    card.append(defHead, r3);

    if (g.rotation) {
      const r4 = document.createElement('div');
      r4.className = 'grp-row';
      /* THE DUE RULE'S EDITOR STOOD HERE, and it goes with the rule (Hu: "due can go"). It
         asked "when is this owed again" with its own machinery, on the same card as the SCHEDULE
         that answers it properly - and beside a Laps box that answered a third version of it.
         Three controls, two ideas, one of them implemented nowhere. Its interval half is what a
         schedule does; its count half counted USES of the ring rather than times round it,
         which is the confusion the loop model ends. */

      /* the opt-in second ring (Hu, 2026-08-26): the group's own opinion over the app-wide
         setting. Three states because "no opinion" is a real choice a person picks back. */
      const slRow = document.createElement('label');
      slRow.className = 'grp-field';
      const slLab = document.createElement('span');
      slLab.textContent = 'Also mark the last-used site';
      const slSel = document.createElement('select');
      slSel.className = 'cir-showlast';
      for (const [v, t] of [['inherit', 'Follow the app-wide setting'],
                            ['on', 'On for this circuit'], ['off', 'Off for this circuit']]) {
        const o = document.createElement('option'); o.value = v; o.textContent = t;
        slSel.appendChild(o);
      }
      slSel.value = ['inherit', 'on', 'off'].includes(g.showLast) ? g.showLast : 'inherit';
      slSel.addEventListener('change', () => {
        g.showLast = slSel.value;
        Object.assign(g, Jab.clean('group', g));
        groupsChanged();
      });
      slRow.append(slLab, slSel);
      card.appendChild(slRow);

      const use = document.createElement('div');
      use.className = 'grp-row';
      const useCb = statusButton('Follow this rotation', state.settings.activeSetGid === g.gid);
      useCb.addEventListener('change', () => {
        setActiveSet(useCb.checked ? g.gid : null); // one set followed at a time (IDEA-20)
        save(); renderAll();
      });
      use.append(useCb, infoBtn('grp-follow', 'following a rotation'));

      const status = document.createElement('span');
      status.className = 'grp-status';
      status.textContent = setDueText(g);

      const restart = document.createElement('button');
      restart.type = 'button'; restart.className = 'btn small'; restart.textContent = 'Restart run';
      restart.addEventListener('click', () => {
        g.rotation.lastId = null; g.rotation.usedCount = 0; g.rotation.lastUsedAt = null;
        /* the RUN restarts, not the record of it: loopsDone counts what happened and a restart
           does not un-happen it. A counted ring gets its remaining loops back from the count. */
        if (g.loop === 'complete') g.loop = 'counting';
        if (g.loop === 'counting') g.loopLeft = Math.max(1, (g.loopCount || 1) - (g.loopsDone || 0));
        save(); renderAll();
        toast('Run restarted');
      });

      r4.append(use, status, restart);
      card.appendChild(r4);
    }

    if (g.type === 'tally') {
      const r5 = document.createElement('div');
      r5.className = 'grp-status';
      const total = eventsOfGroup(g.gid).length;
      r5.textContent = 'Tap its markers to count \u2014 ' + total + ' recorded in total.';
      card.appendChild(r5);
    }

    return card;
  }
}
