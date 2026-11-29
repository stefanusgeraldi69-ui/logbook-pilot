import { rowValues, sumColumns, openingValues } from './totals.js';

/** Logbook order: date, then departure time, then creation time. */
export function sortEntries(entries) {
  return [...(entries || [])].sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
    || String(a.depTime || '').localeCompare(String(b.depTime || ''))
    || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

const inPeriod = (date, period) =>
  (!period?.from || date >= period.from) && (!period?.to || date <= period.to);

/**
 * Pages of the personal logbook. Each page: rows, pageTotal, amountForward, totalToDate,
 * all in display units for `mode` so that the printed numbers add up.
 */
export function buildPersonalPages(entries, opening, period, mode, rowsPerPage = 16) {
  const sorted = sortEntries(entries);
  const before = period?.from ? sorted.filter((e) => e.date < period.from) : [];
  const selected = sorted.filter((e) => inPeriod(e.date, period));

  let forward = sumColumns([openingValues(opening, mode), ...before.map((e) => rowValues(e, mode))]);
  const rows = selected.map((entry) => ({ entry, values: rowValues(entry, mode) }));
  const chunks = [];
  for (let i = 0; i < rows.length; i += rowsPerPage) chunks.push(rows.slice(i, i + rowsPerPage));
  if (chunks.length === 0) chunks.push([]);

  return chunks.map((chunk) => {
    const pageTotal = sumColumns(chunk.map((r) => r.values));
    const amountForward = forward;
    const totalToDate = sumColumns([amountForward, pageTotal]);
    forward = totalToDate;
    return { rows: chunk, pageTotal, amountForward, totalToDate };
  });
}

/** Split a time value into the book's two sub-cells: hours | minutes or hours | tenths. */
export function splitCell(value, mode, { blankZero = false } = {}) {
  const v = Math.round(Number(value) || 0);
  if (v === 0 && blankZero) return ['', ''];
  if (mode === 'decimal') return [String(Math.floor(v / 10)), String(v % 10)];
  return [String(Math.floor(v / 60)), String(v % 60).padStart(2, '0')];
}
