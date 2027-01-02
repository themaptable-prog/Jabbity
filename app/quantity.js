/* A quantity belongs to one real observation. Group and marker values are
   suggestions for the next record. A legacy count of 1 is never a quantity. */
'use strict';
function quantityValue(input) {
  if (typeof input==='string') {
    const raw=input.trim();
    if (!/^(?:[0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)$/.test(raw)) return null;
    input=Number(raw.replace(',','.'));
  }
  return typeof input==='number' && Number.isFinite(input) && input>=0 && input<=Jab.limits.QUANTITY_MAX &&
    Math.round(input*Jab.limits.QUANTITY_SCALE)/Jab.limits.QUANTITY_SCALE===input ? input : null;
}
function quantityOf(g,marker) {
  const cfg=g?.quantity;
  if (!cfg || g.type==='tally') return null;
  const override=marker?.gid===g.gid && marker?.quantity && marker.quantity.unit===cfg.unit ? marker.quantity : null;
  const value=quantityValue(override?.value) ?? quantityValue(cfg.value);
  return value===null ? null : {value,unit:cfg.unit};
}
function needsQuantityPrompt(g,marker) {
  return !!g?.quantity && g.type!=='tally' && (g.quantity.mode==='ask' || !quantityOf(g,marker));
}
function quantityText(q) {
  const value=quantityValue(q?.value);
  return value!==null ? String(value)+(q.unit?' '+q.unit:'') : 'Not recorded';
}

// Only an observed amount may enter the totals. Legacy Series, Circuit and
// Countdown records have amount:1 as a record count, never as a measurement.
// Preserve an explicit Tally unit after moving a record or deleting a group.
function recordedQuantity(v, g) {
  if (!v) return null;
  if (g?.type !== 'tally' && v.quantity) {
    const value = quantityValue(v.quantity.value);
    if (value !== null) return {value, unit:v.quantity.unit};
  }
  if ((g?.type === 'tally' || v.unit) && Number.isFinite(v.amount)) {
    return {value:v.amount, unit:v.unit || tallyUnit(g)};
  }
  return null;
}

function amountUnit(v, g) {
  // A folded row may exceed the maximum amount for an individual record.
  // Empty string is the comparison key for a number without a unit.
  if (v?.taps) return v.unit;
  const q=recordedQuantity(v,g);
  return q ? q.unit ?? '' : null;
}

// Fixed precision arithmetic avoids rounding each addition. At the log
// limits, even 60 groups × 10,000 records × 1,000,000 fits as scaled integers.
const amountTicks = value => Math.round(value * Jab.limits.QUANTITY_SCALE);
