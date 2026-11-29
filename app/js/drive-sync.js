import { serializeBackup } from './backup.js';
import { entriesToSheetRows } from './sheet-rows.js';

/** Why a sync must not run now, or null. An empty phone must never overwrite the Drive backup. */
export function syncBlockReason(entryCount) {
  if (!entryCount) {
    return 'Belum ada penerbangan di HP ini. Kalau baru ganti HP atau data hilang, Pulihkan dari backup dulu di Pengaturan supaya backup di Drive tidak tertimpa data kosong.';
  }
  return null;
}

const pad2 = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/**
 * Mirror the phone to Drive: backup JSON, today's copy, and the Logbook Sheet.
 * Returns the (possibly re-created) file IDs and the time of the successful sync.
 */
export async function syncToDrive({ entries, settings, drive, now = new Date() }) {
  const blocked = syncBlockReason(entries.length);
  if (blocked) throw new Error(blocked);
  const ids = await drive.ensureFiles(settings.drive || {});
  await drive.writeBackup(ids, serializeBackup(entries, settings, now), localDay(now));
  await drive.writeSheet(ids, entriesToSheetRows(entries));
  return { ids, savedAt: now.toISOString() };
}

/** Files of this app in the user's Drive (created if missing) and the current backup text, if any. */
export async function findRemoteBackup({ settings, drive }) {
  const ids = await drive.ensureFiles(settings.drive || {});
  const text = await drive.readBackup(ids);
  return { ids, text };
}
