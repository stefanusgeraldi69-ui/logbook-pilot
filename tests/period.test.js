import { test, eq } from './harness.js';
import { periodFor } from '../app/js/ui/period.js';

const today = new Date(2026, 10, 29);

test('periode bulan ini dan bulan tertentu', () => {
  eq(periodFor('this-month', {}, today), { period: { from: '2026-11-01', to: '2026-11-31' }, yearMonth: '2026-11', suffix: '2026-11' });
  eq(periodFor('month', { month: '2024-02' }, today), { period: { from: '2024-02-01', to: '2024-02-31' }, yearMonth: '2024-02', suffix: '2024-02' });
});

test('rentang dan semua', () => {
  eq(periodFor('range', { from: '2024-01-01', to: '2024-03-31' }, today), { period: { from: '2024-01-01', to: '2024-03-31' }, yearMonth: null, suffix: '2024-01-01_2024-03-31' });
  eq(periodFor('all', {}, today), { period: {}, yearMonth: null, suffix: 'semua' });
});
