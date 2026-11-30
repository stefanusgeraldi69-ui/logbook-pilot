import { test, eq, rejects } from './harness.js';
import { parseCsv, fetchStageValues, shouldRefreshStages } from '../app/js/stages-remote.js';

test('parseCsv: kutip, koma, kutip ganda, CRLF', () => {
  eq(parseCsv('a,"b, c"\r\n"x ""y""",z\n'), [['a', 'b, c'], ['x "y"', 'z']]);
  eq(parseCsv('h1,h2\nv1,"multi\nline"'), [['h1', 'h2'], ['v1', 'multi\nline']]);
});

test('fetchStageValues menolak CSV tanpa baris stage', async () => {
  const fake = (text) => async () => ({ ok: true, text: async () => text });
  eq(await fetchStageValues(fake('Stage,Category\nAS1,Flight\n')), [['Stage', 'Category'], ['AS1', 'Flight']]);
  await rejects(() => fetchStageValues(fake('Stage,Category\n')), 'The stage list is empty');
  await rejects(() => fetchStageValues(fake('<html>\n<body>error</body>\n</html>\n')), 'Stage list not recognised');
  await rejects(() => fetchStageValues(async () => ({ ok: false, status: 403, text: async () => '' })), 'Could not fetch the stage list');
});

test('shouldRefreshStages: sekali per hari', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  eq(shouldRefreshStages(null, now), true);
  eq(shouldRefreshStages('2026-11-29T13:00:00Z', now), false);
  eq(shouldRefreshStages('2026-11-29T11:00:00Z', now), true);
});
