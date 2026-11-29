import { openDb, listEntries, getKv, setKv, retryOnce } from './db.js';
import { loadSettings, saveSettings } from './settings.js';
import { normalizeStageRows } from './stages.js';
import { createSyncClient, syncBlockReason } from './sync.js';
import { fetchStageValues, shouldRefreshStages } from './stages-remote.js';
import { serializeBackup, entriesToCsv } from './backup.js';
import { toast } from './ui/dom.js';
import * as home from './ui/home.js';
import * as entryForm from './ui/entry-form.js';
import * as recap from './ui/recap.js';
import * as settings from './ui/settings-view.js';

const state = { db: null, settings: null, entries: [], stages: [] };
const views = { home, entryForm, recap, settings };
let syncing = false;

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
  async sync() {
    const s = state.settings;
    if (!s.syncUrl || !s.syncToken) {
      toast('Isi URL dan token Synchronize di Pengaturan dulu.', { error: true });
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
    toast('Synchronize berjalan…', { ms: 20000 });
    try {
      const client = createSyncClient({ url: s.syncUrl, token: s.syncToken });
      const { savedAt } = await client.pushBackup(serializeBackup(state.entries, s), entriesToCsv(state.entries));
      // Re-read settings: they may have been edited while the upload was running.
      const latest = await dbCall((db) => loadSettings(db));
      await dbCall((db) => saveSettings(db, { ...latest, lastSyncAt: savedAt || new Date().toISOString() }));
      try {
        const values = await client.fetchStages();
        if (Array.isArray(values) && values.length > 1) {
          await dbCall((db) => setKv(db, 'stages', values));
          state.stages = normalizeStageRows(values);
        }
      } catch {
        // Backup already saved; a failed stage refresh keeps the cached list.
      }
      await refresh();
      toast('Synchronize selesai. Data tersimpan di folder Logbook Pilot.');
      await render();
    } catch (err) {
      toast(`Synchronize gagal: ${err.message}`, { error: true });
    } finally {
      syncing = false;
    }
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
  setupOffline();
  state.db = await openDb();
  await refresh();
  state.stages = await loadStages();
  window.addEventListener('hashchange', render);
  await render();
  refreshStagesInBackground();
}

start().catch((err) => {
  console.error(err);
  document.getElementById('view').textContent = `Aplikasi gagal dibuka: ${err.message}`;
});

export { state, actions };
