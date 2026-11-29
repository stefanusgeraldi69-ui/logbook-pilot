// Client for the user's Google Apps Script Web App (see apps-script/Code.gs).

const OFFLINE = 'Tidak bisa terhubung ke server sync';

/** Why a sync must not run now, or null. An empty phone must never overwrite the Drive backup. */
export function syncBlockReason(entryCount) {
  if (!entryCount) {
    return 'Belum ada penerbangan di HP ini. Kalau baru ganti HP atau data hilang, Pulihkan dari backup dulu di Pengaturan supaya backup di Drive tidak tertimpa data kosong.';
  }
  return null;
}

export function createSyncClient({ url, token, fetchImpl = (...a) => fetch(...a) }) {
  async function call(input, init) {
    let body;
    try {
      const res = await fetchImpl(input, init);
      body = await res.json();
    } catch {
      throw new Error(OFFLINE);
    }
    if (!body || body.ok !== true) throw new Error((body && body.error) || 'Server sync menolak permintaan');
    return body;
  }

  const getUrl = (action) => `${url}${url.includes('?') ? '&' : '?'}action=${action}&token=${encodeURIComponent(token)}`;

  return {
    async fetchStages() {
      return (await call(getUrl('stages'))).values;
    },
    async fetchLatestBackup() {
      return (await call(getUrl('backup'))).backup;
    },
    async pushBackup(backupText, csv) {
      // No custom headers: a text/plain body avoids a CORS preflight that Apps Script cannot answer.
      const body = await call(url, { method: 'POST', body: JSON.stringify({ token, action: 'sync', backup: backupText, csv }) });
      return { savedAt: body.savedAt };
    },
  };
}
