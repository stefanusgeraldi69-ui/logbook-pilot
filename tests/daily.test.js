import { test, eq } from './harness.js';
import { mk } from './fixtures.js';
import { dailyMinutes } from '../app/js/ui/format.js';

test('jam per hari dalam satu bulan: terbang dan sim terpisah', () => {
  const es = [
    mk({ date: '2026-11-03', durationMin: 60 }),
    mk({ date: '2026-11-03', durationMin: 75 }),
    mk({ date: '2026-11-03', kind: 'sim', reg: '', device: 'X', durationMin: 60 }),
    mk({ date: '2026-11-30', durationMin: 30 }),
    mk({ date: '2026-10-31', durationMin: 90 }),
  ];
  const days = dailyMinutes(es, '2026-11');
  eq(days.length, 30);
  eq(days[2], { day: 3, flight: 135, sim: 60 });
  eq(days[29], { day: 30, flight: 30, sim: 0 });
  eq(days[0], { day: 1, flight: 0, sim: 0 });
  eq(dailyMinutes([], '2024-02').length, 29);
});
