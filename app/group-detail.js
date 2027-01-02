/* Each row addresses a saved marker, event or reminder source. Recurring
   reminders use the same pending instance as Agenda. No future projections
   are stored on the group. */
'use strict';
const groupDetailParts = (() => {
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const button = (cls, text, action) => {
    const el = node('button', cls, text);
    el.type = 'button';
    el.onclick = action;
    return el;
  };

  // Keep notes out of labels, reports and alerts. Save a burst of typing as
  // one edit, flush it on departure and preserve the draft if storage fails.
  const drafts = new WeakMap();
  let pending = null;
  function flushNotes() {
    const saveDraft = pending;
    pending = null;
    saveDraft?.();
  }
  window.addEventListener('jabbity:view', flushNotes);
  window.addEventListener('pagehide', flushNotes);
  window.addEventListener('jabbity:cleared', () => { pending = null; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushNotes(); });

  function notes(g) {
    const section = groupSection('Medication notes');
    const input = node('textarea', 'group-notes');
    input.rows = 3;
    input.setAttribute('aria-label', 'Medication notes');
    input.placeholder = 'Add information about this medication';
    input.autocomplete = 'off';
    input.value = drafts.get(g) ?? g.notes ?? '';
    input.readOnly = storeRefused();
    const status = node('span', 'grp-status', input.readOnly ? 'Read only' : 'Saves automatically');
    status.setAttribute('role', 'status');
    const retry = button('btn small group-notes-retry', 'Retry save', commit);
    const hint = node('div', 'group-notes-status');
    let timer;
    function showStatus(failed) {
      retry.hidden = !failed;
      status.classList.toggle('notes-error', failed);
      status.textContent = failed ? 'Not saved. Keep a copy and check storage.' : 'Saved';
    }
    function commit() {
      clearTimeout(timer);
      if (pending === commit) pending = null;
      if (!drafts.has(g) || groupById(g.gid) !== g || appLocked) return;
      const old = g.notes, changes = state.settings.changesSince;
      const value = drafts.get(g);
      if (value.trim()) g.notes = value;
      else delete g.notes;
      if (old !== g.notes && !save({transactional:true})) {
        if (old === undefined) delete g.notes;
        else g.notes = old;
        state.settings.changesSince = changes;
        showStatus(true);
        toast('Medication notes not saved. Return to the medication to retry.');
        return;
      }
      drafts.delete(g);
      showStatus(false);
    }
    retry.hidden = true;
    if (drafts.has(g)) showStatus(true);
    input.addEventListener('input', () => {
      if (appLocked || groupById(g.gid) !== g || input.readOnly) return;
      drafts.set(g, input.value);
      pending = commit;
      status.textContent = 'Saving…';
      clearTimeout(timer);
      timer = setTimeout(commit, 500);
    });
    input.addEventListener('blur', () => { if (pending === commit) flushNotes(); });
    hint.append(status, retry);
    section.append(input, hint);
    return section;
  }

  const preview = 3, visible = 10;
  const listControls = new WeakMap();
  function makeList(g, key, items, describe) {
    const rowHeight = key==='reminders'?76:56;
    const title = key[0].toUpperCase() + key.slice(1);
    const section = groupSection(title + ' · ' + items.length);
    section.dataset.groupList = key;
    section.classList.add('group-list');
    if (!items.length) {
      section.append(node('span', 'grp-status', 'No ' + key + ' yet'));
      return section;
    }
    let expanded = false;
    const view = node('div', 'group-list-view');
    const list = node('ol', 'group-list-items');
    list.setAttribute('aria-label', title + ' in ' + g.name);
    const position = node('span', 'grp-status group-list-position');
    const toggle = button('group-list-toggle', '', () => setExpanded(!expanded));
    toggle.dataset.f = JSON.stringify([g.gid, key]);
    toggle.hidden = items.length <= preview;
    section.querySelector('h3').append(toggle);
    view.append(list);
    section.append(view, position);
    section.style.setProperty('--row-height', rowHeight + 'px');
    section.style.setProperty('--list-height', (visible * rowHeight) + 'px');

    function item(index) {
      const {id, heading, detail, open} = describe(items[index]);
      const li = node('li', 'group-list-row');
      li.setAttribute('aria-posinset', index + 1);
      li.setAttribute('aria-setsize', items.length);
      const link = button('group-list-link', null, () => {
        if (appLocked || groupById(g.gid) !== g) return;
        open();
      });
      link.dataset.f = JSON.stringify([g.gid, key, id]);
      link.dataset.index = index;
      link.title = heading + ' · ' + detail;
      link.append(node('span', 'group-row-name', heading), node('span', 'group-row-detail', detail));
      li.append(link);
      return li;
    }

    // A group can have 10,000 events. Reuse the rows on screen, retaining a
    // few on either side for tabbing and the full scroll height for dragging.
    let start = 0, end = 0;
    function paint(offset = view.scrollTop) {
      const size = expanded ? items.length : Math.min(items.length, preview);
      const first = Math.max(0, Math.min(size - visible, Math.floor(offset / rowHeight)));
      const lo = size <= 60 ? 0 : Math.max(0, first - visible);
      const hi = size <= 60 ? size : Math.min(size, first + 2 * visible);
      if (position.hidden === false) position.textContent = (first + 1) + '–' + (first + visible) + ' of ' + size;
      if (lo === start && hi === end) return;
      if (lo >= end || hi <= start) {
        list.replaceChildren();
        start = end = lo;
      }
      while (start < lo) { list.firstChild.remove(); start++; }
      while (end > hi) { list.lastChild.remove(); end--; }
      while (start > lo) list.prepend(item(--start));
      while (end < hi) list.append(item(end++));
      list.style.paddingTop = (lo * rowHeight) + 'px';
      list.style.paddingBottom = ((size - hi) * rowHeight) + 'px';
    }
    view.addEventListener('scroll', () => { if (expanded) paint(); }, {passive:true});
    view.addEventListener('keydown', event => {
      const button = event.target.closest('button');
      if (!button || event.altKey || event.ctrlKey || event.metaKey) return;
      const index = Number(button.dataset.index);
      const max = (expanded ? items.length : Math.min(items.length, preview)) - 1;
      const target = {Home:0, End:max, ArrowDown:index + 1, ArrowUp:index - 1}[event.key];
      if (!Number.isInteger(target)) return;
      event.preventDefault();
      const i = Math.max(0, Math.min(max, target));
      if (i < start || i >= end) {
        view.scrollTop = i * rowHeight;
        paint();
      }
      const next = list.children[i - start].firstElementChild;
      next.focus({preventScroll:true});
      next.scrollIntoView({block:'nearest'});
    });
    function setExpanded(on, offset = 0) {
      expanded = on && !toggle.hidden;
      toggle.textContent = expanded ? 'Show 3' : 'Show all';
      toggle.setAttribute('aria-label', expanded ? 'Show first 3 ' + key : 'Show all ' + items.length + ' ' + key);
      toggle.setAttribute('aria-expanded', expanded);
      position.hidden = !expanded || items.length <= visible;
      section.classList.toggle('expanded', expanded);
      paint(offset);
      view.scrollTop = offset;
    }
    setExpanded(false);
    listControls.set(section, {view, setExpanded});
    return section;
  }

  function reminderRows(g, now) {
    const sources = reminderSources([g]);
    const ordered = sources.find(orderedReminder);
    const active = ordered ? activeReminderStep(ordered, now) : null;
    return sources.map(source => {
      const slot = window.agendaSummary(source, now, active);
      const issue = reminderProblems(source);
      const detail = issue || (slot ? reminderRelative(slot.when,now)+' · '+reminderDisplayTime(slot.when,now)
        : source.schedule.pausedAt ? 'Paused' : scheduleStopped(source) ? 'Medication complete'
        : orderedReminder(source) && firstOpenTurn(source) ? 'Waiting for an earlier turn' : 'No upcoming times');
      return {source, slot, detail, time:slot ? Date.parse(slot.when) : Infinity};
    }).sort((a,b) => a.time - b.time);
  }
  function reminders(g, now) {
    const rows = reminderRows(g, now);
    const section = makeList(g, 'reminders', rows, ({source, slot, detail}) => {
      const id = source.rid || 'primary';
      const heading = source.rid ? source.title || (source.eid ? 'Record reminder'
        : source.mid ? markerName(byId(source.mid)) || 'Marker reminder' : 'Extra reminder') : 'Medication schedule';
      return {id, heading, detail, open:() => {
        if (liveReminder(source)?.schedule !== source.schedule) return toast('This reminder changed. Open it again.');
        const key = CSS.escape(JSON.stringify([g.gid, 'reminders', id]));
        rememberGroupControl(g.gid, 'group-list-link[data-f="' + key + '"]');
        if (slot) window.manageAgendaSlot(source, slot);
        else window.openReminders({gid:g.gid, sourceId:id, mode:'schedules', edit:true});
      }};
    });
    const nowMs = Date.parse(now);
    section.dataset.refreshAt = Math.min(nowMs + 60000, rows.find(r => r.time > nowMs)?.time ?? Infinity);
    return section;
  }

  function lists(g, members) {
    const events = eventsOfGroup(g.gid);
    const markers = new Map(members.map(m => [m.id, m]));
    const counts = new Map();
    for (const v of events) counts.set(v.mid, (counts.get(v.mid) || 0) + 1);
    const visit = ref => {
      if (!window.visitReminderSource(ref)) toast('This item is no longer available.');
    };
    const name = m => {
      const label = labelOf(m);
      if (!label) return m.archived ? 'Archived marker' : markerName(m);
      const slot = slotOf(m.id);
      return slot ? '#' + slot.num + ' · ' + label : label;
    };
    const year = new Date().getFullYear();
    members.sort((a,b) => Date.parse(b.created) - Date.parse(a.created));
    events.sort((a,b) => Date.parse(b.at) - Date.parse(a.at));
    return [
      makeList(g, 'markers', members, m => {
        const count = counts.get(m.id) || 0;
        const side = m.x == null ? 'Unplaced' : m.side === 'front' ? 'Front' : 'Back';
        const detail = [m.archived ? 'Archived' : '', side, count + (count === 1 ? ' event' : ' events')].filter(Boolean).join(' · ');
        return {id:m.id, heading:name(m), detail, open:() => visit({gid:g.gid, mid:m.id})};
      }),
      makeList(g, 'events', events, v => {
        const m = markers.get(v.mid);
        const where = v.pendingLocation ? 'Place marker' : m ? name(m)
          : v.deadCopy?.name ? 'Removed · ' + v.deadCopy.name : 'No marker';
        const q = recordedQuantity(v, g);
        const detail = [where, q || g.quantity ? quantityText(q) : '',recordTiming.label(v)].filter(Boolean).join(' · ');
        const date = new Date(v.at);
        const heading = date.getFullYear() === year ? fmtShort(v.at) :
          fmtDay(v.at) + ' ' + date.getFullYear() + ' · ' + fmtClock(v.at);
        return {id:v.eid, heading, detail, open:() => classicLayout?visit({gid:g.gid,eid:v.eid}):RecordSheet.edit(v.eid)};
      }),
      reminders(g, new Date().toISOString())
    ];
  }

  // Preserve independent list positions while editing this same group.
  function capture(host) {
    const positions = {};
    for (const section of host.querySelectorAll('.group-list.expanded')) {
      positions[section.dataset.groupList] = listControls.get(section).view.scrollTop;
    }
    return positions;
  }
  function restore(host, positions) {
    for (const section of host.querySelectorAll('.group-list')) {
      const offset = positions[section.dataset.groupList];
      if (offset != null) listControls.get(section)?.setExpanded(true, offset);
    }
  }

  function refreshReminders(host, g, now) {
    const old = host.querySelector('[data-group-list=reminders]');
    if (!old || !old.getClientRects().length || Date.parse(now) < Number(old.dataset.refreshAt) ||
        old.contains(document.activeElement) || !listControls.has(old)) return;
    const offset = old.classList.contains('expanded') ? listControls.get(old).view.scrollTop : null;
    const next = reminders(g, now);
    old.replaceWith(next);
    if (offset != null) listControls.get(next)?.setExpanded(true, offset);
  }
  return {notes, flushNotes, hasDraft:g => drafts.has(g), lists, capture, restore, refreshReminders};
})();
