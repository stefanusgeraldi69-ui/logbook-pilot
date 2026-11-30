// Durations are stored as integer minutes everywhere in the app.

const pad2 = (n) => String(n).padStart(2, '0');

/** Parse user input "1:30", "01:15", "1.5", "1,5", "0.6", "2" into minutes. */
export function parseDuration(input) {
  const s = String(input ?? '').trim();
  if (!s) return null;
  const hm = s.match(/^(\d+):(\d{1,2})$/);
  if (hm) {
    const m = Number(hm[2]);
    if (m > 59) return null;
    return Number(hm[1]) * 60 + m;
  }
  const dec = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(dec) && !/^\.\d+$/.test(dec)) return null;
  return Math.round(Number(dec) * 60);
}

/** Parse Stage Database time text "HH.MM" (e.g. "01.30" = 1h30m) into minutes. */
export function parseStageTime(text) {
  const m = String(text ?? '').trim().match(/^(\d+)[.:](\d{2})$/);
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 75 -> "01:15" (office report). */
export function formatHHMM(min) {
  const total = Math.max(0, Math.round(min || 0));
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

/** 65 -> "1:05". */
export function formatHM(min) {
  const total = Math.max(0, Math.round(min || 0));
  return `${Math.floor(total / 60)}:${pad2(total % 60)}`;
}

/** Minutes -> tenths of an hour, rounded half up (6 minutes = 0.1 h). */
export function toTenths(min) {
  return Math.floor((min || 0) / 6 + 0.5);
}

/** 11 -> "1.1". */
export function formatTenths(t) {
  const v = Math.max(0, Math.round(t || 0));
  return `${Math.floor(v / 10)}.${v % 10}`;
}

/** Block time between "HH:MM" strings; wraps past midnight. */
export function durationFromTimes(dep, arr) {
  const re = /^(\d{1,2}):(\d{2})$/;
  const a = String(dep ?? '').match(re);
  const b = String(arr ?? '').match(re);
  if (!a || !b) return null;
  const start = Number(a[1]) * 60 + Number(a[2]);
  const end = Number(b[1]) * 60 + Number(b[2]);
  return (end - start + 1440) % 1440;
}

/** Typed 24-hour clock time to "HH:MM": "830", "0830", "8:30", "08.30" -> "08:30". Invalid -> null, empty -> "". */
export function normalizeClock(input) {
  const s = String(input ?? '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{1,2})[:.](\d{2})$/) || s.match(/^(\d{1,2})(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh > 23 || mm > 59) return null;
  return `${pad2(hh)}:${pad2(mm)}`;
}
