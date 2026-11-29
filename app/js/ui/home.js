import { h, icon } from './dom.js';
import { summarize } from '../totals.js';
import { sortEntries, splitCell } from '../report-personal.js';
import { formatHM } from '../time.js';
import { fmtDuration, dayHeading, monthLabel, yearMonthOf, dailyMinutes, isoDateOf } from './format.js';
import { installBanner } from './install.js';

const CATEGORIES = [
  ['pic', 'PIC'], ['instructor', 'Instructor'], ['dual', 'Dual'], ['synthetic', 'Sim'],
  ['night', 'Night'], ['xc', 'XC'], ['hood', 'Hood'], ['actual', 'Actual'],
];

function svg(markup, attrs = '') {
  const t = document.createElement('template');
  t.innerHTML = `<svg ${attrs}>${markup}</svg>`;
  return t.content.firstChild;
}

function entryRow(e) {
  const isSim = e.kind === 'sim';
  const main = isSim ? [h('span', { class: 'tag' }, 'SIM'), e.device || 'Simulator'] : [e.reg || '–', ' ', h('span', { class: 'type' }, e.aircraftType || '')];
  const route = [e.from, e.to].filter(Boolean).join(' → ');
  const sub = [route, e.student].filter(Boolean).join(' · ');
  return h('a', { class: `row${isSim ? ' sim' : ''}`, href: `#/edit/${encodeURIComponent(e.id)}` },
    h('span', { class: 'stage' }, e.stage || '—'),
    h('span', { class: 'what' }, h('div', {}, main), h('div', { class: 'sub' }, sub || ' ')),
    h('span', { class: 'dur' }, fmtDuration(e.durationMin, 'hhmm')));
}

function syncBanner(state, actions) {
  if (!state.entries.length) return null;
  const last = state.settings.lastSyncAt ? new Date(state.settings.lastSyncAt) : null;
  const stale = !last || Date.now() - last.getTime() > 7 * 24 * 3600 * 1000;
  if (!stale) return null;
  const text = last ? `Belum Synchronize sejak ${last.toLocaleDateString('id-ID')}.` : 'Data belum pernah di-Synchronize ke Google Drive.';
  return h('div', { class: 'banner' }, h('span', {}, text), h('button', { class: 'btn', onclick: () => actions.sync() }, 'Sync'));
}

/** Daily bars for the current month: aircraft time solid, simulator stacked on top. */
function monthChart(entries, ym) {
  const days = dailyMinutes(entries, ym);
  const max = Math.max(120, ...days.map((d) => d.flight + d.sim));
  const W = 300;
  const H = 54;
  const step = W / days.length;
  const bw = Math.max(2, step - 3);
  const today = isoDateOf().startsWith(ym) ? Number(isoDateOf().slice(8, 10)) : 0;
  let bars = '';
  for (const d of days) {
    const x = (d.day - 1) * step + (step - bw) / 2;
    const fh = (d.flight / max) * H;
    const sh = (d.sim / max) * H;
    if (!fh && !sh) {
      bars += `<rect class="b-empty" x="${x.toFixed(1)}" y="${H - 2}" width="${bw.toFixed(1)}" height="2" rx="1"/>`;
      continue;
    }
    if (fh) bars += `<rect class="b-flight" x="${x.toFixed(1)}" y="${(H - fh).toFixed(1)}" width="${bw.toFixed(1)}" height="${fh.toFixed(1)}" rx="1.5"/>`;
    if (sh) bars += `<rect class="b-sim" x="${x.toFixed(1)}" y="${(H - fh - sh).toFixed(1)}" width="${bw.toFixed(1)}" height="${sh.toFixed(1)}" rx="1.5"/>`;
  }
  if (today) bars += `<circle class="b-today" cx="${((today - 0.5) * step).toFixed(1)}" cy="${H + 6}" r="2"/>`;
  const label = `Jam per hari di ${monthLabel(ym)}`;
  return h('div', { class: 'hero-chart' },
    svg(bars, `viewBox="0 0 ${W} ${H + 10}" preserveAspectRatio="none" role="img" aria-label="${label}"`),
    h('div', { class: 'hero-chart-axis' }, h('span', {}, '1'), h('span', {}, '15'), h('span', {}, String(days.length))));
}

export function render(root, state, actions) {
  const ym = yearMonthOf();
  const s = summarize(state.entries, state.settings.opening, ym, 'hhmm');
  const [hh, ff] = splitCell(s.total.totalDuration, 'hhmm');
  const monthEntries = state.entries.filter((e) => String(e.date).startsWith(ym));
  const flights = monthEntries.filter((e) => e.kind !== 'sim').length;
  const sims = monthEntries.length - flights;
  const name = state.settings.instructorName;

  const header = h('header', { class: 'topbar home-top' },
    h('div', {},
      h('h1', {}, 'Logbook'),
      h('p', { class: 'subtitle' }, [dayHeading(isoDateOf()), name ? ` · ${name}` : ''].join(''))),
    h('button', { class: 'btn icon-btn', onclick: () => actions.sync(), 'aria-label': 'Synchronize ke Google Drive' }, icon.sync(), h('span', {}, 'Sync')));

  const hero = h('section', { class: 'hero', 'aria-label': 'Total jam terbang' },
    h('div', { class: 'hero-top' },
      h('p', { class: 'hero-label' }, 'Total jam terbang'),
      h('span', { class: 'hero-chip' }, monthLabel(ym))),
    h('div', { class: 'splitcell', role: 'img', 'aria-label': `${formatHM(s.total.totalDuration)} jam` },
      h('span', { class: 'h' }, hh), h('span', { class: 'f' }, ff)),
    h('div', { class: 'hero-unit' }, 'jam | menit'),
    monthChart(state.entries, ym),
    h('div', { class: 'hero-month' },
      h('span', {}, `${flights} terbang · ${sims} sim bulan ini`),
      h('strong', {}, `+${formatHM(s.month.totalDuration)}`)));

  const cols = h('section', { class: 'cols', 'aria-label': `Rekap ${monthLabel(ym)}` },
    CATEGORIES.map(([k, label]) => h('div', { class: `c-${k}` }, h('small', {}, label), h('b', {}, formatHM(s.month[k])))));

  const sorted = sortEntries(state.entries).reverse();
  let body;
  if (!sorted.length) {
    body = h('div', { class: 'empty' },
      svg('<path class="e-runway" d="M20 92 L100 40 L180 92"/><path class="e-center" d="M100 88 L100 48"/><path class="e-plane" d="M100 14 l4 6 v12 l20 10 v4 l-20 -5 v10 l6 4 v3 l-10 -3 l-10 3 v-3 l6 -4 v-10 l-20 5 v-4 l20 -10 v-12 z"/>', 'viewBox="0 0 200 100" class="empty-art" aria-hidden="true"'),
      h('p', { class: 'empty-title' }, 'Belum ada penerbangan'),
      h('p', {}, 'Ketuk + untuk mencatat penerbangan pertama.'));
  } else {
    const groups = new Map();
    for (const e of sorted) {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
    }
    body = [...groups].map(([date, list]) => h('section', { class: 'day' },
      h('h2', {}, h('span', {}, dayHeading(date)), h('span', { class: 'day-total' }, formatHM(list.reduce((n, e) => n + (Number(e.durationMin) || 0), 0)))),
      h('div', { class: 'list' }, list.map((e) => entryRow(e)))));
  }

  const install = installBanner(() => render(root, state, actions));
  root.replaceChildren(header, install || '', syncBanner(state, actions) || '', hero, cols, ...[].concat(body));
}
