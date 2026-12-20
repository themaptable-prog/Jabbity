/* ---------- THE COVERS ----------
   The two things that can be put over the whole app: the passcode lock and the privacy screen.
   The passcode half is the substance - hashing a PIN, counting failed tries, the fifteen-minute
   wait, requesting an unlock and answering it - and the privacy screen is three lines. They are
   one module for one reason, and it is written on syncCoverInert below: it is ONE WRITER of
   `inert` because with a writer each, raising one cover and lowering the other would clear the
   inert the first still needs, leaving the app MORE reachable behind a cover than with none.

   TWO CALLERS OF A ONE-WRITER INVARIANT MUST NOT LIVE IN DIFFERENT FILES. app.js filed
   applyPrivacyCover under its own banner, IDEA-63, three lines away from showLock - and by that
   banner it is a separate feature. It is not: it is the other half of the reason syncCoverInert
   is a function at all.

   A LEAF THAT REACHES OUT TO NOTHING IN THE SHELL. `clamp` from base, `$` from dom, `save` and
   `state` from the store, and nothing else. anyOverlayOpen, the one caller this paragraph used
   to name, went with the keyboard system in 2.189.0.

   THE COVERABLE LIST IS NAMED, NOT WALKED, and app.js says why where it stands: walking
   body.children would inert whatever a later change happened to put there, including a cover.
   Naming them means a new top-level surface has to be added here on purpose, and a golden row
   asks the markup whether one has appeared that nobody added. */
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

/* THE ONE PLACE THE COVERS' INERT IS WRITTEN. The app already knows this fault and wrote the
   reason down for the ladder drawer: a panel hidden to the eye but left in the tab order
   "walked into controls nobody could see". The lock screen and the privacy cover did exactly
   that - a screen reader read straight through a screen put up to stop anyone reading.

   ONE WRITER, not two, and that is the whole reason this is a function rather than two lines
   in showLock and applyPrivacyCover: with a writer each, raising one cover and lowering the
   other would clear the inert the first still needs, leaving the app MORE reachable behind a
   cover than it is with none. It asks both states and writes once.

   The covers themselves stay live: a lock screen nobody can tab into cannot be answered.

   THE LIST IS NAMED, not walked. Walking body.children would be shorter and would go stale
   silently in the other direction - it would also inert whatever a later change happened to put
   there, including a cover. Naming them means a new top-level surface has to be added here, and
   a row asks the markup whether one has appeared that nobody added. The header and main carry
   ids for this: the app cannot cover what it cannot address. */
const COVERABLE = [
  'app-header', 'app-main', 'device-recovered', 'hand-bar', 'error-dot', 'storage-fail-banner', 'toast',
  'menu', 'info-pop', 'filter-panel', 'place-pop', 'tally-value-pop',
  'modal-overlay', 'confirm-overlay', 'wt-overlay'
];

function syncCoverInert() {
  const covered = appLocked || !$('privacy-cover').hidden;
  for (const id of COVERABLE) {
    const el = $(id);
    if (!el || !el.setAttribute) continue;
    if (covered) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }
}

function showLock() {
  appLocked = true;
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

/* ---------- IDEA-63: the privacy screen ---------- */
function applyPrivacyCover(coverOn) {
  $('privacy-cover').hidden = !coverOn;
  syncCoverInert();
}

/* ---------- THE COVERS' OWN WIRING ----------
   C6 moved the covers and left every listener that drives them in the shell, which made this half
   a module: app.js still owned the button that answers the lock and the events that raise the
   privacy screen. Writing the same criticism into app/backup.js an hour later is what made it
   obvious, so it is fixed here rather than noted.

   promptPin CAME WITH THEM. It is called from exactly three places, all of them in this file -
   setting a passcode, confirming the current one, and removing it - so a "generic" pin prompt
   living in the shell was generic in name only.

   THE WINDOW EVENTS ARE THE POINT OF THE PRIVACY SCREEN, not decoration on it: blur raises the
   cover, focus lowers it, and visibilitychange handles the case where the tab is hidden without
   losing focus. Splitting those three across two files would leave the cover raised by one file
   and lowered by another.

   IT REACHES renderSettings AND toast, and those stay in the shell for the ladder's reason:
   repainting everything and saying something are the shell's jobs, not a feature's.

   THE lock-wait SENTENCE IS DERIVED, and app.js's comment says why: the page once claimed an hour
   while the code enforced fifteen minutes, because prose and constant had nothing tying them
   together. It runs earlier now - covers.js loads before app.js - which is fine for setting a
   label, and it now sits beside the constant it is derived from. */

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

$('pv-screen').addEventListener('change', () => {
  state.settings.privacyScreen = $('pv-screen').checked;
  save();
});

document.addEventListener('visibilitychange', () => {
  if (!state.settings.privacyScreen) return;
  applyPrivacyCover(document.visibilityState === 'hidden');
});

window.addEventListener('blur', () => { if (state.settings.privacyScreen) applyPrivacyCover(true); });

window.addEventListener('focus', () => applyPrivacyCover(false));

/* A34: the Privacy page used to STATE the unlock wait in prose - "opens after one hour" - while
   the code enforced fifteen minutes, which is Hu's own A9 ruling recorded in the comment three
   lines above UNLOCK_WAIT_MS. Prose and constant drifted because nothing tied them together.
   The sentence is derived from the constant now, so the page cannot be wrong about it again. */
$('lock-wait').textContent = Math.round(UNLOCK_WAIT_MS / 60000) + ' minutes';
