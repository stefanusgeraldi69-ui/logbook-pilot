import { test, eq, ok, rejects } from './harness.js';
import { mk } from './fixtures.js';
import { createFakeDrive, fakeAuth } from './fake-drive.js';
import { createDriveClient } from '../app/js/drive.js';
import { SHEET_HEADER, entriesToSheetRows } from '../app/js/sheet-rows.js';

const roles = (fake) => [...fake.files.values()].filter((f) => !f.trashed).map((f) => f.appProperties.logbookPilot).sort();

test('sheet rows: header 34 kolom, durasi H:MM', () => {
  eq(SHEET_HEADER.length, 34);
  eq(SHEET_HEADER.slice(0, 4), ['Date', 'Stage', 'Kind', 'Role']);
  const rows = entriesToSheetRows([mk({ date: '2024-02-05', stage: 'B5', durationMin: 75, ldgDay: 6 })]);
  const col = (name) => rows[1][SHEET_HEADER.indexOf(name)];
  eq([rows.length, col('Date'), col('Duration'), col('SE'), col('PIC'), col('ME'), col('LDG Day'), col('TO Day'), col('Stage')], [2, '2024-02-05', '1:15', '1:15', '1:15', '', 6, '', "'B5"]);
});

test('drive kosong: membuat folder, backups, sheet, backup dengan penanda', async () => {
  const fake = createFakeDrive();
  const ids = await createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl }).ensureFiles({});
  eq(roles(fake), ['backup', 'backups', 'folder', 'sheet']);
  const folder = fake.files.get(ids.folderId);
  eq([folder.name, fake.files.get(ids.sheetId).name, fake.files.get(ids.backupFileId).name], ['Logbook Pilot', 'Logbook Pilot - Logbook', 'logbook-backup.json']);
  ok(fake.files.get(ids.sheetId).parents.includes(ids.folderId), 'sheet in folder');
  ok(fake.sheets.get(ids.sheetId).batch.length > 0, 'sheet formatted');
});

test('ID tersimpan masih ada: tidak membuat apa pun', async () => {
  const fake = createFakeDrive();
  const client = createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl });
  const ids = await client.ensureFiles({});
  const count = fake.files.size;
  eq(await client.ensureFiles(ids), ids);
  eq(fake.files.size, count);
});

test('sheet dihapus pengguna: dibuat ulang, ID baru', async () => {
  const fake = createFakeDrive();
  const client = createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl });
  const ids = await client.ensureFiles({});
  fake.remove(ids.sheetId);
  const again = await client.ensureFiles(ids);
  ok(again.sheetId !== ids.sheetId, 'new sheet id');
  eq(again.folderId, ids.folderId);
  fake.trash(again.backupFileId);
  ok((await client.ensureFiles(again)).backupFileId !== again.backupFileId, 'trashed backup recreated');
});

test('HP baru: file lama ditemukan lewat penanda, folder lain bernama sama diabaikan', async () => {
  const fake = createFakeDrive();
  const client = createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl });
  fake.create({ name: 'Logbook Pilot', mimeType: 'application/vnd.google-apps.folder' });
  const ids = await client.ensureFiles({});
  const found = await client.ensureFiles({});
  eq(found, ids);
  ok(!fake.files.get(ids.folderId).appProperties || fake.files.get(ids.folderId).appProperties.logbookPilot === 'folder', 'own folder');
  eq([...fake.files.values()].filter((f) => f.name === 'Logbook Pilot').length, 2);
});

test('backup dan sheet ditulis; salinan harian ditimpa dalam hari yang sama', async () => {
  const fake = createFakeDrive();
  const client = createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl });
  const ids = await client.ensureFiles({});
  await client.writeBackup(ids, '{"v":1}', '2026-11-30');
  await client.writeBackup(ids, '{"v":2}', '2026-11-30');
  eq(await client.readBackup(ids), '{"v":2}');
  const daily = [...fake.files.values()].filter((f) => f.name === 'logbook-backup-2026-11-30.json');
  eq([daily.length, daily[0].content, daily[0].parents[0]], [1, '{"v":2}', ids.backupsFolderId]);
  await client.writeSheet(ids, [['Date'], ['2026-11-30']]);
  eq(fake.sheets.get(ids.sheetId).values, [['Date'], ['2026-11-30']]);
  eq(fake.sheets.get(ids.sheetId).valueInputOption, 'USER_ENTERED');
});

test('401 sekali: token baru lalu diulang; 401 dua kali: pesan sesi berakhir', async () => {
  const auth = fakeAuth();
  const fake = createFakeDrive({ unauthorizedTimes: 1 });
  const ids = await createDriveClient({ auth, fetchImpl: fake.fetchImpl }).ensureFiles({});
  ok(ids.folderId, 'created after retry');
  eq(auth.cleared, 1);
  const bad = createFakeDrive({ unauthorizedTimes: 5 });
  await rejects(() => createDriveClient({ auth: fakeAuth(), fetchImpl: bad.fetchImpl }).ensureFiles({}), 'Sesi Google berakhir');
});

const logbookTab = (fake, id) => fake.sheets.get(id).tabs.find((t) => t.title === 'Logbook');

test('Sheet diperlebar ke 34 kolom; Sheet lama tanpa format ikut diformat saat ditulis', async () => {
  const fake = createFakeDrive();
  const client = createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl });
  const ids = await client.ensureFiles({});
  eq(logbookTab(fake, ids.sheetId).columnCount, 34);
  // A sheet left unformatted by an earlier failed attempt:
  const old = fake.create({ name: 'Logbook Pilot - Logbook', mimeType: 'application/vnd.google-apps.spreadsheet', parents: [ids.folderId], appProperties: { logbookPilot: 'sheet' } });
  await client.writeSheet({ ...ids, sheetId: old.id }, [['Date']]);
  eq(logbookTab(fake, old.id).columnCount, 34);
});

test('kolom tambahan pengguna di kanan AH tidak dihapus', async () => {
  const fake = createFakeDrive();
  const client = createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl });
  const ids = await client.ensureFiles({});
  logbookTab(fake, ids.sheetId).columnCount = 40;
  await client.writeSheet(ids, [['Date']]);
  eq(logbookTab(fake, ids.sheetId).columnCount, 40);
});

test('tab Logbook dihapus pengguna: dibuat ulang, tab lain tidak disentuh', async () => {
  const fake = createFakeDrive();
  const client = createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl });
  const ids = await client.ensureFiles({});
  const s = fake.sheets.get(ids.sheetId);
  s.tabs = [{ sheetId: 7, title: 'Rekap saya', columnCount: 10 }];
  await client.writeSheet(ids, [['Date'], ['2026-11-30']]);
  eq(s.tabs.map((t) => t.title).sort(), ['Logbook', 'Rekap saya']);
  eq(s.tabs.find((t) => t.title === 'Rekap saya').columnCount, 10);
  eq(s.values, [['Date'], ['2026-11-30']]);
});

test('teks bebas di Sheet tidak berubah jadi rumus, tanggal, atau angka', () => {
  const rows = entriesToSheetRows([mk({ date: '2024-02-05', durationMin: 60, remarks: '=1+1', student: '- go around', reg: '007', officeRemark: '' })]);
  const col = (name) => rows[1][SHEET_HEADER.indexOf(name)];
  eq([col('Remarks'), col('Student'), col('Reg'), col('Office Remark'), col('Date'), col('Duration')], ["'=1+1", "'- go around", "'007", '', '2024-02-05', '1:00']);
});

test('email akun', async () => {
  const fake = createFakeDrive({ email: 'gerald@example.com' });
  eq(await createDriveClient({ auth: fakeAuth(), fetchImpl: fake.fetchImpl }).userEmail(), 'gerald@example.com');
});
