/* The registry, and the only file that knows how to APPLY a declaration.

   A record file says what a field is. This says what that means. Keeping the two apart is what lets
   a declaration be read and edited by someone who does not want to read a sanitiser — and what stops
   the same clamp being written out by hand in six places, each slightly differently.

   THE CONTRACT. Jab.clean(name, raw) returns a NEW object built only from declared fields. Anything
   the input carries that is not declared is dropped, silently and on purpose: that is how a stored
   record stops accumulating fields nobody meant to keep. A field that fails its constraint takes its
   default; a required field that fails makes the whole record invalid, and clean returns null. */
'use strict';
var Jab = Jab || {};
/* EVERYTHING BELOW IS INSIDE A CLOSURE, and it has to be. These are classic scripts, not modules:
   a top-level `const` in one shares the global lexical scope with every other script on the page,
   so `const clamp` here collided with app.js's own and app.js failed to parse at line 1 - the whole
   app, dead, from a helper name. Only Jab escapes, and it escapes on purpose. */
(function () {
Jab.defs = Jab.defs || {};

Jab.define = function (name, spec) {
  if (Jab.defs[name]) throw new Error('lib: ' + name + ' is declared twice');
  Jab.defs[name] = spec;
  return spec;
};
Jab.def = function (name) {
  const d = Jab.defs[name];
  if (!d) throw new Error('lib: no declaration for ' + name);
  return d;
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const isIso = v => typeof v === 'string' && !isNaN(new Date(v));

/* ONE FIELD. Returns { ok, value } — ok false means the input did not satisfy the field, and the
   caller decides whether that is fatal (required) or takes the default. */
function readField(f, v, ctx) {
  const no = { ok: false, value: undefined };
  switch (f.type) {
    case 'id':
      return (typeof v === 'string' && v) ? { ok: true, value: v } : no;

    /* a pointer at another record. `of` names the kind; `known` is the set of ids that exist, which
       the caller supplies — the library cannot know what is in the store. */
    case 'ref':
      if (typeof v !== 'string' || !v) return no;
      if (f.known && !f.known.has(v)) return no;
      return { ok: true, value: v };

    case 'datetime':
      return isIso(v) ? { ok: true, value: v } : no;

    case 'bool':
      return { ok: typeof v === 'boolean', value: !!v };

    case 'intlist':
      // Never drop an invalid step. Doing so changes all subsequent snoozes.
      if (!Array.isArray(v) || !v.length || v.some(n => !Number.isSafeInteger(n) || n < f.min || n > f.max)) return no;
      return { ok: true, value: v.slice() };

    // An explicit zero is meaningful. Reject excess precision rather than
    // silently rounding, clamping, or converting an empty string to zero.
    case 'quantityValue': {
      const scale = Jab.limits.QUANTITY_SCALE;
      return Number.isFinite(v) && v >= 0 && v <= Jab.limits.QUANTITY_MAX &&
        Math.round(v * scale) / scale === v ? { ok: true, value: v } : no;
    }

    case 'int': {
      if (!Number.isFinite(v)) return no;
      const lo = Number.isFinite(f.min) ? f.min : -Infinity;
      const hi = Number.isFinite(f.max) ? f.max : Infinity;
      return { ok: true, value: clamp(Math.round(v), lo, hi) };
    }

    /* a percentage across the body, kept to two places — x and y are declared together because
       one of them being null makes both meaningless */
    case 'percent': {
      if (v === null) return { ok: true, value: null };
      if (!Number.isFinite(Number(v))) return no;
      return { ok: true, value: Math.round(clamp(Number(v), 0, 100) * 100) / 100 };
    }

    case 'text': {
      if (typeof v !== 'string') return no;
      const s = f.trim ? v.trim() : v;
      if (f.required && !s) return no;
      return { ok: true, value: f.max ? s.slice(0, f.max) : s };
    }

    /* one of a closed list. Never "unknown" — outside the list is invalid. */
    case 'enum':
      return (f.values || []).includes(v) ? { ok: true, value: v } : no;

    case 'pattern':
      return (typeof v === 'string' && f.match.test(v)) ? { ok: true, value: v } : no;

    /* another declared shape, cleaned by its own file. ABSENT IS NOT EMPTY: with no input at all
       the field takes its own declared default, so `rotation: { default: null }` means a group
       that has never had a circuit has none — rather than one built out of defaults, which is
       what a first draft of this did and which handed every series group an empty ring. */
    case 'part': {
      if (v === undefined || v === null) return no;
      /* THE CALLER'S ctx, not f.ctx - which nothing ever set, so the known id-sets never reached a
         nested part and every ref inside one validated against nothing at all. */
      const sub = Jab.clean(f.of, v, ctx);
      return sub === null ? no : { ok: true, value: sub };
    }

    /* a list of ids, capped, and validated against `known` when one is given. Deduped UNLESS the
       field asks otherwise: a style's rule list keeps a repeat, because the editor accepted it and
       silently dropping it on load would make the editor a liar. The repeat is dead either way -
       it can never win twice - and the list is where that is shown, not hidden. */
    case 'idlist': {
      if (!Array.isArray(v)) return no;
      const seen = new Set(), out = [];
      for (const x of v) {
        if (typeof x !== 'string' || !x) continue;
        if (!f.dupes && seen.has(x)) continue;
        if (f.known && !f.known.has(x)) continue;
        seen.add(x); out.push(x);
      }
      return { ok: true, value: f.max ? out.slice(0, f.max) : out };
    }

    /* a list of plain strings, each capped by itemMax. One field needs it - an "in turn" rule's
       ordered faces - and wrapping each string in a one-field part to reach `list` would put
       [{v:'#ff0000'}] in the store, which is a shape nobody would choose to read. */
    case 'textlist': {
      if (!Array.isArray(v)) return no;
      const out = [];
      for (const x of v) {
        if (typeof x !== 'string' || !x) continue;
        out.push(f.itemMax ? x.slice(0, f.itemMax) : x);
      }
      return { ok: true, value: f.max ? out.slice(0, f.max) : out };
    }

    /* A LIST OF A DECLARED SHAPE, each cleaned by its own file. Settings needs this five times over
       - zoom views, quick times, saved views, display rules, export presets are all lists of
       records - and adding it after that work starts would mean redoing whatever was built without
       it. An entry that fails its own declaration is DROPPED rather than nulled: a hole in a list
       is worse than a shorter list, because every reader would have to test for it. */
    case 'list': {
      if (!Array.isArray(v)) return no;
      const out = [];
      for (const x of v) {
        const one = Jab.clean(f.of, x, ctx);
        if (one !== null) out.push(one);
      }
      return { ok: true, value: f.max ? out.slice(0, f.max) : out };
    }

    /* CARRIED, NOT CHECKED. Only for a field that exists to be read off an older store and thrown
       away again — declaring it keeps the loader able to see it, while the type says plainly that
       the library vouches for nothing about its contents. If a legacy field is still here in a
       year, it was never legacy. */
    case 'legacy':
      return v === undefined ? no : { ok: true, value: v };

    default:
      throw new Error('lib: unknown field type ' + f.type);
  }
}

/* ONE RECORD. ctx carries what the library cannot know by itself — chiefly the id sets a ref has to
   be checked against, as { known: { group: Set, marker: Set } }. */
Jab.clean = function (name, raw, ctx) {
  const spec = Jab.def(name);
  if (!raw || typeof raw !== 'object') return spec.emptyIsNull ? null : buildDefaults(spec, ctx);
  const out = {};
  for (const key of Object.keys(spec.fields)) {
    const f = spec.fields[key];
    const known = f.of && ctx && ctx.known ? ctx.known[f.of] : null;
    const res = readField(known ? Object.assign({}, f, { known: known }) : f, raw[key], ctx);

    if (res.ok) { out[key] = res.value; continue; }
    if (f.required) return null;                 // a record without this is not a record
    if (f.optional) continue;                    // absent means absent — no key at all
    out[key] = typeof f.default === 'function' ? f.default() : f.default;
  }
  /* a part that ended up carrying nothing is nothing — this is what lets `num` and `rules` be null
     rather than an empty object nobody can tell from an unset one */
  if (spec.emptyIsNull && !Object.keys(out).length) return null;
  return out;
};

function buildDefaults(spec, ctx) {
  const out = {};
  for (const key of Object.keys(spec.fields)) {
    const f = spec.fields[key];
    if (f.optional) continue;
    if (f.required) return null;
    out[key] = typeof f.default === 'function' ? f.default() : f.default;
  }
  return out;
}

/* EVERY ASSOCIATION IN A STORE, CHECKED AT ONCE. Hu, 16: rather than each reader guessing, one
   function walks the references and returns what did not resolve, so the answer is the same
   everywhere and the app can report it with the field names in it.

   It reports; it never repairs. A validator that quietly fixed things would hide the fault that
   made them, which is how a store loses records without anybody noticing. */
Jab.validate = function (store, opts) {
  const problems = [];
  const s = store || {};
  const extra = (opts && opts.extraMarkerIds) || [];
  const gids = new Set((s.groups || []).map(g => g && g.gid).filter(Boolean));
  const mids = new Set((s.entries || []).map(e => e && e.id).filter(Boolean).concat(extra));
  const say = (kind, id, field, state, value) => problems.push({ kind, id, field, state, value });

  for (const v of s.events || []) {
    if (v.mid && !mids.has(v.mid)) say('event', v.eid, 'mid', 'not found', v.mid);
    if (v.gid && !gids.has(v.gid)) say('event', v.eid, 'gid', 'not found', v.gid);
  }
  // Responses survive deletion of the original schedule, marker or record.
  // They still belong to an existing group.
  for (const r of s.responses || []) {
    if (!gids.has(r.gid)) say('response', r.id, 'gid', 'not found', r.gid);
  }
  /* A STYLE REFERENCE IS A REFERENCE LIKE ANY OTHER, and this was the one kind the validator
     could not see - so a group naming a style that is not there drew the DEFAULT one and nothing
     anywhere said the reference was broken. Null is not a fault: it means "whatever my group
     says" for a marker and "the default" for a group, and it is the commonest value there is. */
  const sids = new Set((s.styles || []).map(x => x && x.sid).filter(Boolean));
  for (const g of s.groups || []) {
    if (g.styleId && !sids.has(g.styleId)) say('group', g.gid, 'styleId', 'not found', g.styleId);
  }
  for (const e of s.entries || []) {
    if (e.gid && !gids.has(e.gid)) say('marker', e.id, 'gid', 'not found', e.gid);
    if (e.styleId && !sids.has(e.styleId)) say('marker', e.id, 'styleId', 'not found', e.styleId);
  }
  const pins = new Map();
  for (const e of s.entries || []) {
    if (!Number.isFinite(e.pin)) continue;
    const k = (e.gid || '') + '|' + e.pin;
    if (pins.has(k)) say('marker', e.id, 'pin', 'duplicate', e.pin);
    else pins.set(k, e.id);
  }
  for (const g of s.groups || []) {
    const order = (g.rotation && g.rotation.order) || [];
    for (const id of order) if (!mids.has(id)) say('group', g.gid, 'rotation.order', 'not found', id);
    if (g.rotation?.skipId && !order.includes(g.rotation.skipId)) {
      say('group', g.gid, 'rotation.skipId', 'not found', g.rotation.skipId);
    }
  }
  return problems;
};

/* every declared field name, for a reader that wants to know what a shape carries without reading
   the file. USED BY THE CHECK HARNESS, at last, to prove app.js and the library agree: the golden
   set walks every kind and asks that each field it declares is named somewhere in app.js, and
   that every part or ref a declaration points at has a declaration of its own. That sentence sat
   here describing a guard nobody had written - which is the same shape as a comment claiming a
   control that does nothing. The first run of it found two dead fields on the rotation. */
Jab.fieldsOf = name => Object.keys(Jab.def(name).fields);
})();
