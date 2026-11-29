// Google sign-in with Google Identity Services (token model). The access token lives in memory only.

const GIS_URL = 'https://accounts.google.com/gsi/client';
const NEED_LOGIN = 'Perlu login Google. Ketuk Synchronize atau Sambungkan Google Drive.';
const FAILED = 'Login Google dibatalkan atau gagal. Coba lagi.';
const NO_SCRIPT = 'Tidak bisa memuat login Google. Periksa koneksi internet.';

function defaultLoader() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) { resolve(window.google.accounts.oauth2); return; }
    const s = document.createElement('script');
    s.src = GIS_URL;
    s.async = true;
    s.onload = () => (window.google?.accounts?.oauth2 ? resolve(window.google.accounts.oauth2) : reject(new Error(NO_SCRIPT)));
    s.onerror = () => { s.remove(); reject(new Error(NO_SCRIPT)); };
    document.head.appendChild(s);
  });
}

export function createGoogleAuth({ clientId, scope, loadGis = defaultLoader, now = () => Date.now() }) {
  let token = null;
  let expiresAt = 0;
  let pending = null;

  async function request(hint) {
    let oauth2;
    try {
      oauth2 = await loadGis();
    } catch {
      throw new Error(NO_SCRIPT);
    }
    return new Promise((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope,
        callback: (resp) => {
          if (!resp || resp.error || !resp.access_token) { reject(new Error(FAILED)); return; }
          token = resp.access_token;
          expiresAt = now() + (Number(resp.expires_in) || 3600) * 1000 - 60000;
          resolve(token);
        },
        error_callback: () => reject(new Error(FAILED)),
      });
      client.requestAccessToken({ prompt: '', ...(hint ? { hint } : {}) });
    });
  }

  return {
    /** Load the Google script early so a later tap can open the login window right away. */
    preload() {
      return loadGis().catch(() => {});
    },
    /** A valid access token; asks Google only when interactive (must run inside a user tap). */
    async getToken({ interactive = false, hint } = {}) {
      if (token && now() < expiresAt) return token;
      if (!interactive) throw new Error(NEED_LOGIN);
      if (!pending) pending = request(hint).finally(() => { pending = null; });
      return pending;
    },
    clear() {
      token = null;
      expiresAt = 0;
    },
    async revoke() {
      const old = token;
      token = null;
      expiresAt = 0;
      if (!old) return;
      try {
        const oauth2 = await loadGis();
        await new Promise((resolve) => oauth2.revoke(old, resolve));
      } catch {
        // Revoking is best effort; the token expires within the hour anyway.
      }
    },
  };
}
