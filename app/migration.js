/* One local recovery snapshot is retained independently of normal undo and
   auto-backup rotation. Nothing here requests network access. This file runs
   before the store so its first decode can be checked before any UI writes. */
'use strict';
const UPDATE_COPY_KEY = 'jabbity.pre-update.v1';
const UNDO_KEY = 'jabbity.undo.v1';
let updateStatus = null, migrationReadOnly = false;
const updateDataStatus = () => updateStatus ? { ...updateStatus } : null;
window.updateDataStatus = updateDataStatus;

function updateCounts(data) {
  return {
    groups: data.groups.length, markers: data.entries.length, records: data.events.length,
    pending: data.events.filter(v => v.pendingLocation).length,
    responses: data.responses?.length || 0,
    reminders: data.groups.reduce((n, g) => n + (g.schedule ? 1 : 0) + (g.followUps?.length || 0), 0)
  };
}

// Validate the source as well as its decoded form. A safe count alone would
// miss a shifted marker, a different unit, or a dropped reminder link.
function checkUpgradeRecords(src, next) {
  const fail = () => { throw new Error('Record or reminder links changed during validation.'); };
  const blank = v => v ?? null;
  function same(a, b, fields) {
    for (const key of fields) if (blank(a[key]) !== blank(b[key])) fail();
  }
  function retained(a,b,fields) {
    for(const k of fields)if(a[k]!=null && a[k]!==b[k])fail();
  }
  function sameQuantity(a, b) {
    const q = a.quantity;
    if (q?.value != null && (q.value !== b.quantity?.value || (q.unit?.trim()??null) !== b.quantity.unit)) fail();
    if (q?.value == null && b.quantity?.value != null) fail();
  }
  function sameSchedule(a,b) {
    if (!a || !b) { if (a || b) fail(); return; }
    if ((a.shifts?.length||0)!==(b.shifts?.length||0)) fail();
    for (const [i,s] of (a.shifts||[]).entries()) same(s,b.shifts[i],['after','origin']);
    same(a,b,['sid','startAt','targetMid','amount','unit','pausedAt','timeZone']);
    if (a.repeats.length !== b.repeats.length || (a.changes?.length || 0) !== b.changes.length ||
        (a.pauses?.length || 0) !== b.pauses.length) fail();
    for (const [i,change] of (a.changes || []).entries()) {
      const other=b.changes[i];
      if (change.kind !== other.kind || Date.parse(change.at) !== Date.parse(other.at) ||
          (change.to && Date.parse(change.to) !== Date.parse(other.to))) fail();
    }
  }
  for (const [key, id] of [['entries','id'],['groups','gid'],['events','eid'],['styles','sid'],['rules','rid'],
                           ['occurrences','oid'],['responses','id']]) {
    const rows = src[key] || [];
    if (rows.length !== next[key].length) fail();
    for (let i=0; i<rows.length; i++) if (rows[i][id] !== next[key][i][id]) fail();
  }
  for (const [i,r] of src.rules.entries()) {
    for (const field of ['quantity','next','nextAt','nextScope','nextBasis'])
      if (r.anno?.[field]!=null && r.anno[field]!==next.rules[i].anno?.[field]) fail();
  }
  const before=src.settings?.futurePresets || [], after=next.settings?.futurePresets || [];
  if (before.length!==after.length || before.some((p,i)=>p.kind!==after[i].kind || p.value!==after[i].value)) fail();
  const groups = new Set(src.groups.map(g=>g.gid));
  const markers = new Map(src.entries.map(m=>[m.id,m]));
  const records = new Set(src.events.map(v=>v.eid));
  for (const [i,m] of src.entries.entries()) {
    const n = next.entries[i];
    same(m,n,['gid','created','styleId','x','y','tallyAmount']);
    if (m.gid && !groups.has(m.gid)) fail();
    sameQuantity(m,n);
  }
  for (const [i,v] of src.events.entries()) {
    const n=next.events[i];
    retained(v,n,['created','withoutSite','note','recordedBy','corrections']);
    same(v,n,['gid','mid','at','pendingLocation','placedAt','courseStep','placeSeq','pos','timing','timingFor','holdClock']);
    if ((v.gid && !groups.has(v.gid)) || (v.mid && v.mid!==NO_MARKER_ID && markers.get(v.mid)?.gid!==v.gid)) fail();
    if ((v.amount ?? 1)!==n.amount || (v.unit && v.unit!==n.unit)) fail();
    sameQuantity(v,n);
  }
  for (const [i,g] of src.groups.entries()) {
    const n=next.groups[i];
    retained(g,n,['use','strength','trackSite','stock','countedFrom','refillAt','priorCounts']);
    if(g.quantity)retained(g.quantity,n.quantity||{},['mode','missing']);
    same(g,n,['type','styleId','notes','earlyRule','lateRule','earlyMinutes']);
    if (g.suppress?.quantity!=null && g.suppress.quantity!==n.suppress?.quantity) fail();
    if (g.courseProgress!=null && g.courseProgress!==n.courseProgress) fail();
    sameQuantity(g,n);
    if (g.quantity && (g.quantity.unit?.trim()??null)!==n.quantity?.unit) fail();
    if (g.rotation) {
      const order=g.rotation.order;
      if (!Array.isArray(order) || order.length!==n.rotation?.order.length || new Set(order).size!==order.length ||
          order.some((id,j)=>markers.get(id)?.gid!==g.gid || n.rotation.order[j]!==id)) fail();
      same(g.rotation,n.rotation,['skipId','lastId','lastUsedAt']);
    }
    sameSchedule(g.schedule,n.schedule);
    if ((g.followUps?.length || 0)!==n.followUps.length) fail();
    for (const [j,f] of (g.followUps || []).entries()) {
      // Historical references can intentionally outlive their record.
      same(f,n.followUps[j],['rid','mid','eid']);
      sameSchedule(f.schedule,n.followUps[j].schedule);
    }
  }
  for (const [i,r] of (src.responses || []).entries()) {
    retained(r,next.responses[i],['at','when','changedAt','to']);
    same(r,next.responses[i],['gid','mid','eid','sid','rid','kind','step','lap','pos','amount','unit']);
    if (r.eid && !records.has(r.eid)) fail();
  }
  for (const [i,o] of src.occurrences.entries()) {
    same(o,next.occurrences[i],['gid','sid','eid','handled']);
  }
  if (!next.groups.length || JSON.stringify(updateCounts(src))!==JSON.stringify(updateCounts(next))) fail();
}

function readUpdateCopy() {
  const raw=Vault.storage.getItem(UPDATE_COPY_KEY);
  if (raw===null) return null;
  const envelope=JSON.parse(raw);
  if (!envelope?.log || !envelope.info?.savedAt || !acceptsStoreVersion(envelope.log.schema)) {
    throw new Error('Unreadable update copy.');
  }
  return envelope;
}

// Keep the local copy byte-for-byte within a small envelope. A portable
// export is a different operation and removes the installation's passcode.
function writeUpdateCopy(raw, info) {
  const text='{"info":'+JSON.stringify(info)+',"log":'+raw+'}';
  const write=()=>{
    Vault.storage.setItem(UPDATE_COPY_KEY,text);
    if (Vault.storage.getItem(UPDATE_COPY_KEY)!==text) throw new Error('Verification failed.');
  };
  try { write(); }
  catch (err) {
    if (err.name!=='QuotaExceededError' || !Vault.storage.getItem(UNDO_KEY) || !withoutStoredUndo(write)) throw err;
  }
  updateStatus=info;
  return updateDataStatus();
}

// A cancelled installer can be followed by days of legitimate local edits.
// Keep its recovery file, but never compare a later update against old data.
function retireUpdatePreparation() {
  if (updateStatus?.status!=='prepared') return;
  try {
    const previous=readUpdateCopy();
    if (previous?.info.status!=='prepared') { updateStatus=previous?.info || null; return; }
    const info={...previous.info,status:'retained',message:'Record changed. Earlier update copy retained.'};
    writeUpdateCopy(JSON.stringify(previous.log),info);
  } catch (_) {
    updateStatus={...updateStatus,status:'failed',message:'Recheck your data before installing an update.'};
  }
  renderUpdateBackup();
}
window.addEventListener('storage',e=>{
  if (e.key!==UPDATE_COPY_KEY) return;
  try { updateStatus=readUpdateCopy()?.info || null; }
  catch (_) { updateStatus=null; }
  renderUpdateBackup();
});

function verifyOnOpen(original, decoded, raw) {
  let previous=null, unreadableCopy=false;
  try { previous=readUpdateCopy(); } catch (_) { unreadableCopy=true; }
  updateStatus=previous?.info || null;
  const pending=updateStatus?.status==='prepared' && updateStatus.version!==APP_VER;
  const retained=updateStatus?.status==='retained' && updateStatus.version!==APP_VER;
  if (!pending && !retained && !unreadableCopy && original.schema===SCHEMA) return;
  checkUpgradeRecords(original,decoded);
  checkUpgradeRecords(decoded,decodeStore(JSON.parse(JSON.stringify(decoded))));
  if (pending) {
    // A missing/replaced log must not earn a successful verification simply
    // because the new (possibly empty) collections decode without errors.
    for (const key of ['entries','groups','events','rules','styles','occurrences','responses']) {
      if (JSON.stringify(previous.log[key])!==JSON.stringify(original[key])) {
        throw new Error('The primary log differs from the prepared update copy.');
      }
    }
  }
  if (Vault.storage.getItem(STORE_KEY)!==raw) throw new Error('The primary log changed.');
  // A broken optional copy is not evidence of damage to the primary log.
  // With the same schema, the original bytes need no migration; keep the
  // bad copy untouched until the user explicitly prepares another backup.
  if (unreadableCopy && original.schema===SCHEMA) {
    updateStatus={...updateCounts(decoded),version:APP_VER,status:'failed',
      message:'Primary log validated. An earlier update backup could not be read. Your records is available; save a new backup when convenient.'};
    return;
  }
  try {
    writeUpdateCopy(raw,{...updateCounts(decoded), version:APP_VER,previousVersion:previous?.info?.version,
      previousSchema:original.schema,savedAt:pending?updateStatus.savedAt:new Date().toISOString(),
      status:'verified',message:'Data verified after the update. Your earlier log is available in Settings under Data.'});
  } catch (err) {
    // The log decoded successfully but the original cannot yet be protected.
    // Keep the original bytes untouched and offer a portable file export.
    migrationReadOnly=true;
    updateStatus={...updateCounts(decoded),version:APP_VER,status:'failed',
      message:'Read-only. Could not save the update copy. Use Settings → Data → Back up to a file. Free storage and reopen Jabbity.'};
  }
}

function prepareUpdateData() {
  if (!appLocked) {
    groupDetailParts.flushNotes();
    if (state.groups.some(groupDetailParts.hasDraft)) {
      throw new Error('Medication notes are unsaved. Retry saving them before updating.');
    }
  }
  if (appLocked || storeRefused() || storageWarned || !storeCurrent()) {
    throw new Error('Cannot verify your saved log. Check Settings under Data before updating.');
  }
  try {
    finishHistoryDrag();
    const src=JSON.parse(JSON.stringify(state));
    checkUpgradeRecords(src,decodeStore(src));
    if (!save({transactional:true}) || !storedBaseline || !storeCurrent()) throw new Error('Save failed.');
    const original=JSON.parse(storedBaseline);
    const decoded=decodeStore(original);
    checkUpgradeRecords(original,decoded);
    checkUpgradeRecords(decoded,decodeStore(JSON.parse(JSON.stringify(decoded))));
    const result=writeUpdateCopy(storedBaseline,{...updateCounts(decoded),version:APP_VER,previousSchema:SCHEMA,
      savedAt:new Date().toISOString(),status:'prepared',message:'Data checked. A local update backup is ready.'});
    if (!storeCurrent()) throw new Error('The saved log changed.');
    renderUpdateBackup();
    return result;
  } catch (err) {
    const msg=err?.name==='QuotaExceededError' ? 'Not enough space for a verified update copy. Save a file backup and free space first.'
      : 'Could not validate your records and its update copy. Check Settings under Data before updating.';
    throw new Error(msg);
  }
}
window.prepareUpdateData=prepareUpdateData;
