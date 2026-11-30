import { getKv, setKv } from './db.js';

export const DEFAULT_SETTINGS = {
  instructorName: '',
  personalTimeFormat: 'decimal',
  opening: { asOf: '', values: {} },
  aircraftTypes: [{ type: 'PA28-181', engine: 'SE' }, { type: 'PA28-161', engine: 'SE' }],
  devices: [],
  instructionTypes: ['FI DUAL', 'DUAL SIMULATOR'],
  drive: null,
  lastSyncAt: null,
};

export async function loadSettings(db) {
  // syncUrl/syncToken (Apps Script version) and custom logos (now built in) are no longer used.
  const { syncUrl, syncToken, logos, ...stored } = (await getKv(db, 'settings')) || {};
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    opening: { ...DEFAULT_SETTINGS.opening, ...(stored.opening || {}) },
  };
}

export function saveSettings(db, settings) {
  return setKv(db, 'settings', settings);
}
