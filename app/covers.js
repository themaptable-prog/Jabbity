/* Passcode screen and unlock timer. */
'use strict';

/* ---------- IDEA-62: the passcode lock ----------
   A screen, not encryption - the data stays readable in storage and backups, and Settings
   says so in as many words. The recommendation Hu delegated: 4-8 digit code, hashed with a
   salt (SHA-256 where the browser provides it); ten wrong tries earns a one-minute wait,
   ten more a ten-minute wait; the forgotten-code path is a requested unlock that opens by
   itself after UNLOCK_WAIT_MS - no account, no reset email, and stated risk: anyone alone with
   the device for that long can get in, which is the honest ceiling of an account-less lock.
   A34: this comment said "an hour" long after Hu's A9 ruling made it fifteen minutes. */
async function hashPin(pin, salt) {
  const text = salt + ':' + pin;
  try {
    if (crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return { algo: 'sha256', hash: [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('') };
    }
  } catch (err) { /* fall through */ }
  // not cryptographic, and does not pretend to be - the lock is a screen either way
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  for (let r = 0; r < 64; r++) for (let i = 0; i < text.length; i++) {
    h1 = (h1 ^ text.charCodeAt(i)) * 16777619 >>> 0;
    h2 = (h2 + text.charCodeAt(i) * (r + 1)) * 31 >>> 0;
  }
  // padded to a fixed eight each: unpadded, the join between the two halves moved with the
  // values, so different pairs could render as the same string. Not cryptographic either way,
  // but a hash whose own format is ambiguous is worse than it needs to be.
  return { algo: 'fallback', hash: hex8(h1) + hex8(h2) };
}

function hex8(n) { return n.toString(16).padStart(8, '0'); }

/* A9, Hu's ruling: fifteen minutes, not an hour, and the number of tries is yours to set.
   "it isn't encrypted. it's just to set back attempts" - so this slows someone down; it is
   not a security system and does not pretend to be. */
const UNLOCK_WAIT_MS = 15 * 60 * 1000;

function lockAttempts() {
  const n = state.settings.lockAttempts;
  return Number.isFinite(n) ? clamp(Math.round(n), 3, 50) : 10;
}

let appLocked = false;

function lockWaitMs(lock) {
  if (!lock.lockedUntil) return 0;
  return Math.max(0, new Date(lock.lockedUntil).getTime() - Date.now());
}

async function setPasscode(pin) {
  const salt = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  const h = await hashPin(pin, salt);
  state.settings.lock = { salt, hash: h.hash, algo: h.algo, failures: 0, tier: 0, lockedUntil: null, requestAt: null };
  save();
}

async function tryUnlock(pin) {
  const lock = state.settings.lock;
  if (!lock) return { ok: true };
  if (lockWaitMs(lock) > 0) return { ok: false, wait: lockWaitMs(lock) };
  const h = await hashPin(pin, lock.salt);
  if (h.hash === lock.hash) {
    lock.failures = 0; lock.tier = 0; lock.lockedUntil = null; lock.requestAt = null;
    save();
    return { ok: true };
  }
  lock.failures++;
  if (lock.failures >= lockAttempts()) {
    lock.tier = Math.min(lock.tier + 1, 2);
    lock.lockedUntil = new Date(Date.now() + (lock.tier === 1 ? 60000 : 600000)).toISOString();
    lock.failures = 0;
  }
  save();
  return { ok: false, wait: lockWaitMs(lock), left: lockAttempts() - lock.failures };
}

function requestUnlock() {
  const lock = state.settings.lock;
  if (!lock) return;
  if (!lock.requestAt) { lock.requestAt = new Date().toISOString(); save(); return { waitMs: UNLOCK_WAIT_MS }; }
  const left = new Date(lock.requestAt).getTime() + UNLOCK_WAIT_MS - Date.now();
  if (left <= 0) { state.settings.lock = null; save(); return { unlocked: true }; }
  return { waitMs: left };
}

const COVERABLE = [
  'app-header', 'app-main', 'device-recovered', 'alert-hint', 'hand-bar', 'error-dot', 'storage-fail-banner', 'toast',
  'menu', 'info-pop', 'filter-panel', 'place-pop', 'tally-value-pop',
  'modal-overlay', 'confirm-overlay', 'wt-overlay'
];

function syncCoverInert() {
  const covered = appLocked;
  for (const id of COVERABLE) {
    const el = $(id);
    if (!el || !el.setAttribute) continue;
    if (covered) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }
}

function showLock() {
  appLocked = true;
  window.closeRecordSheet?.();
  document.getElementById('people-panel')?.close();
  document.getElementById('timing-dialog')?.cancelTiming?.();
  document.body.classList.add('app-locked');
  $('lock-screen').hidden = false;
  syncCoverInert();
  $('lock-pin').value = '';
  renderLockMsg('');
  setTimeout(() => { try { $('lock-pin').focus(); } catch (err) { } }, 50);
}

function hideLock() {
  appLocked = false;
  queueMicrotask(() => window.dispatchEvent(new Event("jabbity:unlocked")));
  document.body.classList.remove('app-locked');
  $('lock-screen').hidden = true;
  syncCoverInert();
}

function renderLockMsg(msg) {
  $('lock-msg').textContent = msg;
  const lock = state.settings.lock;
  if (lock && lock.requestAt) {
    const left = new Date(lock.requestAt).getTime() + UNLOCK_WAIT_MS - Date.now();
    $('lock-forgot').textContent = left <= 0 ? 'Unlock now' : 'Unlock requested \u2014 opens in ' + Math.ceil(left / 60000) + ' min';
  } else {
    $('lock-forgot').textContent = 'Forgotten the code?';
  }
}

/* ---------- Set 6 wiring ---------- */
$('lock-go').addEventListener('click', async () => {
  const res = await tryUnlock($('lock-pin').value);
  $('lock-pin').value = '';
  if (res.ok) { hideLock(); return; }
  if (res.wait > 0) renderLockMsg('Locked \u2014 try again in ' + Math.ceil(res.wait / 60000) + ' min');
  else renderLockMsg('Not it \u2014 ' + res.left + ' tries before a wait');
});

$('lock-pin').addEventListener('keydown', evt => { if (evt.key === 'Enter') $('lock-go').click(); });

$('lock-forgot').addEventListener('click', () => {
  const res = requestUnlock();
  if (!res) return;
  if (res.unlocked) { hideLock(); toast('Passcode removed \u2014 set a new one in Settings'); renderSettings(); return; }
  renderLockMsg('Unlock requested. It opens by itself in ' + Math.ceil(res.waitMs / 60000) + ' minutes \u2014 or enter the code any time.');
});

async function promptPin(title) {
  /* A48: this wrote the title into the confirm modal's text and then never showed that modal,
     using window.prompt instead - so the modal carried a stale question until something else
     opened it. Only the prompt was ever doing the work. */
  return window.prompt ? window.prompt(title) : null;
}

$('pc-set').addEventListener('click', async () => {
  const current = state.settings.lock;
  if (current) {
    const check2 = await promptPin('Enter the current passcode first');
    if (check2 === null) return;
    const ok = await tryUnlock(check2);
    if (!ok.ok) {
      /* S19: during a lockout the code may be RIGHT - the wait is the reason, and the toast
         must not accuse the user of misremembering */
      toast(ok.wait ? 'Locked \u2014 try again in ' + Math.ceil(ok.wait / 60000) + ' min'
                    : 'That is not the current code');
      return;
    }
  }
  const pin = await promptPin('New passcode \u2014 4 to 8 digits');
  if (pin === null) return;
  if (!/^\d{4,8}$/.test(pin)) { toast('Use 4 to 8 digits'); return; }
  await setPasscode(pin);
  renderSettings();
  toast('Passcode set \u2014 it will be asked when the app opens');
});

$('pc-remove').addEventListener('click', async () => {
  const check2 = await promptPin('Enter the passcode to remove it');
  if (check2 === null) return;
  const ok = await tryUnlock(check2);
  if (!ok.ok) { toast('That is not the code'); return; }
  state.settings.lock = null;
  save(); renderSettings();
  toast('Passcode removed');
});

/* A34: the Privacy page used to STATE the unlock wait in prose - "opens after one hour" - while
   the code enforced fifteen minutes, which is Hu's own A9 ruling recorded in the comment three
   lines above UNLOCK_WAIT_MS. Prose and constant drifted because nothing tied them together.
   The sentence is derived from the constant now, so the page cannot be wrong about it again. */
$('lock-wait').textContent = Math.round(UNLOCK_WAIT_MS / 60000) + ' minutes';
