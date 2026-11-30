import { h } from './dom.js';

const DISMISS_KEY = 'logbook-install-dismissed';

/**
 * Which "install the app" hint to show: 'prompt' (Android/Chrome can install with one tap),
 * 'ios' (Safari: Share → Add to Home Screen), or null when already installed or dismissed.
 */
export function installHint({ standalone, canPrompt, isIOS, dismissed }) {
  if (standalone || dismissed) return null;
  if (canPrompt) return 'prompt';
  if (isIOS) return 'ios';
  return null;
}

let deferredPrompt = null;
const listeners = new Set();

/** Call once at start-up: remembers Chrome's install prompt so a button can show it later. */
export function watchInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    listeners.forEach((fn) => fn());
  });
}

export function onInstallChange(fn) {
  listeners.add(fn);
}

function isDismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
}

function dismiss() {
  try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* private mode: just hide for now */ }
}

function environment() {
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return { standalone, isIOS, canPrompt: Boolean(deferredPrompt), dismissed: isDismissed() };
}

/** Banner for the home screen, or null. `rerender` repaints after install / dismiss. */
export function installBanner(rerender) {
  const kind = installHint(environment());
  if (!kind) return null;
  const close = h('button', { type: 'button', class: 'btn ghost', 'aria-label': 'Close', onclick: () => { dismiss(); rerender(); } }, '✕');
  if (kind === 'prompt') {
    return h('div', { class: 'banner install' },
      h('span', {}, 'Install Logbook on your phone to open it from the home screen, full screen and offline.'),
      h('div', { class: 'chosen-actions' },
        h('button', {
          type: 'button', class: 'btn primary',
          onclick: async () => {
            const ev = deferredPrompt;
            if (!ev) return;
            deferredPrompt = null;
            ev.prompt();
            try { await ev.userChoice; } catch { /* ignore */ }
            rerender();
          },
        }, 'Install'),
        close));
  }
  return h('div', { class: 'banner install' },
    h('span', {}, 'Install on iPhone: tap Share (the square with an up arrow) in Safari, then "Add to Home Screen".'),
    close);
}
