// Logbook columns shared by totals, opening balance and the personal PDF.
export const COUNT_KEYS = ['toDay', 'toNight', 'ldgDay', 'ldgNight', 'instrAppr'];
export const TIME_KEYS = ['se', 'me', 'pic', 'copilot', 'dual', 'instructor', 'xc', 'night', 'actual', 'hood', 'synthetic', 'totalDuration'];
export const COLUMN_KEYS = [...COUNT_KEYS, ...TIME_KEYS];

export const COLUMN_LABELS = {
  toDay: 'TO Day',
  toNight: 'TO Night',
  ldgDay: 'LDG Day',
  ldgNight: 'LDG Night',
  instrAppr: 'Instr. Approach',
  se: 'SE',
  me: 'ME',
  pic: 'PIC',
  copilot: 'Co-Pilot',
  dual: 'Dual Received',
  instructor: 'Instructor',
  xc: 'Cross-Country',
  night: 'Night',
  actual: 'Actual Instrument',
  hood: 'Instrument (Hood)',
  synthetic: 'Synthetic',
  totalDuration: 'Total Duration',
};

export function zeroColumns() {
  return Object.fromEntries(COLUMN_KEYS.map((k) => [k, 0]));
}
