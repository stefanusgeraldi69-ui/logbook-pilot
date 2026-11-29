import { test, eq } from './harness.js';
import { normalizeReg } from '../app/js/entry.js';
import { splitHM, joinHM } from '../app/js/ui/duration-field.js';

test('registrasi: 3 huruf → PK-XXX, PKXXX → PK-XXX', () => {
  eq(normalizeReg('arb'), 'PK-ARB');
  eq(normalizeReg(' aec '), 'PK-AEC');
  eq(normalizeReg('pkarb'), 'PK-ARB');
  eq(normalizeReg('PK-ARB'), 'PK-ARB');
  eq(normalizeReg('pk arb'), 'PK-ARB');
  eq(normalizeReg(''), '');
  eq(normalizeReg('N123AB'), 'N123AB');
  eq(normalizeReg('ab'), 'AB');
});

test('durasi jam + menit', () => {
  eq(splitHM(75), ['1', '15']);
  eq(splitHM(0), ['', '']);
  eq(splitHM(600), ['10', '00']);
  eq(joinHM('1', '15'), 75);
  eq(joinHM('', '30'), 30);
  eq(joinHM('2', ''), 120);
  eq(joinHM('', ''), 0);
  eq(joinHM('1', '75'), null);
  eq(joinHM('x', '1'), null);
});
