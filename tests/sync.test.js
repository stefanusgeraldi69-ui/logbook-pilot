import { test, eq, ok, throws, rejects } from './harness.js';
import { mk } from './fixtures.js';
import { DEFAULT_SETTINGS } from '../app/js/settings.js';
import { serializeBackup, parseBackup, entriesToCsv } from '../app/js/backup.js';
import { createSyncClient } from '../app/js/sync.js';

test('backup round-trip tanpa token', () => {
  const t = serializeBackup([mk({ id: 'a' })], { ...DEFAULT_SETTINGS, syncToken: 's3cret', syncUrl: 'u' });
  ok(!t.includes('s3cret'));
  eq(parseBackup(t).entries[0].id, 'a');
});

test('backup rusak / versi lain ditolak', () => {
  throws(() => parseBackup('{oops'), 'Backup tidak valid');
  throws(() => parseBackup(JSON.stringify({ app: 'lain', version: 1, entries: [] })), 'Backup tidak valid');
  throws(() => parseBackup(JSON.stringify({ app: 'logbook-pilot', version: 2, entries: [] })), 'Versi backup tidak didukung');
});

test('csv', () => {
  const csv = entriesToCsv([mk({ date: '2024-02-05', durationMin: 75, remarks: 'a, "b"' })]);
  const [head, row] = csv.trim().split('\n');
  ok(head.startsWith('Date,Stage,Kind,Role,'));
  ok(row.startsWith('2024-02-05,')); ok(row.includes(',01:15,')); ok(row.includes('"a, ""b"""'));
});

test('sync client: sukses, error server, offline', async () => {
  const ok200 = (body) => async () => ({ json: async () => body });
  eq(await createSyncClient({ url: 'u', token: 't', fetchImpl: ok200({ ok: true, values: [['Stage']] }) }).fetchStages(), [['Stage']]);
  await rejects(() => createSyncClient({ url: 'u', token: 't', fetchImpl: ok200({ ok: false, error: 'Token salah' }) }).pushBackup('{}', ''), 'Token salah');
  await rejects(() => createSyncClient({ url: 'u', token: 't', fetchImpl: async () => { throw new TypeError('x'); } }).pushBackup('{}', ''), 'Tidak bisa terhubung ke server sync');
});
