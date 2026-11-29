import { parseStageTime } from './time.js';

const NIGHT = new Set(['E', 'EC']);
const NAV = new Set(['F', 'FS', 'FI', 'FC']);
const INSTRUMENT = new Set(['C', 'CI', 'CC', 'D', 'DI', 'DC', 'II', 'RI', 'IC', 'RC', 'R']);

/** Turn raw Stage Database rows (header first) into stage objects. */
export function normalizeStageRows(values) {
  return (values || []).slice(1)
    .map((row) => row || [])
    .filter((row) => String(row[0] ?? '').trim())
    .map(([code, category, time, name, equipment, typeTraining]) => ({
      code: String(code).trim(),
      kind: String(category ?? '').trim().toLowerCase() === 'simulator' ? 'sim' : 'flight',
      durationMin: parseStageTime(time),
      name: String(name ?? '').trim(),
      equipment: String(equipment ?? '').trim(),
      typeTraining: String(typeTraining ?? '').trim(),
    }));
}

/** Leading letters of a stage code: "CC27" -> "CC", "PR-1" -> "PR". */
export function stagePrefix(code) {
  const m = String(code ?? '').toUpperCase().match(/^[A-Z]+/);
  return m ? m[0] : '';
}

export function stageFlags(code) {
  const p = stagePrefix(code);
  return { night: NIGHT.has(p), nav: NAV.has(p), instrument: INSTRUMENT.has(p) };
}

export function findStage(stages, code) {
  const c = String(code ?? '').trim().toUpperCase();
  return (stages || []).find((s) => s.code.toUpperCase() === c);
}
