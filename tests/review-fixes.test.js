import { test, eq, ok, throws, rejects } from './harness.js';
import { mk } from './fixtures.js';
import { resolveDuration } from '../app/js/ui/duration-field.js';
import { openingFromInputs } from '../app/js/ui/opening.js';
import { syncBlockReason } from '../app/js/drive-sync.js';
import { parseBackup, serializeBackup } from '../app/js/backup.js';
import { openDb, putEntry, listEntries, replaceAllEntries, retryOnce } from '../app/js/db.js';
import { DEFAULT_SETTINGS } from '../app/js/settings.js';
import { summarize } from '../app/js/totals.js';
import { buildPersonalPages } from '../app/js/report-personal.js';
import { renderPersonalPdf } from '../app/js/pdf-personal.js';
import { downscaleImage } from '../app/js/ui/image.js';

const J = () => window.jspdf.jsPDF;

test('form: teks desimal yang tidak diubah tidak membulatkan menit tersimpan', () => {
  eq(resolveDuration('1.3', 75, 'decimal'), 75);
  eq(resolveDuration('1.5', 75, 'decimal'), 90);
  eq(resolveDuration('1:15', 75, 'hhmm'), 75);
  eq(resolveDuration('', 75, 'decimal'), 0);
  eq(resolveDuration('x', 75, 'decimal'), null);
});

test('saldo awal: nilai lama dipertahankan bila teksnya tidak diubah', () => {
  eq(openingFromInputs({ pic: '269.5' }, { pic: 16172 }, 'decimal').values.pic, 16172);
  eq(openingFromInputs({ pic: '270.0' }, { pic: 16172 }, 'decimal').values.pic, 16200);
});

test('sync ditolak kalau HP belum punya entri', () => {
  ok(syncBlockReason(0).includes('Restore from backup'));
  eq(syncBlockReason(3), null);
});

test('backup dengan entri rusak ditolak', () => {
  const bad = serializeBackup([{ date: '2024-01-01' }], DEFAULT_SETTINGS);
  throws(() => parseBackup(bad), 'Invalid backup');
  throws(() => parseBackup(serializeBackup([mk({ durationMin: 'x' })], DEFAULT_SETTINGS)), 'Invalid backup');
  eq(parseBackup(serializeBackup([mk({ id: 'ok1' })], DEFAULT_SETTINGS)).entries[0].id, 'ok1');
});

test('replaceAllEntries gagal → data lama utuh', async () => {
  await new Promise((r) => { const q = indexedDB.deleteDatabase('logbook-test-2'); q.onsuccess = q.onerror = q.onblocked = () => r(); });
  const db = await openDb('logbook-test-2');
  await putEntry(db, mk({ id: 'keep1' })); await putEntry(db, mk({ id: 'keep2' }));
  await rejects(() => replaceAllEntries(db, [mk({ id: 'n1' }), { noId: true }]), '');
  eq((await listEntries(db)).map((e) => e.id).sort(), ['keep1', 'keep2']);
  db.close();
});

test('retryOnce membuka ulang DB untuk koneksi yang putus', async () => {
  let calls = 0;
  let reopened = 0;
  const lost = Object.assign(new Error('Connection lost'), { name: 'InvalidStateError' });
  eq(await retryOnce(async () => { calls++; if (calls === 1) throw lost; return 'ok'; }, async () => { reopened++; }), 'ok');
  eq([calls, reopened], [2, 1]);
  await rejects(() => retryOnce(async () => { throw new Error('lain'); }, async () => { reopened++; }), 'lain');
  eq(reopened, 1);
});

test('beranda mode desimal = jumlah baris yang dibulatkan (sama dengan PDF)', () => {
  const es = Array.from({ length: 10 }, (_, i) => mk({ id: `b${i}`, date: '2026-11-02', durationMin: 75 }));
  const s = summarize(es, { asOf: '', values: {} }, '2026-11', 'decimal');
  eq([s.total.totalDuration, s.month.totalDuration], [130, 130]);
});

test('PDF pribadi: total 4 digit tidak terpotong', () => {
  const pages = buildPersonalPages([mk({ date: '2024-11-01', durationMin: 60, toDay: 1 })], { asOf: '', values: { se: 60030, toDay: 1386 } }, {}, 'decimal');
  const out = renderPersonalPdf(pages, { mode: 'decimal' }, J()).output();
  ok(out.includes('(1000)'), '1000'); ok(out.includes('(1001)'), '1001'); ok(out.includes('(1387)'), '1387');
});

test('PDF pribadi: remarks multi-baris jadi satu baris, ada tahun', () => {
  const pages = buildPersonalPages([mk({ date: '2024-11-01', durationMin: 60, remarks: 'baris satu\nbaris dua' })], { asOf: '', values: {} }, {}, 'decimal');
  const out = renderPersonalPdf(pages, { mode: 'decimal' }, J()).output();
  ok(out.includes('(baris satu baris dua)'), 'remarks'); ok(out.includes('Year 2024'), 'year');
});

test('logo diperkecil maksimal 400 px', async () => {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 600;
  c.getContext('2d').fillRect(0, 0, 1200, 600);
  const small = await downscaleImage(c.toDataURL('image/png'), 400);
  const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = small; });
  eq([img.width, img.height], [400, 200]);
});
