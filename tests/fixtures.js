import { newEntry } from '../app/js/entry.js';

/** A valid flight entry with sensible defaults; override any field. */
export const mk = (overrides = {}) => ({ ...newEntry(), aircraftType: 'PA28-181', reg: 'PK-ARB', ...overrides });
