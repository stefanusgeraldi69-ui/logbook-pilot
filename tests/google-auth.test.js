import { test, eq, rejects } from './harness.js';
import { createGoogleAuth } from '../app/js/google-auth.js';

/** Fake google.accounts.oauth2 that answers every requestAccessToken with `reply()` (null = never answers). */
function fakeGis(reply) {
  const calls = [];
  const oauth2 = {
    initTokenClient(cfg) {
      return {
        requestAccessToken(opts) {
          calls.push(opts);
          const r = reply(calls.length);
          if (r == null) return;
          setTimeout(() => (r.error_callback ? cfg.error_callback(r.error_callback) : cfg.callback(r)), 0);
        },
      };
    },
    revoke(token, done) { calls.push({ revoked: token }); done && done(); },
  };
  let loads = 0;
  return { calls, get loads() { return loads; }, load: async () => { loads++; return oauth2; } };
}

async function ready(opts) {
  const auth = createGoogleAuth({ clientId: 'c', scope: 's', ...opts });
  await auth.preload();
  return auth;
}

test('token dipakai ulang sampai hampir kedaluwarsa; login_hint diteruskan', async () => {
  let t = 0;
  const gis = fakeGis((n) => ({ access_token: `tok${n}`, expires_in: 3600 }));
  const auth = await ready({ loadGis: gis.load, now: () => t });
  eq(await auth.getToken({ interactive: true }), 'tok1');
  t = 30 * 60 * 1000;
  eq(await auth.getToken({ interactive: true }), 'tok1');
  t = 3600 * 1000;
  eq(await auth.getToken({ interactive: true, hint: 'a@b.c' }), 'tok2');
  eq(gis.calls.length, 2);
  eq(gis.calls[1].login_hint, 'a@b.c');
  auth.clear();
  eq(await auth.getToken({ interactive: true }), 'tok3');
});

test('skrip Google belum siap saat diketuk: gagal cepat, memuat di belakang, ketukan berikutnya jalan', async () => {
  const gis = fakeGis(() => ({ access_token: 't', expires_in: 3600 }));
  const auth = createGoogleAuth({ clientId: 'c', scope: 's', loadGis: gis.load });
  await rejects(() => auth.getToken({ interactive: true }), 'tap once more');
  await new Promise((r) => setTimeout(r, 0));
  eq(await auth.getToken({ interactive: true }), 't');
  eq(gis.loads, 1);
});

test('preload hanya memuat sekali', async () => {
  const gis = fakeGis(() => ({ access_token: 't', expires_in: 3600 }));
  const auth = createGoogleAuth({ clientId: 'c', scope: 's', loadGis: gis.load });
  await Promise.all([auth.preload(), auth.preload()]);
  eq(gis.loads, 1);
});

test('login dibatalkan dan skrip gagal dimuat', async () => {
  const cancelled = fakeGis(() => ({ error: 'access_denied' }));
  await rejects(async () => (await ready({ loadGis: cancelled.load })).getToken({ interactive: true }), 'Google sign-in was cancelled or failed');
  const popupClosed = fakeGis(() => ({ error_callback: { type: 'popup_closed' } }));
  await rejects(async () => (await ready({ loadGis: popupClosed.load })).getToken({ interactive: true }), 'Google sign-in was cancelled or failed');
  const broken = createGoogleAuth({ clientId: 'c', scope: 's', loadGis: async () => { throw new Error('x'); } });
  await broken.preload();
  await rejects(() => broken.getToken({ interactive: true }), 'Could not load Google sign-in');
});

test('login yang tidak pernah menjawab berhenti setelah batas waktu, ketukan berikutnya membuka login baru', async () => {
  const gis = fakeGis((n) => (n === 1 ? null : { access_token: 'ok', expires_in: 3600 }));
  const auth = await ready({ loadGis: gis.load, timeoutMs: 30 });
  await rejects(() => auth.getToken({ interactive: true }), 'Google sign-in was cancelled or failed');
  eq(await auth.getToken({ interactive: true }), 'ok');
});

test('tanpa interaksi dan tanpa token → minta login', async () => {
  const gis = fakeGis(() => ({ access_token: 't', expires_in: 3600 }));
  await rejects(async () => (await ready({ loadGis: gis.load })).getToken({ interactive: false }), 'Google sign-in needed');
  eq(gis.calls.length, 0);
});

test('revoke mencabut token dan mengosongkan', async () => {
  const gis = fakeGis((n) => ({ access_token: `tok${n}`, expires_in: 3600 }));
  const auth = await ready({ loadGis: gis.load });
  await auth.getToken({ interactive: true });
  await auth.revoke();
  eq(gis.calls[1], { revoked: 'tok1' });
  await rejects(() => auth.getToken({ interactive: false }), 'Google sign-in needed');
});
