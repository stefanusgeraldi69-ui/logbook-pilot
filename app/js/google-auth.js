// Google sign-in with Google Identity Services (token model). The access token lives in memory only.
//
// iOS only lets a tap open the login window for a short moment, so the Google script must already be
// loaded when the user taps: call preload() at start-up. A tap before it is ready fails fast and asks
// the user to tap again, instead of waiting for the network inside the tap.

const GIS_URL = 'https://accounts.google.com/gsi/client';
const NEED_LOGIN = 'Perlu login Google. Ketuk Synchronize atau Sambungkan Google Drive.';
const FAILED = 'Login Google dibatalkan atau gagal. Coba lagi.';
const NO_SCRIPT = 'Tidak bisa memuat login Google. Periksa koneksi internet.';
const LOADING = 'Login Google sedang dimuat, ketuk sekali lagi.';

function defaultLoader(timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) { resolve(window.google.accounts.oauth2); return; }
    const s = document.createElement('script');
    const timer = setTimeout(() => { s.remove(); reject(new Error(NO_SCRIPT)); }, timeoutMs);
    s.src = GIS_URL;
    s.async = true;
    s.onload = () => {
      clearTimeout(timer);
      if (window.google?.accounts?.oauth2) resolve(window.google.accounts.oauth2); else reject(new Error(NO_SCRIPT));
    };
    s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error(NO_SCRIPT)); };
    document.head.appendChild(s);
  });
}

export function createGoogleAuth({ clientId, scope, loadGis = defaultLoader, now = () => Date.now(), timeoutMs = 120000 }) {
  let token = null;
  let expiresAt = 0;
  let oauth2 = null;
  let loading = null;
  let loadFailed = false;
  let pending = null;

  /** Load the Google script once; safe to call repeatedly. */
  function preload() {
    if (oauth2) return Promise.resolve();
    if (!loading) {
      loading = Promise.resolve()
        .then(() => loadGis())
        .then((o) => { oauth2 = o; loadFailed = false; })
        .catch(() => { loadFailed = true; })
        .finally(() => { loading = null; });
    }
    return loading;
  }

  function request(hint) {
    return new Promise((resolve, reject) => {
      let done = false;
      const finish = (fn, value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        fn(value);
      };
      // A login window that never answers (closed without notice) must not block every later tap.
      const timer = setTimeout(() => finish(reject, new Error(FAILED)), timeoutMs);
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope,
        callback: (resp) => {
          if (!resp || resp.error || !resp.access_token) { finish(reject, new Error(FAILED)); return; }
          token = resp.access_token;
          expiresAt = now() + (Number(resp.expires_in) || 3600) * 1000 - 60000;
          finish(resolve, token);
        },
        error_callback: () => finish(reject, new Error(FAILED)),
      });
      client.requestAccessToken({ prompt: '', ...(hint ? { login_hint: hint } : {}) });
    });
  }

  return {
    preload,

    /** A valid access token; asks Google only when interactive (must run inside a user tap). */
    async getToken({ interactive = false, hint } = {}) {
      if (token && now() < expiresAt) return token;
      if (!interactive) throw new Error(NEED_LOGIN);
      if (!oauth2) {
        const wasFailed = loadFailed;
        preload();
        throw new Error(wasFailed ? NO_SCRIPT : LOADING);
      }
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
      if (!old || !oauth2) return;
      await new Promise((resolve) => {
        try { oauth2.revoke(old, resolve); } catch { resolve(); }
      });
    },
  };
}
