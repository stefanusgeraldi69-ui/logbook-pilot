// Google Drive v3 + Sheets v4 client (scope drive.file). Files are recognised by appProperties.logbookPilot.
import { DURATION_COLUMNS, SHEET_HEADER } from './sheet-rows.js';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const FOLDER = 'application/vnd.google-apps.folder';
const SPREADSHEET = 'application/vnd.google-apps.spreadsheet';
const NAMES = { folder: 'Logbook Pilot', backups: 'backups', sheet: 'Logbook Pilot - Logbook', backup: 'logbook-backup.json' };
const TAB = 'Logbook';
const LAST_COL = 'AH'; // 34 columns

export function createDriveClient({ auth, fetchImpl = (...a) => fetch(...a) }) {
  async function call(url, init = {}, retried = false) {
    const token = await auth.getToken({ interactive: true });
    let res;
    try {
      res = await fetchImpl(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
    } catch {
      throw new Error('Tidak bisa terhubung ke Google Drive. Periksa koneksi internet.');
    }
    if (res.status === 401) {
      if (retried) throw new Error('Sesi Google berakhir, coba Synchronize lagi.');
      auth.clear();
      return call(url, init, true);
    }
    return res;
  }

  async function callJson(url, init) {
    const res = await call(url, init);
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { msg = (await res.json()).error?.message || msg; } catch { /* keep status */ }
      const err = new Error(`Google Drive menolak permintaan: ${msg}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  const jsonInit = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  async function alive(id) {
    if (!id) return false;
    const res = await call(`${DRIVE}/files/${encodeURIComponent(id)}?fields=id,trashed`);
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`Google Drive menolak permintaan: HTTP ${res.status}`);
    return !(await res.json()).trashed;
  }

  async function findByRole(role) {
    const q = `appProperties has { key='logbookPilot' and value='${role}' } and trashed=false`;
    const r = await callJson(`${DRIVE}/files?${new URLSearchParams({ q, fields: 'files(id,name)', spaces: 'drive', pageSize: '10' })}`);
    return r.files?.[0]?.id || null;
  }

  async function createMeta(meta) {
    return (await callJson(`${DRIVE}/files?fields=id`, jsonInit('POST', meta))).id;
  }

  async function upload(meta, content) {
    const body = new FormData();
    body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    body.append('file', new Blob([content], { type: 'application/json' }));
    return (await callJson(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', body })).id;
  }

  async function tabs(spreadsheetId) {
    const r = await callJson(`${SHEETS}/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent('sheets.properties(sheetId,title,gridProperties.columnCount)')}`);
    return (r.sheets || []).map((s) => s.properties);
  }

  const batch = (spreadsheetId, requests) =>
    callJson(`${SHEETS}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, jsonInit('POST', { requests }));

  /**
   * Make sure the Logbook tab exists, is at least 34 columns wide (never shrunk, so the user's
   * own columns to the right survive) and has its header and duration formats. Idempotent.
   * `fresh`: the spreadsheet was just created, so its only tab can simply be renamed.
   */
  async function formatSheet(spreadsheetId, { fresh = false } = {}) {
    let list = await tabs(spreadsheetId);
    let tab = list.find((t) => t.title === TAB);
    if (!tab) {
      const first = list[0];
      await batch(spreadsheetId, [fresh && first
        ? { updateSheetProperties: { properties: { sheetId: first.sheetId, title: TAB }, fields: 'title' } }
        : { addSheet: { properties: { title: TAB } } }]);
      list = await tabs(spreadsheetId);
      tab = list.find((t) => t.title === TAB);
    }
    const id = tab.sheetId;
    const width = tab.gridProperties?.columnCount ?? 26;
    const requests = [
      ...(width < SHEET_HEADER.length
        ? [{ appendDimension: { sheetId: id, dimension: 'COLUMNS', length: SHEET_HEADER.length - width } }]
        : []),
      { updateSheetProperties: { properties: { sheetId: id, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
      { repeatCell: { range: { sheetId: id, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
      ...DURATION_COLUMNS.map((col) => ({
        repeatCell: {
          range: { sheetId: id, startRowIndex: 1, startColumnIndex: col, endColumnIndex: col + 1 },
          cell: { userEnteredFormat: { numberFormat: { type: 'TIME', pattern: '[h]:mm' } } },
          fields: 'userEnteredFormat.numberFormat',
        },
      })),
    ];
    await batch(spreadsheetId, requests);
  }

  async function ensureOne(role, knownId, create) {
    if (await alive(knownId)) return knownId;
    return (await findByRole(role)) || create();
  }

  return {
    async userEmail() {
      return (await callJson(`${DRIVE}/about?fields=user(emailAddress)`)).user?.emailAddress || '';
    },

    /** Validate stored IDs; find or create whatever is missing. */
    async ensureFiles(known = {}) {
      const folderId = await ensureOne('folder', known.folderId,
        () => createMeta({ name: NAMES.folder, mimeType: FOLDER, appProperties: { logbookPilot: 'folder' } }));
      const backupsFolderId = await ensureOne('backups', known.backupsFolderId,
        () => createMeta({ name: NAMES.backups, mimeType: FOLDER, parents: [folderId], appProperties: { logbookPilot: 'backups' } }));
      const sheetId = await ensureOne('sheet', known.sheetId, async () => {
        const id = await createMeta({ name: NAMES.sheet, mimeType: SPREADSHEET, parents: [folderId], appProperties: { logbookPilot: 'sheet' } });
        await formatSheet(id, { fresh: true });
        return id;
      });
      const backupFileId = await ensureOne('backup', known.backupFileId,
        () => upload({ name: NAMES.backup, mimeType: 'application/json', parents: [folderId], appProperties: { logbookPilot: 'backup' } }, ''));
      return { folderId, backupsFolderId, sheetId, backupFileId };
    },

    /** Backup JSON text, or null when there is none (or it is empty). */
    async readBackup(ids) {
      const res = await call(`${DRIVE}/files/${encodeURIComponent(ids.backupFileId)}?alt=media`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Google Drive menolak permintaan: HTTP ${res.status}`);
      const text = await res.text();
      return text.trim() ? text : null;
    },

    /** Overwrite the backup and the dated copy in backups/ (one per day). */
    async writeBackup(ids, text, day) {
      await callJson(`${UPLOAD}/files/${encodeURIComponent(ids.backupFileId)}?uploadType=media&fields=id`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text });
      const name = `logbook-backup-${day}.json`;
      const q = `name='${name}' and '${ids.backupsFolderId}' in parents and trashed=false`;
      const found = await callJson(`${DRIVE}/files?${new URLSearchParams({ q, fields: 'files(id)', spaces: 'drive' })}`);
      const dailyId = found.files?.[0]?.id;
      if (dailyId) {
        await callJson(`${UPLOAD}/files/${encodeURIComponent(dailyId)}?uploadType=media&fields=id`,
          { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text });
      } else {
        await upload({ name, mimeType: 'application/json', parents: [ids.backupsFolderId], appProperties: { logbookPilot: 'daily' } }, text);
      }
    },

    /** Replace the Logbook tab with `rows` (header first). */
    async writeSheet(ids, rows) {
      // Idempotent: also repairs a sheet left unformatted by an earlier failed attempt.
      await formatSheet(ids.sheetId);
      const id = encodeURIComponent(ids.sheetId);
      await callJson(`${SHEETS}/${id}/values/${encodeURIComponent(`${TAB}!A:${LAST_COL}`)}:clear`, jsonInit('POST', {}));
      await callJson(`${SHEETS}/${id}/values/${encodeURIComponent(`${TAB}!A1`)}?valueInputOption=USER_ENTERED`,
        jsonInit('PUT', { values: rows.length ? rows : [SHEET_HEADER] }));
    },
  };
}
