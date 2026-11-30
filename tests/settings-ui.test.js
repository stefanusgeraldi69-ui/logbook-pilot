import { test, eq } from './harness.js';
import { openingFromInputs, openingToInputs } from '../app/js/ui/opening.js';

test('saldo awal: input desimal/jam:menit jadi menit, hitungan jadi angka', () => {
  const r = openingFromInputs({ pic: '269.5', instructor: '139:36', toDay: '621', se: '', me: 'abc' });
  eq(r.values, { pic: 16170, instructor: 8376, toDay: 621 });
  eq(r.errors, ['ME is not valid: "abc"']);
});

test('saldo awal ditampilkan sesuai format', () => {
  eq(openingToInputs({ pic: 16170, toDay: 621 }, 'decimal').pic, '269.5');
  eq(openingToInputs({ pic: 16170, toDay: 621 }, 'hhmm').pic, '269:30');
  eq(openingToInputs({ pic: 16170, toDay: 621 }, 'hhmm').toDay, '621');
  eq(openingToInputs({}, 'hhmm').se, '');
});
