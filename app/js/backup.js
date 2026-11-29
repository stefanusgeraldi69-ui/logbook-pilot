import { computeColumns } from './entry.js';
import { formatHHMM } from './time.js';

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

/** Full backup as JSON text. Sync URL, token and sync time stay on the phone. */
export function serializeBackup(entries, settings, now = new Date()) {
  const { syncUrl, syncToken, lastSyncAt, ...safeSettings } = settings || {};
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

/** Settings after a restore: everything from the backup, but this phone's sync URL, token and sync time. */
export function mergeRestoredSettings(current, restored) {
  return {
    ...(restored || {}),
    syncUrl: current?.syncUrl ?? '',
    syncToken: current?.syncToken ?? '',
    lastSyncAt: current?.lastSyncAt ?? null,
  };
}

const HEADER = ['Date', 'Stage', 'Kind', 'Role', 'Aircraft Type', 'Engine', 'Reg', 'Device', 'Type of Instruction',
  'From', 'To', 'Dep Time', 'Arr Time', 'Duration', 'TO Day', 'TO Night', 'LDG Day', 'LDG Night', 'Instr Appr',
  'SE', 'ME', 'PIC', 'Co-Pilot', 'Dual Received', 'Instructor', 'Cross-Country', 'Night', 'Actual Instrument',
  'Hood', 'Synthetic', 'Total Duration', 'Student', 'Remarks', 'Office Remark'];

function csvField(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const hm = (min) => (min ? formatHHMM(min) : '');

export function entriesToCsv(entries) {
  const lines = [HEADER.join(',')];
  const sorted = [...(entries || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  for (const e of sorted) {
    const c = computeColumns(e);
    lines.push([
      e.date, e.stage, e.kind, e.role, e.aircraftType, e.engine, e.reg, e.device, e.instructionType,
      e.from, e.to, e.depTime, e.arrTime, hm(e.durationMin),
      e.toDay ?? '', e.toNight ?? '', e.ldgDay ?? '', e.ldgNight ?? '', e.instrAppr ?? '',
      hm(c.se), hm(c.me), hm(c.pic), hm(c.copilot), hm(c.dual), hm(c.instructor), hm(c.xc), hm(c.night),
      hm(c.actual), hm(c.hood), hm(c.synthetic), hm(c.totalDuration), e.student, e.remarks, e.officeRemark,
    ].map(csvField).join(','));
  }
  return `${lines.join('\n')}\n`;
}
