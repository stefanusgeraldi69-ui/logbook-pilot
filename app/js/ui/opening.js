import { COLUMN_KEYS, COLUMN_LABELS, COUNT_KEYS } from '../columns.js';
import { formatHM, formatTenths, toTenths } from '../time.js';
import { resolveDuration } from './duration-field.js';

const COUNTS = new Set(COUNT_KEYS);

/**
 * Opening balance typed by the user -> stored values (minutes / counts) + error messages.
 * Fields whose text still shows the previous value keep that exact value.
 */
export function openingFromInputs(texts, previous = {}, mode = 'hhmm') {
  const values = {};
  const errors = [];
  for (const k of COLUMN_KEYS) {
    const raw = String(texts?.[k] ?? '').trim();
    if (!raw) continue;
    const v = COUNTS.has(k) ? (/^\d+$/.test(raw) ? Number(raw) : null) : resolveDuration(raw, previous?.[k], mode);
    if (v == null) errors.push(`${COLUMN_LABELS[k]} is not valid: "${raw}"`);
    else if (v > 0) values[k] = v;
  }
  return { values, errors };
}

/** Stored opening values -> text for the inputs, in the chosen time format. */
export function openingToInputs(values, mode) {
  const out = {};
  for (const k of COLUMN_KEYS) {
    const v = values?.[k];
    if (!v) { out[k] = ''; continue; }
    if (COUNTS.has(k)) out[k] = String(v);
    else out[k] = mode === 'decimal' ? formatTenths(toTenths(v)) : formatHM(v);
  }
  return out;
}
