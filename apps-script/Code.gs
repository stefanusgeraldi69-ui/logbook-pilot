/**
 * Logbook Pilot — Synchronize server (Google Apps Script Web App).
 *
 * Deploy: Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone.
 * Set Script Property TOKEN (Project Settings > Script Properties) to a long random string
 * and enter the same token in the app's Settings.
 *
 * GET  ?action=stages&token=...  -> { ok, values }   (Stage Database rows)
 * GET  ?action=backup&token=...  -> { ok, backup }   (latest logbook-backup.json text)
 * POST {token, action:'sync', backup, csv} -> { ok, savedAt }
 */

var STAGE_SHEET_ID = '1tPNDBqa-T9_46yb14p0wvGAk7mR4IXA9hKGLleSW9dY';
var STAGE_RANGE = 'Sheet1!A:F';
var FOLDER_NAME = 'Logbook Pilot';
var BACKUP_NAME = 'logbook-backup.json';
var CSV_NAME = 'logbook.csv';

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(token) {
  var expected = PropertiesService.getScriptProperties().getProperty('TOKEN');
  return Boolean(expected) && token === expected;
}

function folder_() {
  var it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function subfolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function writeFile_(folder, name, content, mime) {
  var it = folder.getFilesByName(name);
  if (it.hasNext()) {
    var file = it.next();
    file.setContent(content);
    return file;
  }
  return folder.createFile(name, content, mime);
}

function entryCount_(backupText) {
  try {
    var data = JSON.parse(backupText || '');
    return data && data.entries && data.entries.length ? data.entries.length : 0;
  } catch (err) {
    return 0;
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!checkToken_(p.token)) return json_({ ok: false, error: 'Token salah' });
  try {
    if (p.action === 'stages') {
      var values = SpreadsheetApp.openById(STAGE_SHEET_ID).getRange(STAGE_RANGE).getDisplayValues()
        .filter(function (row) { return String(row[0]).trim() !== ''; });
      return json_({ ok: true, values: values });
    }
    if (p.action === 'backup') {
      var it = folder_().getFilesByName(BACKUP_NAME);
      if (!it.hasNext()) return json_({ ok: false, error: 'Belum ada backup di Drive' });
      return json_({ ok: true, backup: it.next().getBlob().getDataAsString('UTF-8') });
    }
    return json_({ ok: false, error: 'Aksi tidak dikenal' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Permintaan tidak valid' });
  }
  if (!checkToken_(body.token)) return json_({ ok: false, error: 'Token salah' });
  if (body.action !== 'sync') return json_({ ok: false, error: 'Aksi tidak dikenal' });
  try {
    var folder = folder_();
    // Never let an empty phone wipe a backup that has flights in it.
    if (entryCount_(body.backup) === 0 && !body.force) {
      var existing = folder.getFilesByName(BACKUP_NAME);
      if (existing.hasNext() && entryCount_(existing.next().getBlob().getDataAsString('UTF-8')) > 0) {
        return json_({ ok: false, error: 'Backup di Drive berisi data, sedangkan HP kosong. Pulihkan dulu dari backup di Pengaturan.' });
      }
    }
    writeFile_(folder, BACKUP_NAME, body.backup || '', MimeType.PLAIN_TEXT);
    writeFile_(folder, CSV_NAME, body.csv || '', MimeType.CSV);
    var day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    writeFile_(subfolder_(folder, 'backups'), 'logbook-backup-' + day + '.json', body.backup || '', MimeType.PLAIN_TEXT);
    return json_({ ok: true, savedAt: new Date().toISOString() });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}
