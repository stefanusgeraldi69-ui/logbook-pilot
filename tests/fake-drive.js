// In-memory stand-in for the Drive v3 / Sheets v4 REST endpoints used by app/js/drive.js.
export function createFakeDrive({ unauthorizedTimes = 0, email = 'pilot@example.com' } = {}) {
  const files = new Map();
  const sheets = new Map();
  const log = [];
  let nextId = 1;
  let unauthorized = unauthorizedTimes;

  const json = (status, body) => ({
    ok: status >= 200 && status < 300, status,
    json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  });

  function create(meta, content = '') {
    const id = `f${nextId++}`;
    const file = { id, trashed: false, parents: [], appProperties: {}, ...meta, content };
    files.set(id, file);
    if (meta.mimeType === 'application/vnd.google-apps.spreadsheet') sheets.set(id, { values: [], batch: [] });
    return file;
  }

  function query(q) {
    let list = [...files.values()].filter((f) => !f.trashed);
    const role = q.match(/key='logbookPilot' and value='([^']+)'/);
    if (role) list = list.filter((f) => f.appProperties?.logbookPilot === role[1]);
    const name = q.match(/name='([^']+)'/);
    if (name) list = list.filter((f) => f.name === name[1]);
    const parent = q.match(/'([^']+)' in parents/);
    if (parent) list = list.filter((f) => f.parents.includes(parent[1]));
    return list;
  }

  async function fetchImpl(input, init = {}) {
    const method = (init.method || 'GET').toUpperCase();
    const url = new URL(input);
    const auth = (init.headers && (init.headers.Authorization || init.headers.authorization)) || '';
    log.push(`${method} ${url.pathname}`);
    if (!auth.startsWith('Bearer ')) return json(401, { error: { code: 401 } });
    if (unauthorized > 0) { unauthorized--; return json(401, { error: { code: 401, message: 'expired' } }); }

    let m;
    if (url.pathname === '/drive/v3/about') return json(200, { user: { emailAddress: email } });
    if (url.pathname === '/drive/v3/files' && method === 'GET') {
      return json(200, { files: query(url.searchParams.get('q') || '').map((f) => ({ id: f.id, name: f.name })) });
    }
    if (url.pathname === '/drive/v3/files' && method === 'POST') {
      const f = create(JSON.parse(init.body));
      return json(200, { id: f.id });
    }
    if ((m = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/)) && method === 'GET') {
      const f = files.get(m[1]);
      if (!f) return json(404, { error: { code: 404 } });
      if (url.searchParams.get('alt') === 'media') return json(200, f.content);
      return json(200, { id: f.id, trashed: f.trashed });
    }
    if (url.pathname === '/upload/drive/v3/files' && method === 'POST') {
      const meta = JSON.parse(await init.body.get('metadata').text());
      const content = await init.body.get('file').text();
      const f = create(meta, content);
      return json(200, { id: f.id });
    }
    if ((m = url.pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/)) && method === 'PATCH') {
      const f = files.get(m[1]);
      if (!f) return json(404, { error: { code: 404 } });
      f.content = String(init.body);
      return json(200, { id: f.id });
    }
    if ((m = url.pathname.match(/^\/v4\/spreadsheets\/([^/:]+):batchUpdate$/)) && method === 'POST') {
      const s = sheets.get(m[1]);
      const body = JSON.parse(init.body);
      // Like Google: a new sheet has 26 columns, and every request is checked in order against the grid.
      let columns = s.columnCount || 26;
      for (const [i, r] of body.requests.entries()) {
        const props = r.updateSheetProperties?.properties;
        if (props?.gridProperties?.columnCount) columns = props.gridProperties.columnCount;
        const range = r.repeatCell?.range;
        if (range && (range.endColumnIndex ?? 0) > columns) {
          return json(400, { error: { message: `Invalid requests[${i}].repeatCell: Range exceeds grid limits` } });
        }
      }
      s.columnCount = columns;
      s.batch.push(body);
      return json(200, {});
    }
    if ((m = url.pathname.match(/^\/v4\/spreadsheets\/([^/]+)\/values\/(.+):clear$/)) && method === 'POST') {
      const s = sheets.get(m[1]);
      if (!s || files.get(m[1])?.trashed) return json(404, { error: { code: 404 } });
      s.values = [];
      return json(200, {});
    }
    if ((m = url.pathname.match(/^\/v4\/spreadsheets\/([^/]+)\/values\/(.+)$/)) && method === 'PUT') {
      const s = sheets.get(m[1]);
      if (!s) return json(404, { error: { code: 404 } });
      s.values = JSON.parse(init.body).values;
      s.valueInputOption = url.searchParams.get('valueInputOption');
      return json(200, {});
    }
    return json(400, { error: { message: `fake: unhandled ${method} ${url.pathname}` } });
  }

  return { fetchImpl, files, sheets, log, create, trash: (id) => { files.get(id).trashed = true; }, remove: (id) => files.delete(id) };
}

export function fakeAuth() {
  let n = 0;
  const auth = {
    cleared: 0,
    async getToken() { n++; return `tok${n}`; },
    clear() { auth.cleared++; },
  };
  return auth;
}
