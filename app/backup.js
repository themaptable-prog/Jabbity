/* On-device daily copies, optional user-selected backup file and portable
   JSON. Every restore is validated before confirmation and committed once. */
'use strict';

/* ---------- FEAT-17: automatic backup ----------
   Two layers, both off unless the user turns them on:
     1. a safety copy the browser keeps for us — a real private file where the browser
        offers one, otherwise a second storage key; available even from a file:// page
     2. a real file the user picks, via the File System Access API — Chrome and Edge only
   Both are feature-detected rather than assumed from the URL: Chrome treats file:// as
   trustworthy, so opening from disk does not by itself rule either of them out.
   A page cannot open Explorer or reveal a file — no browser exposes that — so the nearest
   honest route is the manual download, whose own download shelf offers Show in folder. */
const AUTO_KEY = 'jabbity.autobackup.v1';

const AUTO_FILE = 'jabbity-autobackup.json';

const fileApiOk = typeof window.showSaveFilePicker === 'function';

const opfsOk = !!(navigator.storage && navigator.storage.getDirectory);

let autoHandle = null;      // FileSystemFileHandle the user chose

let autoHandleName = '';

let autoNeedsPermission = false;

let autoLastAt = null;      // memory only — persisting it would make save() re-enter

let autoTimer = null;

let autoWriting = null, autoPending = false, autoPaused = false;
let autoError = '';
let autoListGeneration = 0;

function idbTx(fn) {
  return new Promise((res, rej) => {
    let open;
    try { open = indexedDB.open('jabbity', 1); } catch (err) { rej(err); return; }
    open.onupgradeneeded = () => { if (!open.result.objectStoreNames.contains('kv')) open.result.createObjectStore('kv'); };
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result;
      let req;
      try {
        const tx = db.transaction('kv', 'readwrite');
        req = fn(tx.objectStore('kv'));
        tx.oncomplete = () => { db.close(); res(req ? req.result : undefined); };
        tx.onabort = tx.onerror = () => { db.close(); rej(tx.error); };
      } catch (err) { db.close(); rej(err); }
    };
  });
}

const idbGet = k => idbTx(st => st.get(k));

const idbSet = (k, v) => idbTx(st => st.put(v, k));

const idbDel = k => idbTx(st => st.delete(k));

async function handleUsable(h, mayAsk) {
  if (!h || !h.queryPermission) return !!h;
  const opts = { mode: 'readwrite' };
  if (await h.queryPermission(opts) === 'granted') return true;
  if (!mayAsk) return false;
  return await h.requestPermission(opts) === 'granted';
}

/* IDEA-44: the safety copy is now several dated copies, not one file a mistake overwrites.
   Every write updates "latest" plus today's daily copy; the last 5 dailies are kept where
   the browser gives us a private file area, the last 2 in the storage fallback. */
const AUTO_LIST_KEY = 'jabbity.autolist.v1';

const DAILY_KEEP_OPFS = 5, DAILY_KEEP_LS = 2;

const dayStamp = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

const dailyName = d => 'jabbity-auto-' + dayStamp(d) + '.json';

async function opfsWrite(name, text) {
  const dir = await navigator.storage.getDirectory();
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await finishBackupWrite(w, text);
}

async function finishBackupWrite(stream, text) {
  try {
    await stream.write(text);
    if (!storeCurrent()) throw new Error('Record changed elsewhere');
    await stream.close();
  } catch (err) {
    try { await stream.abort(); } catch (_) {}
    throw err;
  }
}

async function writeSafetyCopy(text) {
  const today = dailyName(new Date());
  if (opfsOk && !overBudget) {
    try {
      await opfsWrite(AUTO_FILE, text);
      await opfsWrite(today, text); // the daily always holds that day's newest state
      // prune dailies beyond the keep-count, oldest first (names sort chronologically)
      const dir = await navigator.storage.getDirectory();
      const dailies = [];
      for await (const name of dir.keys()) {
        if (/^jabbity-auto-\d{4}-\d{2}-\d{2}\.json$/.test(name)) dailies.push(name);
      }
      dailies.sort();
      for (const name of dailies.slice(0, Math.max(0, dailies.length - DAILY_KEEP_OPFS))) {
        try { await dir.removeEntry(name); } catch (err) { /* already gone */ }
      }
      return 'file the browser keeps for this app';
    } catch (err) { /* fall through to the storage copy */ }
  }
  // Keep the daily list and its newest copy consistent on a quota error.
  // Prefer a current backup to an extra old copy. Never displace the record history.
  if (overBudget || !storeCurrent()) return null;
  try {
    const day = dayStamp(new Date());
    const prev = Vault.storage.getItem(AUTO_KEY);
    const previousList = Vault.storage.getItem(AUTO_LIST_KEY);
    let list = JSON.parse(previousList || '[]');
    if (!Array.isArray(list)) return null;
    list = list.filter(c => c && c.day !== day && (c.text || prev))
      .map(c => ({ day: c.day, text: c.text || prev })).slice(1 - DAILY_KEEP_LS);
    list.push({ day });
    const size = storageUsed(AUTO_LIST_KEY) - (prev || '').length * 2 + text.length * 2;
    while (list.length) {
      const json = JSON.stringify(list);
      if (size + json.length * 2 <= storageBudgetBytes()) {
        try {
          Vault.storage.setItem(AUTO_LIST_KEY, json);
          try { Vault.storage.setItem(AUTO_KEY, text); }
          catch (err) {
            if (previousList === null) Vault.storage.removeItem(AUTO_LIST_KEY);
            else Vault.storage.setItem(AUTO_LIST_KEY, previousList);
            throw err;
          }
          return 'local';
        } catch (err) { if (err.name !== 'QuotaExceededError') throw err; }
      }
      list.shift();
    }
  } catch (err) { /* The existing log is unaffected. */ }
  return null;
}

const dailyPattern = /^jabbity-auto-\d{4}-\d{2}-\d{2}\.json$/;

async function readSafetyCopy(id) {
  if (Vault.db) return false;
  if (!id) {
    const latest = (await listSafetyCopies())[0];
    return latest ? readSafetyCopy(latest.id) : null;
  }
  try {
    if (id === AUTO_FILE || dailyPattern.test(id)) {
      const dir = await navigator.storage.getDirectory();
      const fh = await dir.getFileHandle(id);
      return await (await fh.getFile()).text();
    }
    if (id === AUTO_KEY) return Vault.storage.getItem(AUTO_KEY);
    const list = JSON.parse(Vault.storage.getItem(AUTO_LIST_KEY)) || [];
    const hit = list.find(c => c && c.day === id);
    return hit ? hit.text || Vault.storage.getItem(AUTO_KEY) : null;
  } catch (err) { return null; }
}

// Some browsers expose OPFS but intermittently refuse writes. List both
// stores, including an orphaned latest copy after an interrupted write.
async function listSafetyCopies() {
  if (Vault.db) return [];
  const out = [];
  const summarise = (id, label, text, latest = false) => {
    try {
      const p = JSON.parse(text);
      if (!p || p.app !== 'jabbity' || !Array.isArray(p.entries)) return;
      if (latest && out.some(c => c.at === p.exportedAt)) return;
      out.push({ id, label, at: p.exportedAt || null, entries: p.entries.length,
        reminders: Array.isArray(p.groups) ? backupReminderStats(p.groups).total : 0 });
    } catch (err) { /* unreadable copy */ }
  };
  if (opfsOk) {
    try {
      const dir = await navigator.storage.getDirectory();
      for await (const name of dir.keys()) {
        if (dailyPattern.test(name)) summarise(name, name.slice(13, 23), await readSafetyCopy(name));
      }
    } catch (err) {}
    summarise(AUTO_FILE, 'Latest file', await readSafetyCopy(AUTO_FILE), true);
  }
  try {
    const list = JSON.parse(Vault.storage.getItem(AUTO_LIST_KEY)) || [];
    for (const c of list) {
      if (c && /^\d{4}-\d{2}-\d{2}$/.test(c.day)) summarise(c.day, c.day, c.text || Vault.storage.getItem(AUTO_KEY));
    }
  } catch (err) {}
  summarise(AUTO_KEY, 'Latest local copy', await readSafetyCopy(AUTO_KEY), true);
  return out.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}

async function deleteSafetyCopy(id) {
  if (Vault.db) return false;
  try {
    const text = await readSafetyCopy(id);
    if (!text) return false;
    if (id === AUTO_FILE || dailyPattern.test(id)) {
      const dir = await navigator.storage.getDirectory();
      // Remove both references to the same bytes, never a newer backup.
      if (id !== AUTO_FILE && await readSafetyCopy(AUTO_FILE) === text) await dir.removeEntry(AUTO_FILE);
      await dir.removeEntry(id);
    } else {
      const list = JSON.parse(Vault.storage.getItem(AUTO_LIST_KEY)) || [];
      if (Vault.storage.getItem(AUTO_KEY) === text) Vault.storage.removeItem(AUTO_KEY);
      Vault.storage.setItem(AUTO_LIST_KEY, JSON.stringify(list.filter(c => c && c.day !== id)));
    }
    return true;
  } catch (err) { return false; }
}

function autoAllowed() {
  return !Vault.db && state.settings.autoBackupOn && !autoPaused && !storeRefused() && !storageWarned && storeCurrent();
}

async function writeAutoBackup() {
  const revision = storeRevision;
  const text = JSON.stringify(backupPayload());
  const copyOk = !!(await writeSafetyCopy(text));
  const handle = autoHandle;
  let fileOk = false;
  if (handle && autoAllowed()) {
    try {
      if (!await handleUsable(handle, false) || handle !== autoHandle) throw new Error('Permission needed');
      const w = await handle.createWritable();
      await finishBackupWrite(w, text);
      autoNeedsPermission = false;
      fileOk = true;
    } catch (err) { autoNeedsPermission = true; }
  }
  autoError = !copyOk ? 'No new local safety copy. Check available storage and the storage budget.' : '';
  if (handle && !fileOk) autoError += ' The chosen file could not be updated.';
  if (!copyOk && !fileOk) {
    toast('Automatic backup failed. Back up to a file in Settings.');
    return;
  }
  // A successful write proves only that this specific revision was copied.
  // A slower write must never clear a later change's reminder counter.
  if (!autoAllowed() || revision !== storeRevision) return;
  autoLastAt = new Date();
  state.settings.lastBackupAt = autoLastAt.toISOString();
  state.settings.changesSince = 0;
  if (rawSave(JSON.stringify(state))) window.dispatchEvent(new Event('jabbity:saved'));
}

function runAutoBackup() {
  if (!autoAllowed()) return;
  // Retain the copy that can still recover an accidentally cleared log.
  if (!state.entries.length && !state.events.length && !state.occurrences.length && !state.responses.length
      && !state.groups.some(g => g.schedule || g.followUps?.length)) return;
  if (autoWriting) { autoPending = true; return autoWriting; }
  autoWriting = writeAutoBackup().catch(() => {
    autoError = 'Automatic backup failed. Back up to a file in Settings.';
    toast(autoError);
  }).finally(() => {
    autoWriting = null;
    renderAuto();
    renderAutoList();
    if (autoPending) { autoPending = false; runAutoBackup(); }
  });
  return autoWriting;
}

function scheduleAutoBackup() {
  clearTimeout(autoTimer);
  if (state.settings.autoBackupOn && !autoPaused) autoTimer = setTimeout(runAutoBackup, 800);
}

function flushAutoBackup() {
  clearTimeout(autoTimer);
  return runAutoBackup();
}

function flushChanges() {
  finishHistoryDrag();
  if (storageWarned && !storeRefused() && storedBaseline !== undefined) save();
  flushAutoBackup();
}

window.addEventListener('pagehide', flushChanges);
window.addEventListener('jabbity:view', e => {
  if (e.detail.to === 'settings') queueMicrotask(renderAutoList);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushChanges();
  else storeCurrent();
});

function renderAuto() {
  const on = state.settings.autoBackupOn;
  $('auto-on').checked = on;
  $('auto-choose').disabled = !on || !fileApiOk;
  $('auto-forget').disabled = !on || !autoHandle;
  /* S4: restore is reachable with auto OFF - the copy exists precisely for the day things
     went wrong, and gating it on the toggle hid it in the recovery scenario it was made for
     (the handler tells the user when there is no copy to restore) */
  $('auto-restore').disabled = false;

  const bits = [];
  bits.push(on ? 'On — saving after every change and whenever you switch views.' : 'Off. Nothing is written automatically.');
  if (on) {
    bits.push('Safety copies are kept on this device.');
    if (autoHandle) bits.push('Your file: ' + autoHandleName + (autoNeedsPermission ? ' — permission needed, choose it again to reconnect.' : '.'));
    else if (fileApiOk) bits.push('No file of your own chosen yet.');
    else bits.push('Use Back up to a file to save a copy elsewhere.');
    if (autoLastAt) bits.push('Last saved ' + autoLastAt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '.');
  }
  if (on && autoError) bits.push(autoError);
  $('auto-status').classList.toggle('danger-text', !!(on && autoError));
  $('auto-status').textContent = bits.join(' ');
  $('remind-on').checked = state.settings.remindBackup;
  $('remind-days').value = String(state.settings.remindDays);
}

$('remind-on').addEventListener('change', () => {
  state.settings.remindBackup = $('remind-on').checked;
  save();
});

$('remind-days').addEventListener('change', () => {
  const v = parseInt($('remind-days').value, 10);
  if (Number.isFinite(v)) { state.settings.remindDays = clamp(v, 1, 365); save(); }
  $('remind-days').value = String(state.settings.remindDays);
});

$('auto-on').addEventListener('change', () => {
  state.settings.autoBackupOn = $('auto-on').checked;
  save();
  renderAuto();
  renderAutoList();
  if (state.settings.autoBackupOn) flushAutoBackup();
});

$('auto-choose').addEventListener('click', async () => {
  if (!fileApiOk) { toast('This browser cannot write to a file you choose'); return; }
  try {
    const h = await window.showSaveFilePicker({
      suggestedName: 'jabbity-autobackup.json',
      types: [{ description: 'Jabbity backup', accept: { 'application/json': ['.json'] } }]
    });
    if (!await handleUsable(h, true)) { toast('Permission to write that file was declined'); return; }
    await idbSet('autoHandle', h);
    autoHandle = h;
    autoHandleName = h.name;
    autoNeedsPermission = false;
    flushAutoBackup();
    toast('Backing up to ' + h.name);
  } catch (err) {
    if (err && err.name === 'AbortError') return; // dismissed on purpose — say nothing
    toast('This browser would not let Jabbity write to a file here');
  }
});

$('auto-forget').addEventListener('click', async () => {
  autoHandle = null; autoHandleName = ''; autoNeedsPermission = false;
  try { await idbDel('autoHandle'); }
  catch (err) {
    state.settings.autoBackupOn = false;
    save();
    renderAuto();
    toast('File access could not be removed. Automatic backup is switched off.');
    return;
  }
  renderAuto();
  toast('That file is no longer written to');
});

$('auto-restore').addEventListener('click', async () => {
  const text = await readSafetyCopy();
  if (!text) { toast('There is no safety copy yet'); return; }
  await importPayloadText(text); // same inspected Merge/Replace flow as a picked file
});

/* IDEA-44: the dated copies, listed with restore and delete per row */
async function renderAutoList() {
  if (Vault.db) return false;
  const host = $('auto-list');
  const generation = ++autoListGeneration;
  if ($('view-settings').hidden) return;
  const copies = await listSafetyCopies();
  if (generation !== autoListGeneration) return;
  host.textContent = '';
  copies.forEach(c => {
    const row = document.createElement('div');
    row.className = 'copy-row';
    const when = document.createElement('span');
    when.className = 'copy-when';
    when.textContent = c.label + (c.at ? ' · ' + fmtTime(c.at) : '');
    const n = document.createElement('span');
    n.className = 'copy-count';
    n.textContent = c.entries + (c.entries === 1 ? ' marker' : ' markers')
      + (c.reminders ? ' · ' + c.reminders + (c.reminders === 1 ? ' reminder' : ' reminders') : '');
    const restore = document.createElement('button');
    restore.type = 'button'; restore.className = 'btn small'; restore.textContent = 'Restore…';
    restore.addEventListener('click', async () => {
      const text = await readSafetyCopy(c.id);
      if (text) await importPayloadText(text); else toast('That copy could not be read');
    });
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'btn small danger'; del.textContent = 'Delete';
    del.addEventListener('click', async () => {
      if (!await confirmBox('Delete the saved copy from ' + c.label + '?')) return;
      if (!storeCurrent()) return;
      const ok = await deleteSafetyCopy(c.id);
      renderAutoList();
      toast(ok ? 'Copy deleted' : 'Could not delete the copy');
    });
    row.append(when, n, restore, del);
    host.appendChild(row);
  });
  $('auto-list-note').hidden = copies.length > 0 || !state.settings.autoBackupOn;
}

(async () => {
  try {
    if (Vault.db) return;
    const h = await idbGet('autoHandle');
    if (h) {
      autoHandle = h;
      autoHandleName = h.name || 'your chosen file';
      autoNeedsPermission = !(await handleUsable(h, false)); // asking needs a click, not a page load
    }
  } catch (err) { /* no stored handle */ }
  renderAuto();
})();

/* IDEA-43: a quiet once-per-session reminder, on by default, with its own off switch */
let reminded = false;

function maybeRemindBackup() {
  const s = state.settings;
  if (reminded || !s.remindBackup || s.changesSince < 10) return;
  const age = s.lastBackupAt ? (Date.now() - new Date(s.lastBackupAt).getTime()) / 864e5 : Infinity;
  if (age < s.remindDays) return;
  reminded = true;
  toast(s.lastBackupAt ? 'It has been ' + Math.floor(age) + ' days since your last backup'
                       : 'You have never backed this log up', { label: 'Back up now', fn: exportBackup });
}

/* IDEA-46: how much room the record history is using, and a loud banner when writes are failing */
function renderStorageHealth() {
  const el2 = $('storage-health');
  const keys = STORAGE_KEYS();
  overBudget = storageUsed(UNDO_KEY) > storageBudgetBytes();
  let used = 0;
  for (const k of keys) { try { used += (Vault.storage.getItem(k) || '').length * 2; } catch (err) { } }
  const usedTxt = used > 1048576 ? (used / 1048576).toFixed(1) + ' MB' : Math.ceil(used / 1024) + ' KB';
  /* ONE WRITER FOR THIS LINE. The browser's own estimate arrives LATER, and the first cut of the
     budget had it rebuild the whole sentence from scratch - so the line said what the budget was
     for a moment and then quietly lost it when the promise resolved. Two writers of one sentence,
     the second clobbering the first; caught in a real browser, and invisible to the harness
     because the stub has no navigator.storage at all.
     THE NUMBER AND THE NUMBER THAT GOVERNS IT, together. A budget the user can move means nothing
     printed on its own page away from what it is measuring. */
  const paint = (browserPct) => {
    let t = 'This log occupies about ' + usedTxt + ' of browser storage, of the '
      + state.settings.storageMb + ' MB you have allowed.';
    let danger = false;
    if (used > storageBudgetBytes()) {
      t += ' Undo history and local safety copies are limited.';
      danger = true;
    }
    if (browserPct !== null) {
      t += ' The browser reports ' + browserPct + '% of its allowance for this site in use.';
      if (browserPct >= 80) {
        t += ' That is close to the limit. Back up your records to a file now.';
        danger = true;
      }
    }
    el2.textContent = t;
    el2.classList.toggle('danger-text', danger);
  };
  paint(null);
  if (navigator.storage && navigator.storage.estimate) {
    navigator.storage.estimate().then(est => {
      if (!est || !est.quota) return;
      paint(Math.round((est.usage || 0) / est.quota * 100));
    }).catch(() => { });
  }
  syncSaveBanner();
}

/* the banner is a fact about the session, so anything that changes that fact calls this - save()
   when it refuses, the render, and eraseAll once the store it refused is gone */
function syncSaveBanner() {
  const why = saveBlockedWhy();
  const el = $('storage-fail-banner');
  if (!el) return;
  if (why) el.textContent = why;
  el.setAttribute('role', 'alert');
  el.hidden = !why;
}

/* Export, restore and erase */
function backupFilename() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return 'jabbity-backup-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.json';
}

// A backup never carries the device passcode, file permissions or local counters.
// Existing backups can still be imported. The same exclusions apply to them.
const localSettings = ['lock', 'lockAttempts', 'autoBackupOn', 'lastBackupAt', 'changesSince', 'storageMb', 'setPage'];

function portableSettings(settings) {
  const out = { ...settings };
  for (const key of localSettings) delete out[key];
  return out;
}

function restoreSettings(source, local) {
  const out = defaultSettings();
  applySettings(portableSettings(source), out);
  for (const key of localSettings) out[key] = local[key];
  return out;
}

function backupPayload() {
  return {
    app: 'jabbity', schema: 1, store: SCHEMA, appVer: APP_VER,
    exportedAt: new Date().toISOString(),
    entries: state.entries, events: state.events, settings: portableSettings(state.settings),
    groups: state.groups, styles: state.styles, rules: state.rules, occurrences: state.occurrences,
    responses: state.responses
  };
}

async function exportBackup() {
  if (Vault.db) return window.vaultDownload();
  // Read-only views may contain uncommitted user interactions. Export the
  // verified original in the source schema, not the uncommitted changes.
  if (migrationReadOnly) return exportUpdateBackup(true);
  const original = storeTooNew || storeTooOld || storeUnreadable;
  if (original && !storedBaseline) {
    if (updateDataStatus()?.savedAt) return exportUpdateBackup();
    return toast('Could not read the original records. Keep this installation.');
  }
  if (original && !await confirmBox(
    'This copy contains the original unreadable data, which may include private settings. Keep it safe for recovery.',
    'Save original')) return;
  const revision = storeRevision;
  try {
    const text = original ? storedBaseline : JSON.stringify(backupPayload(), null, 2);
    const filename = original ? 'jabbity-original-data.json' : backupFilename();
    const blob = new Blob([text], { type: 'application/json' });
    const native = typeof window.jabbityShareFile === 'function';
    if (native) {
      if (await window.jabbityShareFile(blob, filename) === false) return;
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    if (!original && revision === storeRevision && !storeRefused() && !storageWarned) {
      state.settings.lastBackupAt = new Date().toISOString();
      state.settings.changesSince = 0;
      save();
    }
    toast(native ? 'Export shared. Check the destination.' : 'Download requested. Check your saved files.');
    return true;
  } catch (err) { toast('Could not export the file. Try again.'); return false; }
}

// The update copy is independent of automatic daily backups. Keep it
// available even when opening the primary was refused. Only export the
// portable data, never the device passcode or its local file preferences.
async function exportUpdateBackup(original=false) {
  if (Vault.db) return window.vaultDownload();
  if (appLocked) return false;
  try {
    const copy=original===true && migrationReadOnly ?
      {log:JSON.parse(storedBaseline), info:{savedAt:new Date().toISOString()}} : readUpdateCopy();
    if (!copy) throw new Error('Missing backup');
    const log=copy.log;
    const text=JSON.stringify({
      app:'jabbity', schema:1, store:log.schema, exportedAt:copy.info.savedAt,
      entries:log.entries, groups:log.groups, events:log.events, settings:portableSettings(log.settings),
      styles:log.styles, rules:log.rules, occurrences:log.occurrences, responses:log.responses
    },null,2);
    const blob=new Blob([text],{type:'application/json'});
    const filename=backupFilename().replace('backup','before-update');
    if (typeof window.jabbityShareFile==='function') {
      if (await window.jabbityShareFile(blob,filename)===false) return false;
    } else {
      const link=document.createElement('a');
      const href=URL.createObjectURL(blob);
      link.href=href; link.download=filename;
      document.body.append(link);
      link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(href),30000);
    }
    toast('Update backup requested. Check the saved file.');
    return true;
  } catch (err) { toast('Could not export the update backup. Keep this installation.');return false; }
}
window.exportUpdateBackup=exportUpdateBackup;

function renderUpdateBackup() {
  const info=updateDataStatus();
  const available=!!info?.savedAt;
  $('update-backup-save').hidden=!available;
  $('update-backup-remove').hidden=!available || info.status==='failed';
  const line=$('update-backup-note');
  line.textContent=info ? info.message+(available?' Copy saved '+fmtFull(info.savedAt)+'.':'') : '';
  line.hidden=!info;
}
{
  const grid=$('btn-import').parentElement;
  const line=document.createElement('p');
  line.id='update-backup-note';line.className='hint';grid.after(line);
  const make=(id,label,fn)=>{
    const button=document.createElement('button');
    button.type='button';button.className='option-card';button.id=id;
    button.textContent=label;button.onclick=fn;
    grid.append(button);
  };
  make('update-backup-save','Save pre-update backup to a file',exportUpdateBackup);
  make('update-backup-remove','Remove pre-update backup',async()=>{
    const info=updateDataStatus();
    if (!info?.savedAt || appLocked || storeRefused()) return;
    if (!await confirmBox('Remove the local copy made before updating? Your current log and other backups stay in place.','Continue')) return;
    if (!await confirmBox('Permanently delete the update copy from '+fmtFull(info.savedAt)+'?', 'Delete update copy')) return;
    try {
      if (!storeCurrent() || readUpdateCopy()?.info.savedAt!==info.savedAt) throw new Error('Changed backup');
      Vault.storage.removeItem(UPDATE_COPY_KEY);
      updateStatus=null;
      renderUpdateBackup();
      renderStorageHealth();
      toast('Update copy removed.');
    } catch (_) {toast('Could not remove the update copy. Reload and try again.');}
  });
  renderUpdateBackup();
}

async function importBackup(file) {
  try { return await importPayloadText(await file.text()); }
  catch (err) { toast('Could not read that backup file'); }
}

function backupCount(n, name) {
  return n + ' ' + name + (n === 1 ? '' : 's');
}

function backupReminderStats(groups) {
  let total = 0, changes = 0;
  const count = sc => {
    if (!sc) return;
    total++;
    changes += sc.changes?.length || 0;
  };
  for (const group of groups) {
    count(group.schedule);
    for (const item of group.followUps || []) count(item.schedule);
  }
  return { total, changes };
}

// A group's main schedule can be replaced. A follow-up can move to another
// group. Match edits by schedule identity, then by original instant, keeping
// local decisions on collisions. Missing sid denotes a legacy schedule.
function mergeBackupReminders(groups, incoming) {
  const byGroup = new Map(groups.map(g => [g.gid, g]));
  const byId = new Map();
  for (const g of groups) {
    g.followUps ||= [];
    for (const item of g.followUps) byId.set(item.rid, item);
  }
  function mergeTimes(local, imported) {
    if (!imported) return local;
    if (!local) return imported;
    if ((local.sid ?? null) !== (imported.sid ?? null)) return local;
    // A different future rhythm can silently resurrect or remove reminders.
    // Refuse an ambiguous merge. A full, explicitly chosen restore is safe.
    if (JSON.stringify(local.shifts||[])!==JSON.stringify(imported.shifts||[]))
      throw new ReminderMergeConflict('The schedules have different interval adjustments.');
    local.changes ||= [];
    const have = new Map(local.changes.map(c => [Date.parse(c.at), c]));
    for (const change of imported.changes || []) {
      const at = Date.parse(change.at);
      const existing = have.get(at);
      if (existing) {
        // A later answer in the backup closes an earlier snooze. Leaving
        // it open here would invite the user to record the same turn twice.
        if (existing.to && (!change.to || Date.parse(change.changedAt)>Date.parse(existing.changedAt))) Object.assign(existing, change);
        continue;
      }
      if (local.changes.length >= Jab.limits.MAX_OCCURRENCES) throw new Error('Reminder history full');
      local.changes.push(change);
      have.set(at, change);
    }
    return local;
  }
  for (const source of incoming) {
    const target = byGroup.get(source.gid);
    target.schedule = mergeTimes(target.schedule, source.schedule);
    for (const item of source.followUps || []) {
      const existing = byId.get(item.rid);
      if (existing) {
        mergeTimes(existing.schedule, item.schedule);
        continue;
      }
      if (target.followUps.length >= Jab.limits.MAX_FOLLOW_UPS) throw new Error('Too many reminders');
      target.followUps.push(item);
      byId.set(item.rid, item);
    }
  }
}

class ReminderMergeConflict extends Error {}

// Retain each reply, including every snooze. Follow-ups may have moved since
// the copy was made. A single turn must never acquire a second activity.
function mergeResponseHistory(next, incoming, groups) {
  const owners = new Map();
  for (const g of next.groups) for (const item of g.followUps) owners.set(item.rid, g.gid);
  const key = r => JSON.stringify([r.gid, r.rid, r.sid, Date.parse(r.at)]);
  const closed = new Map(next.responses.filter(r => !r.to).map(r => [key(r), r]));
  const ids = new Set(next.responses.map(r => r.id));
  const advanced = new Set();
  for (const row of incoming.responses) {
    const r = { ...row, gid: owners.get(row.rid) || row.gid };
    if (!r.to) {
      const previous = closed.get(key(r));
      if (previous?.id === r.id) {
        // A corrected skip keeps the original reply id. Merging an older
        // copy must not turn a recorded activity back into a skip.
        if (previous.skippedAt === r.changedAt && r.kind === 'ignored') continue;
        if (r.skippedAt === previous.changedAt && previous.kind === 'ignored' && r.kind === 'actioned') {
          Object.assign(previous, r);
          const g = groups.get(r.gid);
          const sc = r.rid ? g.followUps.find(f => f.rid === r.rid)?.schedule : g.schedule;
          if (sc && (sc.sid || null) === r.sid) {
            const change = sc.changes.find(c => c.at === r.at && c.kind === 'ignored');
            if (change) Object.assign(change, { kind: r.kind, changedAt: r.changedAt });
          }
          advanced.add(r.gid);
          continue;
        }
      }
      if (previous && (previous.kind !== r.kind || previous.eid !== r.eid)) {
        throw new ReminderMergeConflict('The same reminder has different answers.');
      }
      if (previous) continue;
      closed.set(key(r), r);
    }
    if (ids.has(r.id)) continue;
    next.responses.push(r);
    if ((r.lap || r.step) && (r.kind === 'actioned' || r.kind === 'ignored')) advanced.add(r.gid);
  }
  if (!advanced.size) return;
  // A newer copy of the same ordered history can carry its progress forward.
  // Independent branches cannot tell us which course step or site is next.
  const importedIds = new Set(incoming.responses.map(r => r.id));
  for (const r of state.responses) {
    if (advanced.has(r.gid) && (r.lap || r.step) && !r.to && !importedIds.has(r.id)) {
      throw new ReminderMergeConflict('The course or circuit histories differ.');
    }
  }
  for (const src of incoming.groups) {
    if (!advanced.has(src.gid)) continue;
    const dst = groups.get(src.gid);
    if (src.type === 'countdown') {
      dst.courseProgress = Math.max(dst.courseProgress, src.courseProgress);
    } else if (src.type === 'circuit') {
      const a = dst.rotation, b = src.rotation;
      if (!a || JSON.stringify(a.order) !== JSON.stringify(b.order) || a.usedCount > b.usedCount ||
          dst.loopsDone > src.loopsDone || dst.loopCount !== src.loopCount) {
        throw new ReminderMergeConflict('The circuit order or progress differs.');
      }
      for (const k of ['lastId', 'skipId', 'lastUsedAt', 'usedCount']) a[k] = b[k];
      for (const k of ['loop', 'loopLeft', 'loopsDone']) dst[k] = src[k];
    }
  }
}

// Returning a reminder to its original time removes its live exception.
// Its response prevents an older backup from silently reviving the move.
// Final answers always take precedence over a future time adjustment.
function reconcileRestoredTimes(next) {
  const reset=new Map();
  const key=(g,at)=>JSON.stringify([g.gid,g.rid || null,(g.schedule?.sid ?? g.sid) || null,Date.parse(at)]);
  for (const r of next.responses) {
    if (r.kind!=='moved' || Date.parse(r.to)!==Date.parse(r.at)) continue;
    const id=key(r,r.at);
    reset.set(id,Math.max(reset.get(id) ?? -Infinity,Date.parse(r.changedAt)));
  }
  if (!reset.size) return;
  for (const g of reminderSources(next.groups)) {
    g.schedule.changes=g.schedule.changes.filter(c=>!c.to ||
      (reset.get(key(g,c.at)) ?? -Infinity)<Date.parse(c.changedAt));
  }
}

// Build a candidate separate from the live log. A merge either brings every
// new record over or fails before touching the record history.
function mergedStore(incoming) {
  const next = JSON.parse(JSON.stringify(state));
  let renamed = 0;
  for (const [field, id, max] of [['rules', 'rid', MAX_RULES_LIB], ['styles', 'sid', MAX_STYLES], ['groups', 'gid', MAX_GROUPS]]) {
    const have = new Set(next[field].map(x => x[id]));
    for (const x of incoming[field]) {
      if (have.has(x[id])) continue;
      if (next[field].length >= max) throw new Error('Too many ' + field);
      const name = freeNameIn(next[field], id, x.name);
      if (name !== x.name) renamed++;
      // Add all reminders in one pass, even for new groups, so a follow-up
      // already attached elsewhere in the local records can never be duplicated.
      next[field].push(field === 'groups' ? { ...x, name, schedule: null, followUps: [] } : { ...x, name });
    }
  }
  mergeBackupReminders(next.groups, incoming.groups);
  const byMarker = new Map(next.entries.map(m => [m.id, m]));
  const pins = new Set(next.entries.filter(m => !m.archived && m.pin != null).map(m => JSON.stringify([m.gid, m.pin])));
  const groups = new Map(next.groups.map(g => [g.gid, g]));
  for (const m of incoming.entries) {
    if (byMarker.has(m.id)) continue;
    const key = JSON.stringify([m.gid, m.pin]);
    if (!m.archived && m.pin != null) {
      if (pins.has(key)) m.pin = null;
      else pins.add(key);
    }
    const group = groups.get(m.gid);
    if (group && group.rotation && !m.archived && !group.rotation.order.includes(m.id)) {
      if (group.rotation.order.length >= MAX_ORDER) throw new Error('Circuit full');
      group.rotation.order.push(m.id);
    }
    next.entries.push(m);
    byMarker.set(m.id, m);
    next.settings.placeSeq = Math.max(next.settings.placeSeq, m.seq || 0);
  }
  for (const source of incoming.groups) {
    const group=groups.get(source.gid);
    if (!source.notes || group.notes===source.notes) continue;
    if (group.notes) {
      const separator='\n\n— Imported notes —\n';
      if (!group.notes.split(separator).includes(source.notes)) group.notes+=separator+source.notes;
    } else group.notes=source.notes;
  }
  mergeResponseHistory(next, incoming, groups);
  reconcileRestoredTimes(next);
  const events = new Map(next.events.map(v => [v.eid, v]));
  const placed = new Map();
  for (const v of incoming.events) {
    const local = events.get(v.eid);
    if (!local) next.events.push(v);
    else {
      if (local.timing!==v.timing || local.timingFor!==v.timingFor || local.holdClock!==v.holdClock)
        throw new ReminderMergeConflict('The same record has different schedule decisions.');
      if (local.quantity && v.quantity &&
          (local.quantity.value!==v.quantity.value || local.quantity.unit!==v.quantity.unit)) {
        throw new ReminderMergeConflict('The same record has different quantities or units.');
      }
      if (!local.quantity && v.quantity) {
        if (local.gid!==v.gid || groups.get(local.gid)?.type==='tally') {
          throw new ReminderMergeConflict('A quantity belongs to a different medication.');
        }
        local.quantity={...v.quantity};
      }
    }
    if (local?.pendingLocation && v.placedAt && v.gid === local.gid && byMarker.get(v.mid)?.gid === v.gid) {
      Object.assign(local, { mid: v.mid, placedAt: v.placedAt, pendingLocation: false });
      placed.set(v.eid, v.mid);
    }
  }
  if (placed.size) {
    for (const g of next.groups) for (const f of g.followUps) if (placed.has(f.eid)) f.mid = placed.get(f.eid);
    for (const r of next.responses) if (placed.has(r.eid)) r.mid = placed.get(r.eid);
  }
  const counts = new Map();
  for (const v of next.events) {
    if (v.placeSeq) next.settings.placeSeq = Math.max(next.settings.placeSeq, v.placeSeq);
    const marker = byMarker.get(v.mid);
    if (marker) v.gid = marker.gid;
    const n = (counts.get(v.gid) || 0) + 1;
    if (n > MAX_TALLY) throw new Error('Medication full');
    counts.set(v.gid, n);
  }
  const ids = new Set(next.occurrences.map(o => o.oid));
  const slot = o => JSON.stringify([o.gid, o.sid ?? null, Date.parse(o.at)]);
  const handled = new Set(next.occurrences.map(slot));
  for (const o of incoming.occurrences) {
    if (ids.has(o.oid) || handled.has(slot(o))) continue;
    next.occurrences.push(o);
    handled.add(slot(o));
  }
  if (next.occurrences.length > Jab.limits.MAX_OCCURRENCES) throw new Error('Schedule history full');
  return { next, renamed };
}

async function importPayloadText(text) {
  if (Vault.db) return false;
  if (storeRefused() || !storeCurrent()) {
    toast('Restore paused. Check the storage message before importing.');
    return;
  }
  let payload, incoming;
  try {
    payload = JSON.parse(text);
    if (payload?.app !== 'jabbity' || payload.schema !== 1 || !acceptsStoreVersion(payload.store)) {
      toast('Choose a compatible Jabbity backup file.');
      return;
    }
    incoming = decodeStore(payload);
    checkUpgradeRecords(payload,incoming);
    if (!incoming.groups.length) throw new Error('Missing medications');
  } catch (err) {
    toast('Incomplete or invalid backup. Your records is unchanged.');
    return;
  }

  finishHistoryDrag();
  const current = state;
  const before = snapNow();
  const countNew = (all, items, key) => {
    const ids = new Set(all.map(x => x[key]));
    return items.filter(x => !ids.has(x[key])).length;
  };
  const priorReminders = backupReminderStats(current.groups);
  const inFile = backupReminderStats(incoming.groups);
  const choice = await confirmBox(
    'Backup from ' + (Number.isFinite(Date.parse(payload.exportedAt)) ? fmtFull(payload.exportedAt) : 'an unknown time') +
    '\n' + [backupCount(incoming.groups.length, 'medication'), backupCount(incoming.entries.length, 'marker'),
      backupCount(incoming.events.length, 'record'), backupCount(inFile.total, 'reminder'),
      backupCount(incoming.responses.length, 'response')].join(' · ') +
    '\n\nMerge adds ' + backupCount(countNew(state.entries, incoming.entries, 'id'), 'marker') + ', ' +
      backupCount(countNew(state.events, incoming.events, 'eid'), 'record') +
      ' and missing reminders, responses, quantities or locations. Different medication notes are appended. Local defaults stay in place. Conflicting answers or quantities stop the merge.\n\n' +
    'Replace overwrites the record history, reminders and display settings, removing ' +
      backupCount(countNew(incoming.entries, state.entries, 'id'), 'marker') + ', ' +
      backupCount(countNew(incoming.events, state.events, 'eid'), 'record') + ' and ' +
      backupCount(countNew(incoming.responses, state.responses, 'id'), 'response') +
      '. The lock and automatic backup settings stay on this device.',
    'Replace', 'Merge');
  if (!choice) return;
  if (current !== state || snapNow() !== before || !storeCurrent()) {
    toast('The log changed. Open the backup again to review it.');
    return;
  }
  const replace = choice === 'yes';
  let next, renamed = 0;
  if (replace) {
    next = incoming;
    next.settings = restoreSettings(payload.settings, current.settings);
  } else {
    try { ({ next, renamed } = mergedStore(incoming)); }
    catch (err) {
      toast((err instanceof ReminderMergeConflict ? err.message : 'Merge would exceed a storage or medication limit.') +
        ' Your records is unchanged.');
      return;
    }
  }

  let stray = 0, committed = false;
  try {
    state = next;
    normalize();
    ensureAnyGroup();
    ensureStyles();
    stray = homeOrphans();
    reconcileGroupRefs();
    committed = save({ transactional: true, beforeRestore: replace ? current.settings : null });
  } finally {
    if (!committed) {
      state = current;
      invalidateSlots();
      toast('Could not save the restore. Your previous log is unchanged.');
    }
  }
  if (!committed) return;
  cancelMove(false);
  if (replay.on) replayClose();
  if (replace) {
    selection.clear();
    recents = [];
    recentIdx = -1;
    filter = emptyFilter();
    Object.assign(historyRule, HISTORY_DEFAULT);
  }
  applyTheme(); applyAnimSpeed(); applyUiScale(); applyReadingComfort(); applyHandMode();
  applyView(); renderAll();
  if (!$('filter-panel').hidden) renderFilterGroups();
  const result = backupReminderStats(next.groups);
  const reminders = result.total - (replace ? 0 : priorReminders.total);
  const changes = result.changes - (replace ? 0 : priorReminders.changes);
  const counts = [
    backupCount(next.entries.length - (replace ? 0 : current.entries.length), 'marker'),
    backupCount(next.events.length - (replace ? 0 : current.events.length), 'record')
  ];
  if (reminders) counts.push(backupCount(reminders, 'reminder'));
  if (changes>0) counts.push(backupCount(changes, 'reminder change'));
  if (changes<0) counts.push(backupCount(-changes, 'restored reminder time'));
  const replies = next.responses.length - (replace ? 0 : current.responses.length);
  if (replies) counts.push(backupCount(replies, 'response'));
  const summary = (replace ? 'Restored ' : 'Added ') + counts.join(', ') +
    (renamed ? '. Renamed ' + renamed + ' to avoid duplicates' : '') +
    (stray ? '. ' + backupCount(stray, 'marker') + ' without a medication' : '');
  if (replace || snapNow() !== before) toastU(summary);
  else toast('Already had every item in that backup.');
}

async function eraseAll() {
  if (Vault.db) return false;
  if (!storeCurrent()) { toast('Could not verify the saved log. Reload before erasing.'); return; }
  const refused = storeRefused();
  const ok = await confirmBox(
    refused ? 'Erase the stored log this version could not read? Save the original file first if you need to keep it. This cannot be undone.'
    : 'Erase ' + state.entries.length + ' markers, ' + state.events.length +
      ' records, all medications, schedules, responses, settings and the pre-update copy? This cannot be undone. Back up first if you need a copy.',
    'Erase everything');
  if (!ok) return;

  autoPaused = true;
  autoPending = false;
  clearTimeout(autoTimer);
  try {
    if (autoWriting) await autoWriting;
    if (!rawClear()) { toast('Could not erase the saved log. Your data remains.'); return; }
    migrationReadOnly=false;
    try { Vault.storage.removeItem(UPDATE_COPY_KEY); updateStatus=null; }
    catch (_) { toast('Could not remove the update copy. Clear it separately in Data.'); }
    renderUpdateBackup();
    clearTimeout(histSuspendTimer);
    histSuspend = false;
    histPast = []; histFuture = []; histSnap = null;
    storeTooOld = false; storeTooNew = false; storeUnreadable = false; overBudget = false;
    autoHandle = null; autoHandleName = ''; autoNeedsPermission = false;
    autoLastAt = null; autoError = '';
    cancelMove(false);
    state = defaultState();
    ensureAnyGroup();
    ensureStyles();
    recordHistory();
    window.dispatchEvent(new Event('jabbity:cleared'));
    selection = new Set();
    recents = [];
    recentIdx = -1;
    filter = emptyFilter();
    Object.assign(historyRule, HISTORY_DEFAULT);
    heatMode = 'none';
    measure.mode = 'off';
    if (replay.on) replayClose();
    applyTheme(); applyAnimSpeed(); applyUiScale(); applyReadingComfort(); applyHandMode();
    applyView(); renderAll();
    if (!$('view-settings').hidden) showSetPage('Data', false);
    syncSaveBanner();
    toast('Record and settings erased.');
    try { await idbDel('autoHandle'); } catch (err) { /* no handle store */ }
    const copies = await listSafetyCopies();
    if (!copies.length) return;
    const also = await confirmBox(
      'Erase the ' + copies.length + ' local safety ' + (copies.length === 1 ? 'copy' : 'copies') +
      '? Cancel keeps them for recovery. Files you saved elsewhere are unaffected.',
      'Erase safety copies');
    if (!also || !storeCurrent()) return;
    let failed = false;
    if (opfsOk) {
      try {
        const dir = await navigator.storage.getDirectory();
        for await (const id of dir.keys()) {
          if (id === AUTO_FILE || dailyPattern.test(id)) await dir.removeEntry(id);
        }
      } catch (err) { failed = true; }
    }
    try { Vault.storage.removeItem(AUTO_KEY); Vault.storage.removeItem(AUTO_LIST_KEY); }
    catch (err) { failed = true; }
    renderAutoList();
    renderStorageHealth();
    toast(failed || (await listSafetyCopies()).length ? 'Could not verify removal of all safety copies.' : 'Local safety copies erased.');
  } finally { autoPaused = false; }
}

$('btn-export').addEventListener('click', exportBackup);

$('btn-import').addEventListener('click', () => $('import-file').click());

$('btn-erase').addEventListener('click', eraseAll);

$('import-file').addEventListener('change', evt => {
  const file = evt.target.files && evt.target.files[0];
  evt.target.value = ''; // so picking the same file again still fires
  if (file) importBackup(file);
});
