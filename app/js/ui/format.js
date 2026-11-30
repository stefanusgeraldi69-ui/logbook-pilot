import { formatHM, formatTenths, toTenths } from '../time.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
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

/** Minutes flown (aircraft) and in the simulator for each day of a month: [{day, flight, sim}]. */
export function dailyMinutes(entries, yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const out = Array.from({ length: days }, (_, i) => ({ day: i + 1, flight: 0, sim: 0 }));
  for (const e of entries || []) {
    if (!String(e.date).startsWith(`${yearMonth}-`)) continue;
    const d = Number(String(e.date).slice(8, 10));
    if (!out[d - 1]) continue;
    const min = Number(e.durationMin) || 0;
    if (e.kind === 'sim') out[d - 1].sim += min; else out[d - 1].flight += min;
  }
  return out;
}
