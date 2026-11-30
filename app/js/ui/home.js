import { h, icon } from './dom.js';
import { summarize } from '../totals.js';
import { sortEntries, splitCell } from '../report-personal.js';
import { formatHM } from '../time.js';
import { fmtDuration, dayHeading, monthLabel, yearMonthOf, dailyMinutes, isoDateOf } from './format.js';
import { installBanner } from './install.js';
import { isSolo } from '../entry.js';
import { deleteEntry } from '../db.js';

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
  const sub = [route, isSolo(e) ? 'SOLO' : e.student].filter(Boolean).join(' · ');
  return h('a', { class: `row${isSim ? ' sim' : ''}`, href: `#/edit/${encodeURIComponent(e.id)}` },
    h('span', { class: 'stage' }, e.stage || '—'),
    h('span', { class: 'what' }, h('div', {}, main), h('div', { class: 'sub' }, sub || ' ')),
    h('span', { class: 'dur' }, fmtDuration(e.durationMin, 'hhmm')));
}

// Swipe a row left to show Edit / Delete. One row is open at a time.
const ACTIONS_W = 152;
let openRow = null;

function setOpen(link, open) {
  link.style.transform = open ? `translateX(-${ACTIONS_W}px)` : '';
  link.classList.toggle('open', open);
  link.parentElement?.classList.toggle('is-open', open);
  if (open) openRow = link; else if (openRow === link) openRow = null;
}

function closeOpenRow(except) {
  if (openRow && openRow !== except) setOpen(openRow, false);
}

document.addEventListener('pointerdown', (ev) => {
  if (openRow && !openRow.parentElement?.contains(ev.target)) closeOpenRow();
}, true);

function swipeRow(e, onDelete) {
  const link = entryRow(e);
  const wrap = h('div', { class: 'swipe' },
    h('div', { class: 'swipe-actions' },
      h('a', { class: 'sw-edit', href: `#/edit/${encodeURIComponent(e.id)}`, tabindex: '-1' }, icon.edit(), h('span', {}, 'Edit')),
      h('button', { type: 'button', class: 'sw-del', tabindex: '-1', onclick: () => onDelete(e) }, icon.trash(), h('span', {}, 'Delete'))),
    link);
  let start = null;
  let dragging = null;
  let moved = false;
  let x = 0;
  link.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    start = { x: ev.clientX, y: ev.clientY, base: link.classList.contains('open') ? -ACTIONS_W : 0, id: ev.pointerId };
    dragging = null;
    moved = false;
  });
  link.addEventListener('pointermove', (ev) => {
    if (!start || ev.pointerId !== start.id) return;
    const mx = ev.clientX - start.x;
    const my = ev.clientY - start.y;
    if (dragging === null) {
      if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) {
        dragging = true;
        closeOpenRow(link);
        link.style.transition = 'none';
        try { link.setPointerCapture(ev.pointerId); } catch { /* not supported */ }
      } else if (Math.abs(my) > 8) {
        dragging = false;
      }
    }
    if (dragging) {
      moved = true;
      x = Math.min(0, Math.max(-ACTIONS_W - 24, start.base + mx));
      link.style.transform = `translateX(${x}px)`;
    }
  });
  const end = () => {
    if (dragging) {
      link.style.transition = '';
      setOpen(link, x < -ACTIONS_W / 2);
    }
    start = null;
    dragging = null;
  };
  link.addEventListener('pointerup', end);
  link.addEventListener('pointercancel', end);
  link.addEventListener('click', (ev) => {
    // A swipe is not a tap; a tap on an open row closes it.
    if (moved || link.classList.contains('open')) {
      ev.preventDefault();
      if (!moved) setOpen(link, false);
    }
    moved = false;
  });
  return wrap;
}

function syncBanner(state, actions) {
  if (!state.entries.length) return null;
  const last = state.settings.lastSyncAt ? new Date(state.settings.lastSyncAt) : null;
  const stale = !last || Date.now() - last.getTime() > 7 * 24 * 3600 * 1000;
  if (!stale) return null;
  const text = last ? `Not synced since ${last.toLocaleDateString('en-GB')}.` : 'Your data has never been synced to Google Drive.';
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
  const label = `Hours per day in ${monthLabel(ym)}`;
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

  async function remove(e) {
    const what = [e.date, e.stage, e.kind === 'sim' ? e.device : e.reg].filter(Boolean).join(' · ');
    if (!window.confirm(`Delete this flight?\n\n${what}`)) return;
    try {
      await actions.dbCall((db) => deleteEntry(db, e.id));
      await actions.refresh();
    } catch (err) {
      actions.toast(`Could not delete: ${err.message}`, { error: true, ms: 6000 });
      return;
    }
    actions.toast('Flight deleted.');
    render(root, state, actions);
  }

  const header = h('header', { class: 'topbar home-top' },
    h('div', {},
      h('h1', {}, 'Logbook'),
      h('p', { class: 'subtitle' }, [dayHeading(isoDateOf()), name ? ` · ${name}` : ''].join(''))),
    h('button', { class: 'btn icon-btn', onclick: () => actions.sync(), 'aria-label': 'Sync to Google Drive' }, icon.sync(), h('span', {}, 'Sync')));

  const hero = h('section', { class: 'hero', 'aria-label': 'Total flight hours' },
    h('div', { class: 'hero-top' },
      h('p', { class: 'hero-label' }, 'Total flight hours'),
      h('span', { class: 'hero-chip' }, monthLabel(ym))),
    h('div', { class: 'splitcell', role: 'img', 'aria-label': `${formatHM(s.total.totalDuration)} hours` },
      h('span', { class: 'h' }, hh), h('span', { class: 'f' }, ff)),
    h('div', { class: 'hero-unit' }, 'hours | minutes'),
    monthChart(state.entries, ym),
    h('div', { class: 'hero-month' },
      h('span', {}, `${flights} flight${flights === 1 ? '' : 's'} · ${sims} sim this month`),
      h('strong', {}, `+${formatHM(s.month.totalDuration)}`)));

  const cols = h('section', { class: 'cols', 'aria-label': `Summary ${monthLabel(ym)}` },
    CATEGORIES.map(([k, label]) => h('div', { class: `c-${k}` }, h('small', {}, label), h('b', {}, formatHM(s.month[k])))));

  const sorted = sortEntries(state.entries).reverse();
  let body;
  if (!sorted.length) {
    body = h('div', { class: 'empty' },
      svg('<path class="e-runway" d="M20 92 L100 40 L180 92"/><path class="e-center" d="M100 88 L100 48"/><path class="e-plane" d="M100 14 l4 6 v12 l20 10 v4 l-20 -5 v10 l6 4 v3 l-10 -3 l-10 3 v-3 l6 -4 v-10 l-20 5 v-4 l20 -10 v-12 z"/>', 'viewBox="0 0 200 100" class="empty-art" aria-hidden="true"'),
      h('p', { class: 'empty-title' }, 'No flights yet'),
      h('p', {}, 'Tap + to log your first flight.'));
  } else {
    const groups = new Map();
    for (const e of sorted) {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
    }
    body = [...groups].map(([date, list]) => h('section', { class: 'day' },
      h('h2', {}, h('span', {}, dayHeading(date)), h('span', { class: 'day-total' }, formatHM(list.reduce((n, e) => n + (Number(e.durationMin) || 0), 0)))),
      h('div', { class: 'list' }, list.map((e) => swipeRow(e, remove)))));
  }

  const install = installBanner(() => render(root, state, actions));
  root.replaceChildren(header, install || '', syncBanner(state, actions) || '', hero, cols, ...[].concat(body));
}
