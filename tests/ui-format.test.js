import { test, eq } from './harness.js';
import { fmtDuration, splitTotal, dayHeading, monthLabel, yearMonthOf } from '../app/js/ui/format.js';

test('fmtDuration ikut format pengaturan', () => {
  eq(fmtDuration(65, 'decimal'), '1.1'); eq(fmtDuration(65, 'hhmm'), '1:05'); eq(fmtDuration(0, 'hhmm'), '0:00');
});

test('splitTotal untuk sel jam beranda', () => {
  eq(splitTotal(30990, 'decimal'), ['516', '5']); eq(splitTotal(30990, 'hhmm'), ['516', '30']);
});

test('label tanggal dan bulan Indonesia', () => {
  eq(dayHeading('2026-11-28'), 'Sabtu, 28 November 2026');
  eq(monthLabel('2026-02'), 'Februari 2026');
  eq(yearMonthOf(new Date(2026, 10, 29)), '2026-11');
});
