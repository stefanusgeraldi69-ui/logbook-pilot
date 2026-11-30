import { test, eq, ok } from './harness.js';
import { mk } from './fixtures.js';
import { isSolo, soloText, logbookRemark, personLabel, validateEntry, computeColumns } from '../app/js/entry.js';
import { normalizeClock } from '../app/js/time.js';
import { buildPersonalPages } from '../app/js/report-personal.js';
import { renderPersonalPdf } from '../app/js/pdf-personal.js';

const STAGES = [
  { code: 'BS1', kind: 'flight', durationMin: 30, name: 'CIRCUIT EXERCISE', typeTraining: 'Solo Flight' },
  { code: 'BS4', kind: 'flight', durationMin: 60, name: 'CIRCUIT EXERCISE', typeTraining: 'Solo Supervise Flight' },
  { code: 'BS8', kind: 'flight', durationMin: 60, name: 'VISUAL AREA EXERCISE', typeTraining: 'Solo Flight' },
  { code: 'FS4', kind: 'flight', durationMin: 120, name: 'NAVIGATION CROSS COUNTRY', typeTraining: 'Solo Flight' },
  { code: 'ES1', kind: 'flight', durationMin: 60, name: 'NIGHT FLIGHT TRAINING', typeTraining: 'Solo Supervised Night Flight' },
  { code: 'AS3', kind: 'flight', durationMin: 60, name: 'CIRCUIT EXERCISE', typeTraining: 'Dual Flight' },
];

test('solo = PIC on an aircraft with no 2nd pilot', () => {
  ok(isSolo(mk({ role: 'pic', student: '' })));
  ok(isSolo(mk({ role: 'pic', student: '  ' })));
  ok(!isSolo(mk({ role: 'pic', student: 'BUDI' })), 'mutual');
  ok(!isSolo(mk({ role: 'instructor', student: '' })));
  ok(!isSolo(mk({ role: 'pic', kind: 'sim', student: '' })));
});

test('solo text from Type Training and stage name', () => {
  const t = (stage) => soloText(mk({ role: 'pic', stage }), STAGES);
  eq(t('BS1'), 'SOLO FLIGHT CIRCUIT');
  eq(t('BS4'), 'SOLO SUPERVISED FLIGHT CIRCUIT');
  eq(t('BS8'), 'SOLO FLIGHT VISUAL AREA');
  eq(t('FS4'), 'SOLO FLIGHT CROSS COUNTRY');
  eq(t('ES1'), 'SOLO SUPERVISED NIGHT FLIGHT');
  eq(t('AS3'), 'SOLO FLIGHT CIRCUIT');
  eq(t(''), 'SOLO FLIGHT');
  eq(t('ZZ9'), 'SOLO FLIGHT');
});

test('solo and mutual go in the PIC column', () => {
  eq(computeColumns(mk({ role: 'pic', student: '', durationMin: 30 })).pic, 30);
  eq(computeColumns(mk({ role: 'pic', student: 'BUDI', durationMin: 60 })).pic, 60);
});

test('personal logbook remarks: solo text or the other pilot, then own remarks', () => {
  eq(logbookRemark(mk({ role: 'pic', stage: 'FS4', remarks: 'WIRR-WICA' }), STAGES), 'SOLO FLIGHT CROSS COUNTRY · WIRR-WICA');
  eq(logbookRemark(mk({ role: 'student', student: 'CAPT. ANDI' }), STAGES), 'CAPT. ANDI');
  eq(logbookRemark(mk({ role: 'copilot', student: 'CAPT. RINA' }), STAGES), 'CAPT. RINA');
  eq(logbookRemark(mk({ role: 'pic', student: 'BUDI' }), STAGES), 'BUDI');
  eq(logbookRemark(mk({ role: 'instructor', student: 'TAR. X', remarks: 'ok' }), STAGES), 'ok');
});

test('name field label follows the role', () => {
  eq(personLabel('instructor'), 'Student / 2nd pilot');
  eq(personLabel('student'), 'Instructor name');
  eq(personLabel('copilot'), 'PIC name');
  ok(personLabel('pic').includes('solo'));
});

test('personal pdf prints the solo text', () => {
  const es = [mk({ role: 'pic', stage: 'BS1', durationMin: 30 })];
  const doc = renderPersonalPdf(buildPersonalPages(es, { asOf: '', values: {} }, {}, 'hhmm'), { mode: 'hhmm', stages: STAGES }, window.jspdf.jsPDF);
  ok(doc.output().includes('SOLO FLIGHT CIRCUIT'));
});

test('UTC clock input: 24-hour HH:MM', () => {
  eq(normalizeClock('0130'), '01:30');
  eq(normalizeClock('130'), '01:30');
  eq(normalizeClock('1:30'), '01:30');
  eq(normalizeClock('23.59'), '23:59');
  eq(normalizeClock(''), '');
  eq(normalizeClock('2400'), null);
  eq(normalizeClock('12:60'), null);
  eq(normalizeClock('abc'), null);
  eq(validateEntry(mk({ durationMin: 60, depTime: '25:00', arrTime: '01:00' })), ['Departure time must be 24-hour UTC, e.g. 01:30']);
  eq(validateEntry(mk({ durationMin: 60, depTime: '23:30', arrTime: '00:30' })), []);
});
