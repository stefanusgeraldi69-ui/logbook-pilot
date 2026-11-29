import { getKv, setKv } from './db.js';

export const DEFAULT_SETTINGS = {
  instructorName: '',
  personalTimeFormat: 'decimal',
  opening: { asOf: '', values: {} },
  aircraftTypes: [{ type: 'PA28-181', engine: 'SE' }, { type: 'PA28-161', engine: 'SE' }],
  syncUrl: '',
  syncToken: '',
  lastSyncAt: null,
  logos: { left: null, right: null },
};

export async function loadSettings(db) {
  const stored = (await getKv(db, 'settings')) || {};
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
