import { computeColumns } from './entry.js';
import { formatHM } from './time.js';

export const SHEET_HEADER = ['Date', 'Stage', 'Kind', 'Role', 'Aircraft Type', 'Engine', 'Reg', 'Device', 'Type of Instruction',
  'From', 'To', 'Dep Time', 'Arr Time', 'Duration', 'TO Day', 'TO Night', 'LDG Day', 'LDG Night', 'Instr Appr',
  'SE', 'ME', 'PIC', 'Co-Pilot', 'Dual Received', 'Instructor', 'Cross-Country', 'Night', 'Actual Instrument',
  'Hood', 'Synthetic', 'Total Duration', 'Student', 'Remarks', 'Office Remark'];

/** Columns holding durations (formatted [h]:mm in the Sheet). */
export const DURATION_COLUMNS = ['Duration', 'SE', 'ME', 'PIC', 'Co-Pilot', 'Dual Received', 'Instructor', 'Cross-Country',
  'Night', 'Actual Instrument', 'Hood', 'Synthetic', 'Total Duration'].map((n) => SHEET_HEADER.indexOf(n));

const count = (v) => (v == null || v === '' ? '' : Number(v));
// Typed text must stay text in Sheets (USER_ENTERED would turn "=1+1", "- go", "1/2" or "007"
// into formulas, dates or numbers). A leading apostrophe is hidden by Sheets and keeps it literal.
const text = (v) => (v == null || v === '' ? '' : `'${v}`);

/**
 * Header + one row per entry, oldest first. Durations as "H:MM" text (Sheets reads them as durations
 * with USER_ENTERED), empty when zero. `fmt` changes the duration text (the CSV uses "HH:MM").
 */
export function entriesToSheetRows(entries, fmt = formatHM) {
  const t = (min) => (min ? fmt(min) : '');
  const sorted = [...(entries || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))
    || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  return [SHEET_HEADER, ...sorted.map((e) => {
    const c = computeColumns(e);
    return [
      e.date, text(e.stage), text(e.kind), text(e.role), text(e.aircraftType), text(e.engine), text(e.reg),
      text(e.device), text(e.instructionType), text(e.from), text(e.to), e.depTime, e.arrTime, t(e.durationMin),
      count(e.toDay), count(e.toNight), count(e.ldgDay), count(e.ldgNight), count(e.instrAppr),
      t(c.se), t(c.me), t(c.pic), t(c.copilot), t(c.dual), t(c.instructor), t(c.xc), t(c.night),
      t(c.actual), t(c.hood), t(c.synthetic), t(c.totalDuration), text(e.student), text(e.remarks), text(e.officeRemark),
    ].map((v) => (v == null ? '' : v));
  })];
}
