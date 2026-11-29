import { formatHM, formatTenths, toTenths } from '../time.js';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const pad2 = (n) => String(n).padStart(2, '0');

/** Duration in the user's chosen format: "1.1" (decimal) or "1:05" (hhmm). */
export function fmtDuration(min, mode) {
  return mode === 'decimal' ? formatTenths(toTenths(min)) : formatHM(min);
}

/** Total for the split hour cell: [hours, tenths] or [hours, minutes]. */
export function splitTotal(min, mode) {
  if (mode === 'decimal') {
    const t = toTenths(min);
    return [String(Math.floor(t / 10)), String(t % 10)];
  }
  const m = Math.max(0, Math.round(min || 0));
  return [String(Math.floor(m / 60)), pad2(m % 60)];
}

export function dayHeading(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${DAYS[date.getDay()]}, ${d} ${MONTHS[m - 1]} ${y}`;
}

export function monthLabel(yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function yearMonthOf(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function isoDateOf(date = new Date()) {
  return `${yearMonthOf(date)}-${pad2(date.getDate())}`;
}
