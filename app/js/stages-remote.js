import { STAGE_CSV_URL } from './config.js';

/** RFC 4180 CSV parser: quoted fields, doubled quotes, commas and line breaks inside quotes, CRLF. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Stage Database rows (header first) from the public CSV export. */
export async function fetchStageValues(fetchImpl = (...a) => fetch(...a)) {
  let res;
  try {
    res = await fetchImpl(STAGE_CSV_URL);
  } catch {
    throw new Error('Could not fetch the stage list (offline?)');
  }
  if (!res.ok) throw new Error(`Could not fetch the stage list (HTTP ${res.status})`);
  const values = parseCsv(await res.text()).filter((r) => r.some((v) => String(v).trim()));
  if (String(values[0]?.[0] ?? '').trim() !== 'Stage') throw new Error('Stage list not recognised (the first column must be "Stage")');
  if (values.length < 2) throw new Error('The stage list is empty');
  return values;
}

/** Refresh the stage list at most once a day. */
export function shouldRefreshStages(lastFetchedAt, now = new Date()) {
  if (!lastFetchedAt) return true;
  return now.getTime() - new Date(lastFetchedAt).getTime() >= 24 * 3600 * 1000;
}
