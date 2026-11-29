import { COLUMN_KEYS, TIME_KEYS, zeroColumns } from './columns.js';
import { computeColumns } from './entry.js';
import { toTenths } from './time.js';

const TIME = new Set(TIME_KEYS);

function toMode(columns, mode) {
  if (mode !== 'decimal') return columns;
  const out = { ...columns };
  for (const k of TIME_KEYS) out[k] = toTenths(out[k]);
  return out;
}

/** Column values for one entry in display units: minutes ('hhmm') or tenths of an hour ('decimal'). */
export function rowValues(entry, mode) {
  return toMode(computeColumns(entry), mode);
}

export function sumColumns(list) {
  const total = zeroColumns();
  for (const cols of list || []) {
    for (const k of COLUMN_KEYS) total[k] += Number(cols?.[k]) || 0;
  }
  return total;
}

/** Opening balance (stored in minutes / counts) in display units. */
export function openingValues(opening, mode) {
  const base = zeroColumns();
  const values = opening?.values || {};
  for (const k of COLUMN_KEYS) base[k] = Number(values[k]) || 0;
  return toMode(base, mode);
}

/**
 * Home screen numbers in display units (minutes for 'hhmm', tenths for 'decimal'):
 * all-time total (with opening balance) and one month. Decimal sums rounded rows, like the PDF.
 */
export function summarize(entries, opening, yearMonth, mode = 'hhmm') {
  const all = (entries || []).map((e) => rowValues(e, mode));
  const month = (entries || []).filter((e) => String(e.date).startsWith(yearMonth)).map((e) => rowValues(e, mode));
  return {
    total: sumColumns([openingValues(opening, mode), ...all]),
    month: sumColumns(month),
  };
}

export const isTimeKey = (k) => TIME.has(k);
