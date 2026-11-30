import { test, eq } from './harness.js';
import { mk } from './fixtures.js';
import { applyStage, computeColumns, validateEntry } from '../app/js/entry.js';

const base = mk;

test('terbang sebagai instructor: Instructor + PIC + SE + Total Duration', () => {
  const c = computeColumns(base({ kind: 'flight', role: 'instructor', durationMin: 60, hoodMin: 36, toDay: 1, ldgDay: 1 }));
  eq([c.se, c.pic, c.instructor, c.totalDuration, c.hood, c.synthetic, c.dual, c.me, c.toDay, c.ldgDay],
    [60, 60, 60, 60, 36, 0, 0, 0, 1, 1]);
});

test('sim sebagai instructor: SE + Instructor + Synthetic, tanpa PIC/Total Duration', () => {
  const c = computeColumns(base({ kind: 'sim', role: 'instructor', durationMin: 60, hoodMin: 48, device: 'RB ARCHER' }));
  eq([c.se, c.instructor, c.synthetic, c.pic, c.totalDuration, c.hood], [60, 60, 60, 0, 0, 48]);
});

test('sim sebagai student → Dual Received', () => {
  const c = computeColumns(base({ kind: 'sim', role: 'student', durationMin: 60 }));
  eq([c.dual, c.instructor, c.synthetic], [60, 0, 60]);
});

test('ME, PIC, Co-Pilot', () => {
  eq(computeColumns(base({ engine: 'ME', durationMin: 90 })).me, 90);
  eq(computeColumns(base({ role: 'pic', durationMin: 30 })).pic, 30);
  eq(computeColumns(base({ role: 'copilot', durationMin: 30 })).copilot, 30);
});

test('applyStage mengisi kind, durasi, XC/Night; tidak menyentuh TO/LDG/remarks/hood', () => {
  const e = applyStage(base({ remarks: 'x', hoodMin: 5 }), { code: 'FC1', kind: 'flight', durationMin: 360 });
  eq([e.stage, e.durationMin, e.xcMin, e.nightMin, e.toDay, e.remarks, e.hoodMin], ['FC1', 360, 360, 0, null, 'x', 5]);
  eq(applyStage(base({}), { code: 'E2', kind: 'flight', durationMin: 60 }).nightMin, 60);
  eq(applyStage(base({ role: 'pic' }), { code: 'IC5', kind: 'sim', durationMin: 60 }).role, 'instructor');
});

test('stage tidak dikenal: entri tetap dihitung dan applyStage(undefined) tidak mengubah apa-apa', () => {
  const e = base({ stage: 'ZZ9', durationMin: 60 });
  eq(computeColumns(e).se, 60);
  eq(applyStage(e, undefined), e);
});

test('validasi', () => {
  eq(validateEntry(base({ durationMin: 60 })), []);
  eq(validateEntry(base({ durationMin: 0 })), ['Duration must be more than 0']);
  eq(validateEntry(base({ durationMin: 60, reg: '' })), ['Aircraft registration is required']);
  eq(validateEntry(base({ kind: 'sim', durationMin: 60, device: '' })), ['Simulator device is required']);
  eq(validateEntry(base({ durationMin: 60, hoodMin: 40, actualMin: 30 })), ['Hood + Actual is more than the duration']);
  eq(validateEntry(base({ durationMin: 60, depTime: '08:00' })), ['Fill in both departure and arrival time, or leave both empty']);
  eq(validateEntry(base({ kind: 'sim', role: 'pic', durationMin: 60, device: 'X' })), ['PIC/Co-Pilot does not apply to the simulator']);
});
