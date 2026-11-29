const APP = 'logbook-pilot';
const VERSION = 1;

const KINDS = new Set(['flight', 'sim']);
const ROLES = new Set(['instructor', 'student', 'pic', 'copilot']);

function isValidEntry(e) {
  return Boolean(e) && typeof e === 'object'
    && typeof e.id === 'string' && e.id.length > 0
    && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date))
    && Number.isFinite(e.durationMin)
    && KINDS.has(e.kind) && ROLES.has(e.role);
}

/** Full backup as JSON text. The Drive connection and sync time stay on the phone. */
export function serializeBackup(entries, settings, now = new Date()) {
  // syncUrl/syncToken: leftovers from the Apps Script version, never written to a backup.
  const { drive, lastSyncAt, syncUrl, syncToken, ...safeSettings } = settings || {};
  return JSON.stringify({ app: APP, version: VERSION, exportedAt: now.toISOString(), entries: entries || [], settings: safeSettings });
}

export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Backup tidak valid');
  }
  if (!data || data.app !== APP || !Array.isArray(data.entries)) throw new Error('Backup tidak valid');
  if (data.version !== VERSION) throw new Error('Versi backup tidak didukung');
  if (!data.entries.every(isValidEntry)) throw new Error('Backup tidak valid');
  return { entries: data.entries, settings: data.settings || {}, exportedAt: data.exportedAt || '' };
}

/** Settings after a restore: everything from the backup, but this phone's Drive connection and sync time. */
export function mergeRestoredSettings(current, restored) {
  const { syncUrl, syncToken, ...rest } = restored || {};
  return {
    ...rest,
    drive: current?.drive ?? null,
    lastSyncAt: current?.lastSyncAt ?? null,
  };
}
