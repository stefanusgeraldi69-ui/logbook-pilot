import { test, eq } from './harness.js';
import { normalizeStageRows, stagePrefix, stageFlags, findStage } from '../app/js/stages.js';

test('normalize', () => {
  const s = normalizeStageRows([['Stage', 'Category', 'Time (Hrs)', 'Stage Name', 'Equipment', 'Type Training'],
    ['RC3', 'Simulator', '01.00', 'RADIO INSTRUMENT EXERCISE', 'FTD Airplane Single Engine Land', 'Dual Simulator'],
    ['', '', '', '', '', ''],
    ['B5', 'Flight', '01.15', 'VISUAL AREA EXERCISE', 'Airplane Single Engine Land', 'Dual Flight']]);
  eq(s.length, 2); eq(s[0].kind, 'sim'); eq(s[1].durationMin, 75); eq(s[1].code, 'B5');
});

test('prefix dan flags', () => {
  eq(stagePrefix('CC27'), 'CC'); eq(stagePrefix('PR-1'), 'PR');
  eq(stageFlags('EC3'), { night: true, nav: false, instrument: false });
  eq(stageFlags('FC2'), { night: false, nav: true, instrument: false });
  eq(stageFlags('FIC3'), { night: false, nav: false, instrument: false });
  eq(stageFlags('RI4'), { night: false, nav: false, instrument: true });
  eq(stageFlags('CE1'), { night: false, nav: false, instrument: false });
});

test('snapshot memuat stage yang sudah dikoreksi', async () => {
  const { values } = await (await fetch('../app/data/stages-snapshot.json')).json();
  const s = normalizeStageRows(values);
  eq(findStage(s, 'BC12').typeTraining, 'Solo Flight');
  eq(findStage(s, 'RC5').equipment, 'FTD Airplane Single Engine Land');
});
