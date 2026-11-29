import { parseDuration } from '../time.js';
import { fmtDuration } from './format.js';

/** Minutes → [hours, minutes] strings for the two-box duration input; empty for zero. */
export function splitHM(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  if (!m) return ['', ''];
  return [String(Math.floor(m / 60)), String(m % 60).padStart(2, '0')];
}

/** Two-box duration input → minutes; empty boxes count as 0; null when unreadable. */
export function joinHM(hours, minutes) {
  const h = String(hours ?? '').trim();
  const m = String(minutes ?? '').trim();
  if ((h && !/^\d+$/.test(h)) || (m && !/^\d+$/.test(m))) return null;
  const mm = Number(m || 0);
  if (mm > 59) return null;
  return Number(h || 0) * 60 + mm;
}

/**
 * Minutes for a duration field on save. Stored minutes stay the truth: when the text is
 * still exactly what we displayed for them, keep them (decimal display rounds to 6 minutes).
 * Returns 0 for empty text and null for unreadable text.
 */
export function resolveDuration(text, originalMin, mode) {
  const raw = String(text ?? '').trim();
  if (!raw) return 0;
  if (originalMin && raw === fmtDuration(originalMin, mode)) return originalMin;
  return parseDuration(raw);
}
