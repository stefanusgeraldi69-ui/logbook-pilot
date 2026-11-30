import { test, eq, ok, rejects } from './harness.js';
import { mk } from './fixtures.js';
import { createFakeDrive, fakeAuth } from './fake-drive.js';
import { createDriveClient } from '../app/js/drive.js';
import { DEFAULT_SETTINGS } from '../app/js/settings.js';
import { serializeBackup, parseBackup } from '../app/js/backup.js';
import { syncToDrive, findRemoteBackup, syncBlockReason } from '../app/js/drive-sync.js';

const now = new Date('2026-11-30T05:00:00Z');
const setup = () => {
  const fake = createFakeDrive();
  return { fake, drive: createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl }) };
};

test('sync menulis backup, salinan harian, dan Sheet', async () => {
  const { fake, drive } = setup();
  const entries = [mk({ id: 'a', date: '2026-11-29', durationMin: 75 })];
  const r = await syncToDrive({ entries, settings: { ...DEFAULT_SETTINGS, drive: null }, drive, now });
  eq(r.savedAt, now.toISOString());
  eq(parseBackup(await drive.readBackup(r.ids)).entries.map((e) => e.id), ['a']);
  eq(fake.sheets.get(r.ids.sheetId).values.length, 2);
  ok([...fake.files.values()].some((f) => f.name === 'logbook-backup-2026-11-30.json'), 'daily copy');
});

test('HP kosong tidak pernah menimpa', async () => {
  const { fake, drive } = setup();
  const first = await syncToDrive({ entries: [mk({ id: 'a' })], settings: DEFAULT_SETTINGS, drive, now });
  const before = fake.files.get(first.ids.backupFileId).content;
  await rejects(() => syncToDrive({ entries: [], settings: { ...DEFAULT_SETTINGS, drive: first.ids }, drive, now }), 'Restore from backup');
  eq(fake.files.get(first.ids.backupFileId).content, before);
  ok(syncBlockReason(0).includes('Restore from backup'));
});

test('Drive punya penerbangan yang tidak ada di HP: sync berhenti dan menyebut jumlahnya', async () => {
  const { fake, drive } = setup();
  const full = await syncToDrive({ entries: [mk({ id: 'a' }), mk({ id: 'b' }), mk({ id: 'c' })], settings: DEFAULT_SETTINGS, drive, now });
  const before = fake.files.get(full.ids.backupFileId).content;
  let err;
  try {
    await syncToDrive({ entries: [mk({ id: 'new' })], settings: { ...DEFAULT_SETTINGS, drive: full.ids }, drive, now });
  } catch (e) { err = e; }
  eq([err?.code, err?.missing?.map((e) => e.id).sort()], ['REMOTE_HAS_MORE', ['a', 'b', 'c']]);
  eq(fake.files.get(full.ids.backupFileId).content, before);
  // The user explicitly agrees to drop them:
  await syncToDrive({ entries: [mk({ id: 'new' })], settings: { ...DEFAULT_SETTINGS, drive: full.ids }, drive, now, allowMissing: true });
  eq(parseBackup(fake.files.get(full.ids.backupFileId).content).entries.map((e) => e.id), ['new']);
});

test('HP berisi semua penerbangan Drive (plus yang baru): sync jalan tanpa bertanya', async () => {
  const { drive } = setup();
  const r = await syncToDrive({ entries: [mk({ id: 'a' })], settings: DEFAULT_SETTINGS, drive, now });
  const again = await syncToDrive({ entries: [mk({ id: 'a' }), mk({ id: 'b' })], settings: { ...DEFAULT_SETTINGS, drive: r.ids }, drive, now });
  eq(parseBackup(await drive.readBackup(again.ids)).entries.length, 2);
});

test('findRemoteBackup: HP baru menemukan backup berisi', async () => {
  const { drive } = setup();
  await syncToDrive({ entries: [mk({ id: 'a' }), mk({ id: 'b' })], settings: DEFAULT_SETTINGS, drive, now });
  const found = await findRemoteBackup({ settings: DEFAULT_SETTINGS, drive });
  eq(parseBackup(found.text).entries.length, 2);
  ok(found.ids.sheetId, 'ids returned');
  const empty = await findRemoteBackup({ settings: DEFAULT_SETTINGS, drive: setup().drive });
  eq(empty.text, null);
});

test('Sheet gagal ditulis → sync gagal, tanpa savedAt', async () => {
  const { fake, drive } = setup();
  const r = await syncToDrive({ entries: [mk({ id: 'a' })], settings: DEFAULT_SETTINGS, drive, now });
  const broken = { ...drive, writeSheet: async () => { throw new Error('Google Drive menolak permintaan: HTTP 500'); } };
  await rejects(() => syncToDrive({ entries: [mk({ id: 'a' })], settings: { ...DEFAULT_SETTINGS, drive: r.ids }, drive: broken, now }), 'HTTP 500');
  ok(fake.files.size > 0);
});

test('login gagal diteruskan sebagai pesan', async () => {
  const fake = createFakeDrive();
  const auth = { async getToken() { throw new Error('Tidak bisa memuat login Google. Periksa koneksi internet.'); }, clear() {} };
  const drive = createDriveClient({ auth, fetchImpl: fake.fetchImpl });
  await rejects(() => syncToDrive({ entries: [mk({ id: 'a' })], settings: DEFAULT_SETTINGS, drive, now }), 'Tidak bisa memuat login Google');
});

test('backup lama dengan isi kosong tidak menghalangi HP kosong menyambung', async () => {
  const { drive } = setup();
  const ids = await drive.ensureFiles({});
  await drive.writeBackup(ids, serializeBackup([], DEFAULT_SETTINGS), '2026-11-30');
  const found = await findRemoteBackup({ settings: { ...DEFAULT_SETTINGS, drive: ids }, drive });
  eq(parseBackup(found.text).entries.length, 0);
});
