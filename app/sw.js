// Offline support: precache the app shell, serve from cache, refresh the cache in the background.
// The deploy workflow replaces CACHE_VERSION with the commit SHA, so each release is cached as one set.
const CACHE_VERSION = 'dev';
const CACHE = `logbook-${CACHE_VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'vendor/jspdf.umd.min.js', 'fonts/b612-400.woff2', 'fonts/b612-700.woff2', 'data/stages-snapshot.json',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'img/logo-kemenhub.png', 'img/logo-ppi.png',
  'js/app.js', 'js/backup.js', 'js/columns.js', 'js/db.js', 'js/entry.js', 'js/pdf-office.js', 'js/pdf-personal.js',
  'js/pdf-util.js', 'js/report-office.js', 'js/report-personal.js', 'js/settings.js', 'js/share.js', 'js/stages.js',
  'js/time.js', 'js/totals.js', 'js/config.js', 'js/google-auth.js', 'js/drive.js', 'js/drive-sync.js',
  'js/sheet-rows.js', 'js/stages-remote.js', 'privacy.html',
  'js/ui/dom.js', 'js/ui/duration-field.js', 'js/ui/entry-form.js', 'js/ui/format.js', 'js/ui/home.js', 'js/ui/install.js',
  'js/ui/opening.js', 'js/ui/period.js', 'js/ui/recap.js', 'js/ui/settings-view.js',
];

// During local development (CACHE_VERSION 'dev') skip caching so edits show up immediately.
const DEV = CACHE_VERSION === 'dev';

self.addEventListener('install', (event) => {
  if (DEV) { self.skipWaiting(); return; }
  event.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('logbook-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Only same-origin GETs; Google sign-in, Drive and Sheets calls always go to the network.
  if (DEV || req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Only the app shell (scope root or index.html) is served from the cached index; other pages
  // (privacy.html, login test) are fetched as themselves.
  const scopePath = new URL(self.registration.scope).pathname;
  const isShell = req.mode === 'navigate' && (url.pathname === scopePath || url.pathname === `${scopePath}index.html`);

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = isShell ? 'index.html' : req;
    const cached = await cache.match(key, { ignoreSearch: true });
    if (cached) return cached;
    // Not precached: go to the network and keep a copy (except one-off pages).
    const res = await fetch(req).catch(() => null);
    if (res && res.ok && (isShell || req.mode !== 'navigate')) cache.put(key, res.clone());
    return res || new Response('Offline', { status: 503, statusText: 'Offline' });
  })());
});
