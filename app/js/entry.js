import { zeroColumns } from './columns.js';
import { stageFlags, findStage } from './stages.js';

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
  if (!entry.date) errors.push('Date is required');
  if (!(d > 0)) errors.push('Duration must be more than 0');
  if (!String(entry.aircraftType ?? '').trim()) errors.push('Aircraft type is required');
  if (!isSim && !String(entry.reg ?? '').trim()) errors.push('Aircraft registration is required');
  if (isSim && !String(entry.device ?? '').trim()) errors.push('Simulator device is required');
  if (isSim && (entry.role === 'pic' || entry.role === 'copilot')) errors.push('PIC/Co-Pilot does not apply to the simulator');
  if (n(entry.hoodMin) + n(entry.actualMin) > d) errors.push('Hood + Actual is more than the duration');
  if (n(entry.xcMin) > d) errors.push('Cross-country is more than the duration');
  if (n(entry.nightMin) > d) errors.push('Night is more than the duration');
  for (const [k, label] of [['depTime', 'Departure'], ['arrTime', 'Arrival']]) {
    if (entry[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry[k])) errors.push(`${label} time must be 24-hour UTC, e.g. 01:30`);
  }
  if (Boolean(entry.depTime) !== Boolean(entry.arrTime)) errors.push('Fill in both departure and arrival time, or leave both empty');
  return errors;
}

/** Label of the "other person" field, which depends on the role flown. */
export function personLabel(role) {
  switch (role) {
    case 'student': return 'Instructor name';
    case 'copilot': return 'PIC name';
    case 'pic': return '2nd pilot (leave empty if solo)';
    default: return 'Student / 2nd pilot';
  }
}

/** A flight logged as PIC with nobody else named: a solo flight. */
export function isSolo(entry) {
  return entry?.kind !== 'sim' && entry?.role === 'pic' && !String(entry.student ?? '').trim();
}

/** What was flown, from the stage name: "CIRCUIT EXERCISE" -> "CIRCUIT", "NAVIGATION CROSS COUNTRY" -> "CROSS COUNTRY". */
function exerciseOf(name) {
  const s = String(name ?? '').toUpperCase().replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.includes('CROSS COUNTRY')) return 'CROSS COUNTRY';
  if (s.includes('CIRCUIT')) return 'CIRCUIT';
  if (s.includes('NIGHT')) return 'NIGHT';
  return s.replace(/(\s+(EXERCISE|FLIGHT|TRAINING))+$/, '').trim();
}

/**
 * Logbook text for a solo flight: "SOLO FLIGHT CIRCUIT", "SOLO SUPERVISED FLIGHT CROSS COUNTRY".
 * The first part is the stage's Type Training when that is a solo type, else "SOLO FLIGHT".
 */
export function soloText(entry, stages) {
  const stage = findStage(stages, entry.stage);
  let head = String(stage?.typeTraining ?? '').toUpperCase().replace(/\bSUPERVISE\b/, 'SUPERVISED').replace(/\s+/g, ' ').trim();
  if (!head.startsWith('SOLO')) head = 'SOLO FLIGHT';
  const what = exerciseOf(stage?.name);
  return what && !head.includes(what) ? `${head} ${what}` : head;
}

/** Remarks column of the personal logbook: solo text or the other pilot's name, then the user's remarks. */
export function logbookRemark(entry, stages) {
  let lead = '';
  if (isSolo(entry)) lead = soloText(entry, stages);
  else if (entry.role !== 'instructor') lead = String(entry.student ?? '').trim();
  return [lead, String(entry.remarks ?? '').trim()].filter(Boolean).join(' · ');
}
