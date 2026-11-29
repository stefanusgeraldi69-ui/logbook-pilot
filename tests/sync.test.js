import { test, eq, ok, throws } from './harness.js';
import { mk } from './fixtures.js';
import { DEFAULT_SETTINGS } from '../app/js/settings.js';
import { serializeBackup, parseBackup, mergeRestoredSettings } from '../app/js/backup.js';

test('backup tanpa sambungan Drive dan waktu sync', () => {
  const drive = { folderId: 'F', sheetId: 'S', backupFileId: 'B', backupsFolderId: 'BB', email: 'x@y.z' };
  const t = serializeBackup([mk({ id: 'a' })], { ...DEFAULT_SETTINGS, drive, lastSyncAt: '2026-11-30' });
  ok(!t.includes('"drive"'), 'no drive');
  ok(!t.includes('lastSyncAt'), 'no lastSyncAt');
  eq(parseBackup(t).entries[0].id, 'a');
});

test('backup rusak / versi lain ditolak', () => {
  throws(() => parseBackup('{oops'), 'Backup tidak valid');
  throws(() => parseBackup(JSON.stringify({ app: 'lain', version: 1, entries: [] })), 'Backup tidak valid');
  throws(() => parseBackup(JSON.stringify({ app: 'logbook-pilot', version: 2, entries: [] })), 'Versi backup tidak didukung');
});

test('restore mempertahankan sambungan Drive di HP ini', () => {
  const drive = { folderId: 'F' };
  eq(mergeRestoredSettings({ drive, lastSyncAt: 'a', instructorName: 'A' }, { instructorName: 'B', personalTimeFormat: 'hhmm' }),
    { drive, lastSyncAt: 'a', instructorName: 'B', personalTimeFormat: 'hhmm' });
});

test('pengaturan default: belum tersambung, tanpa URL/token Apps Script', () => {
  eq(DEFAULT_SETTINGS.drive, null);
  ok(!('syncUrl' in DEFAULT_SETTINGS) && !('syncToken' in DEFAULT_SETTINGS), 'no apps script fields');
});
