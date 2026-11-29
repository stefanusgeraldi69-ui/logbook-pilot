import { yearMonthOf } from './format.js';

const monthRange = (ym) => ({ from: `${ym}-01`, to: `${ym}-31` });

/**
 * Recap period from the picker choice.
 * choice: 'this-month' | 'month' | 'range' | 'all'; opts: {month, from, to}.
 */
export function periodFor(choice, opts = {}, today = new Date()) {
  if (choice === 'this-month') {
    const ym = yearMonthOf(today);
    return { period: monthRange(ym), yearMonth: ym, suffix: ym };
  }
  if (choice === 'month') {
    const ym = opts.month || yearMonthOf(today);
    return { period: monthRange(ym), yearMonth: ym, suffix: ym };
  }
  if (choice === 'range') {
    const { from, to } = opts;
    return { period: { from, to }, yearMonth: null, suffix: `${from}_${to}` };
  }
  return { period: {}, yearMonth: null, suffix: 'semua' };
}
