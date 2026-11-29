import { openDb, listEntries, getKv, setKv, retryOnce, putEntry } from './db.js';
import { loadSettings, saveSettings } from './settings.js';
import { normalizeStageRows } from './stages.js';
import { fetchStageValues, shouldRefreshStages } from './stages-remote.js';
import { GOOGLE_CLIENT_ID, DRIVE_SCOPE } from './config.js';
import { createGoogleAuth } from './google-auth.js';
import { createDriveClient } from './drive.js';
import { syncToDrive, findRemoteBackup, syncBlockReason } from './drive-sync.js';
import { toast } from './ui/dom.js';
import { watchInstallPrompt, onInstallChange } from './ui/install.js';
import * as home from './ui/home.js';
import * as entryForm from './ui/entry-form.js';
import * as recap from './ui/recap.js';
import * as settings from './ui/settings-view.js';

const state = { db: null, settings: null, entries: [], stages: [] };
const views = { home, entryForm, recap, settings };
let syncing = false;

const googleAuth = createGoogleAuth({ clientId: GOOGLE_CLIENT_ID, scope: DRIVE_SCOPE });
const drive = createDriveClient({
  auth: {
    getToken: (opts) => googleAuth.getToken({ ...opts, hint: state.settings?.drive?.email }),
    clear: () => googleAuth.clear(),
  },
});

async function saveDrive(patch) {
  const latest = await dbCall((db) => loadSettings(db));
  await dbCall((db) => saveSettings(db, { ...latest, ...patch }));
  await refresh();
}

async function loadStages() {
  const cached = await getKv(state.db, 'stages');
  if (Array.isArray(cached) && cached.length > 1) return normalizeStageRows(cached);
  const res = await fetch('data/stages-snapshot.json');
  return normalizeStageRows((await res.json()).values);
}

/** Pull the shared Stage Database (public CSV) at most once a day; failures keep the cached list. */
async function refreshStagesInBackground(force = false) {
  try {
    const last = await dbCall((db) => getKv(db, 'stagesFetchedAt'));
    if (!force && !shouldRefreshStages(last)) return false;
    const values = await fetchStageValues();
    await dbCall((db) => setKv(db, 'stages', values));
    await dbCall((db) => setKv(db, 'stagesFetchedAt', new Date().toISOString()));
    state.stages = normalizeStageRows(values);
    return true;
  } catch (err) {
    if (force) throw err;
    return false;
  }
}

async function reopenDb() {
  try { state.db?.close(); } catch { /* already closed */ }
  state.db = await openDb();
}

/** Run a database call; reconnect once if iOS dropped the IndexedDB connection. */
function dbCall(fn) {
  return retryOnce(() => fn(state.db), reopenDb);
}

async function refresh() {
  state.settings = await dbCall((db) => loadSettings(db));
  state.entries = await dbCall((db) => listEntries(db));
}

function parseRoute(hash) {
  const parts = (hash || '#/').replace(/^#\/?/, '').split('/');
  return { name: parts[0] || 'home', param: parts[1] ? decodeURIComponent(parts[1]) : null };
}

const actions = {
  refresh,
  dbCall,
  navigate(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  },
  toast,
  /** Must be called from a tap: it may open the Google login window. */
  async sync() {
    const s = state.settings;
    if (!s.drive) {
      toast('Sambungkan Google Drive di Pengaturan dulu.', { error: true });
      actions.navigate('#/settings');
      return;
    }
    const blocked = syncBlockReason(state.entries.length);
    if (blocked) {
      toast(blocked, { error: true, ms: 8000 });
      return;
    }
    if (syncing) {
      toast('Synchronize masih berjalan…');
      return;
    }
    syncing = true;
    toast('Synchronize berjalan…', { ms: 30000 });
    try {
      let result;
      try {
        result = await syncToDrive({ entries: state.entries, settings: s, drive });
      } catch (err) {
        if (err.code !== 'REMOTE_HAS_MORE') throw err;
        const n = err.missing.length;
        if (window.confirm(`Di Google Drive ada ${n} penerbangan yang tidak ada di HP ini.\n\nOK: ambil ${n} penerbangan itu ke HP dulu, lalu Synchronize (disarankan).\nBatal: pilihan lain.`)) {
          for (const e of err.missing) await dbCall((db) => putEntry(db, e));
          await refresh();
          result = await syncToDrive({ entries: state.entries, settings: s, drive });
        } else if (window.confirm(`Hapus ${n} penerbangan itu dari backup Drive dan ganti dengan isi HP ini?\n\nPilih ini hanya kalau penerbangan itu memang sengaja dihapus dari HP.`)) {
          result = await syncToDrive({ entries: state.entries, settings: s, drive, allowMissing: true });
        } else {
          toast('Synchronize dibatalkan. Backup di Drive tidak diubah.');
          return;
        }
      }
      // Re-read settings: they may have been edited (or Drive disconnected) while the upload ran.
      const latest = await dbCall((db) => loadSettings(db));
      if (latest.drive) await saveDrive({ drive: { ...latest.drive, ...result.ids }, lastSyncAt: result.savedAt });
      toast('Synchronize selesai. Google Sheet dan backup di Drive sudah diperbarui.');
      await render();
    } catch (err) {
      toast(`Synchronize gagal: ${err.message}`, { error: true, ms: 8000 });
    } finally {
      syncing = false;
    }
  },

  /**
   * Connect Google Drive (from a tap). Creates or finds this app's files and offers to restore
   * when the phone is empty and Drive already holds a backup. Returns the backup text, if any.
   */
  async connectDrive() {
    const email = await drive.userEmail();
    const { ids, text } = await findRemoteBackup({ settings: state.settings, drive });
    await saveDrive({ drive: { ...ids, email } });
    return text;
  },

  async disconnectDrive() {
    await googleAuth.revoke();
    await saveDrive({ drive: null });
  },

  /** Latest backup text in Drive (from a tap), or null. */
  async fetchDriveBackup() {
    if (!state.settings.drive) throw new Error('Sambungkan Google Drive dulu.');
    const ids = await drive.ensureFiles(state.settings.drive);
    return drive.readBackup(ids);
  },
  async reloadStages() {
    await refreshStagesInBackground(true);
    return state.stages.length;
  },
};

async function render() {
  const route = parseRoute(location.hash);
  const viewName = { '': 'home', home: 'home', add: 'entryForm', edit: 'entryForm', recap: 'recap', settings: 'settings' }[route.name] || 'home';
  const view = views[viewName] || views.home;
  document.body.classList.toggle('no-fab', viewName !== 'home');
  const tab = viewName === 'home' ? 'home' : viewName;
  document.querySelectorAll('.tabbar a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const root = document.getElementById('view');
  try {
    await view.render(root, state, actions, route);
  } catch (err) {
    console.error(err);
    toast(`Terjadi kesalahan: ${err.message}`, { error: true });
  }
  window.scrollTo(0, 0);
}

export function registerView(name, mod) {
  views[name] = mod;
}

function setupOffline() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker gagal didaftarkan', err));
  }
  // Ask the browser not to evict our data (IndexedDB) under storage pressure.
  navigator.storage?.persist?.().catch(() => {});
}

async function start() {
  watchInstallPrompt();
  onInstallChange(() => { if (parseRoute(location.hash).name === 'home') render(); });
  setupOffline();
  state.db = await openDb();
  await refresh();
  state.stages = await loadStages();
  window.addEventListener('hashchange', render);
  await render();
  refreshStagesInBackground();
  // Load the Google login script early: on iOS a tap can only open the login window right away.
  googleAuth.preload();
  window.addEventListener('online', () => googleAuth.preload());
}

start().catch((err) => {
  console.error(err);
  document.getElementById('view').textContent = `Aplikasi gagal dibuka: ${err.message}`;
});

export { state, actions };
