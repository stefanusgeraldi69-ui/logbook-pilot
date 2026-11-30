import { serializeBackup, parseBackup } from './backup.js';
import { entriesToSheetRows } from './sheet-rows.js';

/** Why a sync must not run now, or null. An empty phone must never overwrite the Drive backup. */
export function syncBlockReason(entryCount) {
  if (!entryCount) {
    return 'There are no flights on this phone. If you just changed phones or lost data, Restore from backup in Settings first so the Drive backup is not overwritten with empty data.';
  }
  return null;
}

const pad2 = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/**
 * Mirror the phone to Drive: backup JSON, today's copy, and the Logbook Sheet.
 * Returns the (possibly re-created) file IDs and the time of the successful sync.
 */
export async function syncToDrive({ entries, settings, drive, now = new Date(), allowMissing = false }) {
  const blocked = syncBlockReason(entries.length);
  if (blocked) throw new Error(blocked);
  const ids = await drive.ensureFiles(settings.drive || {});
  // Never silently drop flights that only exist in Drive (new phone, cancelled restore, ...).
  if (!allowMissing) {
    const remote = await drive.readBackup(ids);
    let remoteEntries = [];
    try { remoteEntries = remote ? parseBackup(remote).entries : []; } catch { remoteEntries = []; }
    const onPhone = new Set(entries.map((e) => e.id));
    const missing = remoteEntries.filter((e) => !onPhone.has(e.id));
    if (missing.length) {
      const err = new Error(`Google Drive has ${missing.length} flight(s) that are not on this phone.`);
      err.code = 'REMOTE_HAS_MORE';
      err.missing = missing;
      err.ids = ids;
      throw err;
    }
  }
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
