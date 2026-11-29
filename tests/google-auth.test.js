import { test, eq, rejects } from './harness.js';
import { createGoogleAuth } from '../app/js/google-auth.js';

/** Fake google.accounts.oauth2 that answers every requestAccessToken with `reply()`. */
function fakeGis(reply) {
  const calls = [];
  const oauth2 = {
    initTokenClient(cfg) {
      return {
        requestAccessToken(opts) {
          calls.push(opts);
          const r = reply(calls.length);
          setTimeout(() => (r.error_callback ? cfg.error_callback(r.error_callback) : cfg.callback(r)), 0);
        },
      };
    },
    revoke(token, done) { calls.push({ revoked: token }); done && done(); },
  };
  return { calls, load: async () => oauth2 };
}

test('token dipakai ulang sampai hampir kedaluwarsa', async () => {
  let t = 0;
  const gis = fakeGis((n) => ({ access_token: `tok${n}`, expires_in: 3600 }));
  const auth = createGoogleAuth({ clientId: 'c', scope: 's', loadGis: gis.load, now: () => t });
  eq(await auth.getToken({ interactive: true }), 'tok1');
  t = 30 * 60 * 1000;
  eq(await auth.getToken({ interactive: true }), 'tok1');
  t = 3600 * 1000;
  eq(await auth.getToken({ interactive: true, hint: 'a@b.c' }), 'tok2');
  eq(gis.calls.length, 2);
  eq(gis.calls[1].hint, 'a@b.c');
  auth.clear();
  eq(await auth.getToken({ interactive: true }), 'tok3');
});

test('login dibatalkan dan skrip gagal dimuat', async () => {
  const cancelled = fakeGis(() => ({ error: 'access_denied' }));
  await rejects(() => createGoogleAuth({ clientId: 'c', scope: 's', loadGis: cancelled.load }).getToken({ interactive: true }), 'Login Google dibatalkan atau gagal');
  const popupClosed = fakeGis(() => ({ error_callback: { type: 'popup_closed' } }));
  await rejects(() => createGoogleAuth({ clientId: 'c', scope: 's', loadGis: popupClosed.load }).getToken({ interactive: true }), 'Login Google dibatalkan atau gagal');
  await rejects(() => createGoogleAuth({ clientId: 'c', scope: 's', loadGis: async () => { throw new Error('x'); } }).getToken({ interactive: true }), 'Tidak bisa memuat login Google');
});

test('tanpa interaksi dan tanpa token → minta login', async () => {
  const gis = fakeGis(() => ({ access_token: 't', expires_in: 3600 }));
  await rejects(() => createGoogleAuth({ clientId: 'c', scope: 's', loadGis: gis.load }).getToken({ interactive: false }), 'Perlu login Google');
  eq(gis.calls.length, 0);
});

test('revoke mencabut token dan mengosongkan', async () => {
  const gis = fakeGis((n) => ({ access_token: `tok${n}`, expires_in: 3600 }));
  const auth = createGoogleAuth({ clientId: 'c', scope: 's', loadGis: gis.load });
  await auth.getToken({ interactive: true });
  await auth.revoke();
  eq(gis.calls[1], { revoked: 'tok1' });
  await rejects(() => auth.getToken({ interactive: false }), 'Perlu login Google');
});
