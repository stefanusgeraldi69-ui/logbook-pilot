import { h, icon } from './dom.js';
import { summarize } from '../totals.js';
import { sortEntries, splitCell } from '../report-personal.js';
import { formatHM, formatTenths } from '../time.js';
import { fmtDuration, dayHeading, monthLabel, yearMonthOf } from './format.js';
import { installBanner } from './install.js';

const CATEGORIES = [
  ['pic', 'PIC'], ['instructor', 'Instructor'], ['dual', 'Dual'], ['synthetic', 'Sim'],
  ['night', 'Night'], ['xc', 'XC'], ['hood', 'Hood'], ['actual', 'Actual'],
];

function entryRow(e, mode) {
  const isSim = e.kind === 'sim';
  const main = isSim ? [h('span', { class: 'tag' }, 'SIM'), e.device || 'Simulator'] : [e.reg || '–', ' ', e.aircraftType || ''];
  const route = [e.from, e.to].filter(Boolean).join(' – ');
  const sub = [route, e.student].filter(Boolean).join(' · ');
  return h('a', { class: `row${isSim ? ' sim' : ''}`, href: `#/edit/${encodeURIComponent(e.id)}` },
    h('span', { class: 'stage' }, e.stage || '—'),
    h('span', { class: 'what' }, h('div', {}, main), h('div', { class: 'sub' }, sub || ' ')),
    h('span', { class: 'dur' }, fmtDuration(e.durationMin, mode)));
}

function syncBanner(state, actions) {
  if (!state.entries.length) return null;
  const last = state.settings.lastSyncAt ? new Date(state.settings.lastSyncAt) : null;
  const stale = !last || Date.now() - last.getTime() > 7 * 24 * 3600 * 1000;
  if (!stale) return null;
  const text = last ? `Belum Synchronize sejak ${last.toLocaleDateString('id-ID')}.` : 'Data belum pernah di-Synchronize ke Google Drive.';
  return h('div', { class: 'banner' }, h('span', {}, text), h('button', { class: 'btn', onclick: () => actions.sync() }, 'Sync'));
}

export function render(root, state, actions) {
  const mode = 'hhmm'; // The app shows hours:minutes; decimal is only a PDF option (Rekap).
  const ym = yearMonthOf();
  // Hours:minutes everywhere in the app.
  const s = summarize(state.entries, state.settings.opening, ym, mode);
  const units = (v) => (mode === 'decimal' ? formatTenths(v) : formatHM(v));
  const [hh, ff] = splitCell(s.total.totalDuration, mode);

  const header = h('header', { class: 'topbar' },
    h('h1', {}, 'Logbook'),
    h('button', { class: 'btn', onclick: () => actions.sync() }, icon.sync(), 'Synchronize'));

  const hero = h('section', { class: 'hero', 'aria-label': 'Total jam terbang' },
    h('p', { class: 'hero-label' }, 'Total jam terbang'),
    h('div', { class: 'splitcell', role: 'img', 'aria-label': `${units(s.total.totalDuration)} jam` },
      h('span', { class: 'h' }, hh), h('span', { class: 'f' }, ff)),
    h('div', { class: 'hero-unit' }, mode === 'decimal' ? 'jam | sepersepuluh' : 'jam | menit'),
    h('div', { class: 'hero-month' },
      h('span', {}, monthLabel(ym)),
      h('strong', {}, `+${units(s.month.totalDuration)}`)));

  const cols = h('section', { class: 'cols', 'aria-label': `Rekap ${monthLabel(ym)}` },
    CATEGORIES.map(([k, label]) => h('div', { class: `c-${k}` }, h('small', {}, label), h('b', {}, units(s.month[k])))));

  const sorted = sortEntries(state.entries).reverse();
  let body;
  if (!sorted.length) {
    body = h('div', { class: 'empty' },
      h('p', {}, 'Belum ada penerbangan.'),
      h('p', {}, 'Ketuk + untuk mencatat penerbangan pertama.'));
  } else {
    const groups = new Map();
    for (const e of sorted) {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
    }
    body = [...groups].map(([date, list]) => h('section', { class: 'day' },
      h('h2', {}, dayHeading(date)),
      h('div', { class: 'list' }, list.map((e) => entryRow(e, mode)))));
  }

  const install = installBanner(() => render(root, state, actions));
  root.replaceChildren(header, install || '', syncBanner(state, actions) || '', hero, cols, ...[].concat(body));
}
