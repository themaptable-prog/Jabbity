/* Project each independent reminder onto the same schedule engine as the map.
   Its schedule is shared with the actual saved row. Never attach a reminder
   to a group by its display name or its position in a list. */
'use strict';
function reminderSources() {
  const groups = [];
  for (const g of state.groups) {
    if (g.schedule) groups.push(g);
    for (const item of g.followUps || []) {
      groups.push({ ...item, gid:g.gid, type:'reminder', name:item.title || g.name });
    }
  }
  return groups;
}

function singleReminder(sc) {
  return sc.anchor==='grid' && sc.endsAfter===1;
}

function liveReminder(source) {
  const g = groupById(source.gid);
  if (!g) return null;
  if (!source.rid) return g.schedule ? g : null;
  return (g.followUps || []).find(item => item.rid === source.rid) || null;
}

// The write and the undo snapshot must succeed together. A failed write
// must leave the visible list and the operating system queue unchanged.
function commitReminder(target, field, value, message) {
  const old = target[field], count = state.settings.changesSince;
  target[field] = value;
  if (!save({transactional:true})) {
    target[field] = old;
    state.settings.changesSince = count;
    toast('Reminder unchanged. Check storage and the reminder limits.');
    return false;
  }
  renderAll();
  toast(message);
  return true;
}

function answerReminder(g, at, kind, to = null) {
  const live = liveReminder(g);
  if (!live || live.schedule !== g.schedule || scheduleStopped(g)) return false;
  const edited = { ...g, schedule:{ ...g.schedule } };
  if (!changeReminderInstance(edited, at, kind, to)) {
    toast('Could not change this time. Review the current schedule.');
    return false;
  }
  return commitReminder(live, 'schedule', edited.schedule, {
    actioned:'Marked done', ignored:'Reminder ignored', deleted:'One reminder deleted',
    moved:'Reminder moved', snoozed:'Reminder snoozed'
  }[kind]);
}

async function deleteReminderSeries(g) {
  const group = groupById(g.gid), original = g.schedule;
  if (!group || !original) return false;
  const name = g.rid ? g.name : group.name;
  const single = singleReminder(original);
  const label = single ? 'reminder' : 'series';
  const effect = single ? 'This removes the reminder and its history.' :
    'This removes all remaining times, snoozes and manual answers in this series.';
  if (!await confirmBox('Delete the '+label+' “'+name+'”? '+effect+' Records and other schedules stay in place.', 'Continue')) return false;
  if (!await confirmBox('Confirm deletion of the '+label+' “'+name+'” in '+group.name+'?', 'Delete '+label)) return false;
  if (liveReminder(g)?.schedule !== original || group !== groupById(g.gid)) {
    toast('The schedule changed. Review it before deleting.');
    return false;
  }
  return g.rid
    ? commitReminder(group, 'followUps', group.followUps.filter(f=>f.rid!==g.rid), single?'Reminder deleted':'Series deleted')
    : commitReminder(group, 'schedule', null, 'Group schedule removed');
}
