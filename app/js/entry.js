import { zeroColumns } from './columns.js';
import { stageFlags } from './stages.js';

const pad2 = (n) => String(n).padStart(2, '0');

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function makeId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Indonesian registration shorthand: "arb" → "PK-ARB", "pkarb" / "PK ARB" → "PK-ARB".
 * Anything else is only upper-cased (foreign or unusual registrations stay as typed).
 */
export function normalizeReg(input) {
  const s = String(input ?? '').trim().toUpperCase();
  const compact = s.replace(/[\s-]/g, '');
  if (/^[A-Z]{3}$/.test(compact)) return `PK-${compact}`;
  if (/^PK[A-Z]{3}$/.test(compact)) return `PK-${compact.slice(2)}`;
  return s;
}

export function newEntry(overrides = {}) {
  return {
    id: makeId(),
    date: todayLocal(),
    stage: '',
    kind: 'flight',
    role: 'instructor',
    aircraftType: '',
    engine: 'SE',
    reg: '',
    device: '',
    instructionType: '',
    from: 'WIRR',
    to: 'WIRR',
    depTime: '',
    arrTime: '',
    durationMin: 0,
    milesFlown: null,
    flightNo: '',
    toDay: null,
    toNight: null,
    ldgDay: null,
    ldgNight: null,
    instrAppr: null,
    hoodMin: 0,
    actualMin: 0,
    xcMin: 0,
    nightMin: 0,
    student: '',
    remarks: '',
    officeRemark: '',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

/** Fill the fields a stage decides; leaves TO/LDG, hood, remarks and people untouched. */
export function applyStage(entry, stage) {
  if (!stage) return entry;
  const flags = stageFlags(stage.code);
  const kind = stage.kind;
  const role = kind === 'sim' && (entry.role === 'pic' || entry.role === 'copilot') ? 'instructor' : entry.role;
  return {
    ...entry,
    stage: stage.code,
    kind,
    role,
    durationMin: stage.durationMin,
    xcMin: flags.nav ? stage.durationMin : 0,
    nightMin: flags.night ? stage.durationMin : 0,
  };
}

const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Logbook column values (minutes / counts) for one entry, per the PPIC-accepted rules. */
export function computeColumns(entry) {
  const c = zeroColumns();
  const d = n(entry.durationMin);
  const isSim = entry.kind === 'sim';

  c.toDay = n(entry.toDay);
  c.toNight = n(entry.toNight);
  c.ldgDay = n(entry.ldgDay);
  c.ldgNight = n(entry.ldgNight);
  c.instrAppr = n(entry.instrAppr);

  if (entry.engine === 'ME') c.me = d; else c.se = d;

  switch (entry.role) {
    case 'instructor':
      c.instructor = d;
      if (!isSim) c.pic = d;
      break;
    case 'student':
      c.dual = d;
      break;
    case 'pic':
      c.pic = d;
      break;
    case 'copilot':
      c.copilot = d;
      break;
    default:
      break;
  }

  c.xc = n(entry.xcMin);
  c.night = n(entry.nightMin);
  c.actual = n(entry.actualMin);
  c.hood = n(entry.hoodMin);
  if (isSim) c.synthetic = d; else c.totalDuration = d;
  return c;
}

export function validateEntry(entry) {
  const errors = [];
  const d = n(entry.durationMin);
  const isSim = entry.kind === 'sim';
  if (!entry.date) errors.push('Tanggal wajib diisi');
  if (!(d > 0)) errors.push('Durasi harus lebih dari 0');
  if (!String(entry.aircraftType ?? '').trim()) errors.push('Tipe pesawat wajib diisi');
  if (!isSim && !String(entry.reg ?? '').trim()) errors.push('Reg. pesawat wajib diisi');
  if (isSim && !String(entry.device ?? '').trim()) errors.push('Device simulator wajib diisi');
  if (isSim && (entry.role === 'pic' || entry.role === 'copilot')) errors.push('Peran PIC/Co-Pilot tidak berlaku untuk simulator');
  if (n(entry.hoodMin) + n(entry.actualMin) > d) errors.push('Hood + Actual melebihi durasi');
  if (n(entry.xcMin) > d) errors.push('Cross-country melebihi durasi');
  if (n(entry.nightMin) > d) errors.push('Night melebihi durasi');
  if (Boolean(entry.depTime) !== Boolean(entry.arrTime)) errors.push('Jam berangkat dan tiba harus diisi keduanya atau dikosongkan');
  return errors;
}
