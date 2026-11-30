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
  logos: { left: null, right: null },
};

export async function loadSettings(db) {
  // syncUrl/syncToken came from the Apps Script version and are no longer used.
  const { syncUrl, syncToken, ...stored } = (await getKv(db, 'settings')) || {};
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    opening: { ...DEFAULT_SETTINGS.opening, ...(stored.opening || {}) },
    logos: { ...DEFAULT_SETTINGS.logos, ...(stored.logos || {}) },
  };
}

export function saveSettings(db, settings) {
  return setKv(db, 'settings', settings);
}
