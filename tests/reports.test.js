import { test, eq } from './harness.js';
import { mk } from './fixtures.js';
import { buildPersonalPages, splitCell } from '../app/js/report-personal.js';
import { buildOfficeReport } from '../app/js/report-office.js';

test('golden: halaman buku Oktober 2024 yang sudah divalidasi', () => {
  const flights = [60, 60, 60, 60, 60, 66].map((m, i) => mk({ date: `2024-10-0${i + 1}`, durationMin: m, toDay: 1, ldgDay: 1 }));
  const sims = Array.from({ length: 10 }, (_, i) => mk({ date: '2024-10-20', kind: 'sim', reg: '', device: 'RB ARCHER', durationMin: 60, toDay: 1, ldgDay: 1, createdAt: String(i) }));
  const opening = { asOf: '2024-10-01', values: { se: 30024, pic: 16170, instructor: 8376, synthetic: 7680, totalDuration: 24504, toDay: 621, ldgDay: 621 } };
  const [p] = buildPersonalPages([...flights, ...sims], opening, {}, 'decimal');
  eq([p.pageTotal.se, p.pageTotal.pic, p.pageTotal.instructor, p.pageTotal.synthetic, p.pageTotal.totalDuration, p.pageTotal.toDay],
    [161, 61, 161, 100, 61, 16]);
  eq([p.totalToDate.se, p.totalToDate.pic, p.totalToDate.instructor, p.totalToDate.synthetic, p.totalToDate.totalDuration, p.totalToDate.toDay],
    [5165, 2756, 1557, 1380, 4145, 637]);
});

test('paging 16 baris dan Amount Forward berlanjut', () => {
  const es = Array.from({ length: 17 }, (_, i) => mk({ date: '2024-11-01', durationMin: 60, createdAt: String(i).padStart(2, '0') }));
  const pages = buildPersonalPages(es, { asOf: '', values: {} }, {}, 'hhmm');
  eq(pages.length, 2); eq(pages[1].rows.length, 1);
  eq(pages[1].amountForward.se, 960); eq(pages[1].totalToDate.se, 1020);
});

test('periode bulan: Amount Forward memuat entri sebelum periode; periode kosong tetap satu halaman', () => {
  const es = [mk({ date: '2024-10-31', durationMin: 60 }), mk({ id: 'z', date: '2024-11-02', durationMin: 30 })];
  const [p] = buildPersonalPages(es, { asOf: '', values: { se: 600 } }, { from: '2024-11-01', to: '2024-11-30' }, 'hhmm');
  eq([p.rows.length, p.amountForward.se, p.totalToDate.se], [1, 660, 690]);
  const empty = buildPersonalPages(es, { asOf: '', values: { se: 600 } }, { from: '2025-01-01', to: '2025-01-31' }, 'hhmm');
  eq([empty.length, empty[0].rows.length, empty[0].totalToDate.se], [1, 0, 690]);
});

test('splitCell', () => {
  eq(splitCell(75, 'hhmm', {}), ['1', '15']); eq(splitCell(11, 'decimal', {}), ['1', '1']);
  eq(splitCell(0, 'decimal', { blankZero: true }), ['', '']); eq(splitCell(0, 'hhmm', {}), ['0', '00']);
});

test('office: hanya instructor, format HH:MM, LDG "nx", reg/device', () => {
  const es = [
    mk({ date: '2024-02-05', stage: 'B5', durationMin: 75, ldgDay: 6, student: 'TAR. CONTOH' }),
    mk({ date: '2024-02-06', stage: 'CC27', durationMin: 70, ldgDay: 1 }),
    mk({ date: '2024-02-07', stage: 'B10', durationMin: 60, ldgDay: 1, ldgNight: 1 }),
    mk({ date: '2024-02-01', stage: 'R1', kind: 'sim', reg: '', device: 'RB ARCHER', durationMin: 60 }),
    mk({ date: '2024-02-02', stage: 'R1', kind: 'sim', reg: '', device: 'RB ARCHER', durationMin: 60 }),
    mk({ date: '2024-02-03', role: 'student', durationMin: 60 }),
    mk({ date: '2024-03-01', durationMin: 60 }),
  ];
  const r = buildOfficeReport(es, '2024-02');
  eq([r.monthName, r.year, r.totalFlight, r.totalSim, r.pages[0].length], ['FEBRUARY', '2024', '03:25', '02:00', 5]);
  eq(r.pages[0][0], { date: '01', acReg: 'RB ARCHER', student: '', route: 'WIRR-WIRR', stage: 'R1', ldg: '', flight: '', sim: '01:00', remark: '' });
  eq([r.pages[0][2].acReg, r.pages[0][2].ldg, r.pages[0][2].flight, r.pages[0][4].ldg], ['PK-ARB', '6x', '01:15', '2x']);
});

test('office: 31 entri → 2 halaman; bulan kosong → [[]] dan 00:00', () => {
  const es = Array.from({ length: 31 }, (_, i) => mk({ date: '2024-02-10', durationMin: 60, createdAt: String(i).padStart(2, '0') }));
  eq(buildOfficeReport(es, '2024-02').pages.map((p) => p.length), [30, 1]);
  const r = buildOfficeReport([], '2024-02');
  eq([r.pages, r.totalFlight, r.totalSim], [[[]], '00:00', '00:00']);
});
