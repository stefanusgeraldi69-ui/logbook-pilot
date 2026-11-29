import { test, eq } from './harness.js';
import { mk } from './fixtures.js';
import { openDb, listEntries, putEntry, deleteEntry, replaceAllEntries } from '../app/js/db.js';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../app/js/settings.js';

async function freshDb() {
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase('logbook-test');
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
  return openDb('logbook-test');
}

test('CRUD entri dan replaceAll', async () => {
  const db = await freshDb();
  await putEntry(db, mk({ id: 'a', date: '2024-11-02' })); await putEntry(db, mk({ id: 'b', date: '2024-11-01' }));
  eq((await listEntries(db)).map((e) => e.id).sort(), ['a', 'b']);
  await deleteEntry(db, 'a'); eq((await listEntries(db)).length, 1);
  await replaceAllEntries(db, [mk({ id: 'c' })]); eq((await listEntries(db)).map((e) => e.id), ['c']);
  db.close();
});

test('settings default dan simpan', async () => {
  const db = await freshDb();
  eq((await loadSettings(db)).personalTimeFormat, 'decimal');
  await saveSettings(db, { ...DEFAULT_SETTINGS, instructorName: 'ST' });
  eq((await loadSettings(db)).instructorName, 'ST');
  db.close();
});
