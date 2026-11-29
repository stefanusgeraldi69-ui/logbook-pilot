import { parseDuration } from '../time.js';
import { fmtDuration } from './format.js';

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
