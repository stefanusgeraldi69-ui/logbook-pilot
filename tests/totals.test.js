import { test, eq } from './harness.js';
import { mk } from './fixtures.js';
import { rowValues, sumColumns, openingValues, summarize } from '../app/js/totals.js';

test('pembulatan desimal per baris, total = jumlah baris', () => {
  const e = (m) => mk({ durationMin: m });
  const rows = [e(65), e(65), e(65)].map((x) => rowValues(x, 'decimal'));
  eq(rows[0].se, 11); eq(sumColumns(rows).se, 33);
  eq(sumColumns([e(65), e(65), e(65)].map((x) => rowValues(x, 'hhmm'))).se, 195);
});

test('saldo awal dalam menit dikonversi persis ke desimal', () => {
  eq(openingValues({ asOf: '2024-10-01', values: { se: 30024, toDay: 621 } }, 'decimal').se, 5004);
  eq(openingValues({ asOf: '2024-10-01', values: { se: 30024, toDay: 621 } }, 'decimal').toDay, 621);
});

test('summarize: total termasuk saldo awal, month hanya bulan itu', () => {
  const e1 = mk({ date: '2026-11-02', durationMin: 60 });
  const e2 = { ...e1, id: 'b', date: '2026-10-30' };
  const s = summarize([e1, e2], { asOf: '', values: { totalDuration: 600 } }, '2026-11');
  eq(s.total.totalDuration, 720); eq(s.month.totalDuration, 60);
});
