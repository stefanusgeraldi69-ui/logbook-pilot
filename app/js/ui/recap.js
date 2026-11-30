import { h } from './dom.js';
import { COLUMN_KEYS, COLUMN_LABELS } from '../columns.js';
import { isTimeKey } from '../totals.js';
import { buildPersonalPages } from '../report-personal.js';
import { buildOfficeReport } from '../report-office.js';
import { renderOfficePdf } from '../pdf-office.js';
import { renderPersonalPdf } from '../pdf-personal.js';
import { sharePdf } from '../share.js';
import { formatHM } from '../time.js';
import { saveSettings } from '../settings.js';
import { periodFor } from './period.js';
import { monthLabel, yearMonthOf, isoDateOf } from './format.js';

const CHOICES = [['this-month', 'This month'], ['month', 'Month'], ['range', 'Range'], ['all', 'All']];

// The picker state survives switching tabs within one app session.
const ui = { choice: 'this-month', month: yearMonthOf(), from: `${yearMonthOf()}-01`, to: isoDateOf() };

// Office PDF logos are built in: Kemenhub on the left, PPI on the right.
const LOGO_FILES = { left: 'img/logo-kemenhub.png', right: 'img/logo-ppi.png' };
let officeLogos = null;

function toDataUrl(path) {
  return fetch(path)
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => blob && new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    }))
    .catch(() => null);
}

/** Loaded once, ahead of the tap: on iPhone, waiting for a download inside the tap can block Share. */
function loadOfficeLogos() {
  if (!officeLogos) {
    officeLogos = Promise.all([toDataUrl(LOGO_FILES.left), toDataUrl(LOGO_FILES.right)])
      .then(([left, right]) => ({ left, right }));
  }
  return officeLogos;
}

export function render(root, state, actions) {
  loadOfficeLogos();
  // The screen always shows hours:minutes; decimal is only a format choice for the personal PDF.
  const mode = 'hhmm';
  const fmt = (key, v) => (isTimeKey(key) ? formatHM(v) : String(v));
  let pdfMode = state.settings.personalTimeFormat === 'hhmm' ? 'hhmm' : 'decimal';

  function jsPDF() {
    const ctor = window.jspdf?.jsPDF;
    if (!ctor) throw new Error('The PDF module has not loaded yet. Try again in a moment.');
    return ctor;
  }

  async function officePdf(sel) {
    if (!state.settings.instructorName.trim()) {
      actions.toast('Enter the instructor name in Settings first.', { error: true });
      actions.navigate('#/settings');
      return;
    }
    const report = buildOfficeReport(state.entries, sel.yearMonth);
    const doc = renderOfficePdf(report, { name: state.settings.instructorName, logos: await loadOfficeLogos() }, jsPDF());
    await sharePdf(doc, `Instructor-Log-${sel.yearMonth}.pdf`);
  }

  async function personalPdf(sel) {
    const pages = buildPersonalPages(state.entries, state.settings.opening, sel.period, pdfMode);
    const doc = renderPersonalPdf(pages, { mode: pdfMode, title: 'PILOT LOGBOOK', stages: state.stages }, jsPDF());
    await sharePdf(doc, `Logbook-${sel.suffix}.pdf`);
  }

  async function rememberPdfMode(v) {
    pdfMode = v;
    state.settings = { ...state.settings, personalTimeFormat: v };
    try { await actions.dbCall((db) => saveSettings(db, state.settings)); } catch { /* only a preference */ }
    paint();
  }

  function paint() {
    const sel = periodFor(ui.choice, ui);
    const valid = ui.choice !== 'range' || (ui.from && ui.to && ui.from <= ui.to);
    const pages = valid ? buildPersonalPages(state.entries, state.settings.opening, sel.period, mode) : [];
    const count = pages.reduce((n, p) => n + p.rows.length, 0);
    const periodTotal = pages.length
      ? Object.fromEntries(COLUMN_KEYS.map((k) => [k, pages.reduce((s, p) => s + p.pageTotal[k], 0)]))
      : null;
    const toDate = pages.length ? pages[pages.length - 1].totalToDate : null;

    const picker = h('section', { class: 'card stack' },
      h('div', { class: 'segmented', role: 'group', 'aria-label': 'Period' },
        CHOICES.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(ui.choice === v), onclick: () => { ui.choice = v; paint(); } }, l))),
      ui.choice === 'month'
        ? h('label', { class: 'field' }, h('span', {}, 'Month'),
          h('input', { type: 'month', value: ui.month, onchange: (ev) => { ui.month = ev.target.value || ui.month; paint(); } }))
        : null,
      ui.choice === 'range'
        ? h('div', { class: 'grid2' },
          h('label', { class: 'field' }, h('span', {}, 'From'), h('input', { type: 'date', value: ui.from, onchange: (ev) => { ui.from = ev.target.value; paint(); } })),
          h('label', { class: 'field' }, h('span', {}, 'To'), h('input', { type: 'date', value: ui.to, onchange: (ev) => { ui.to = ev.target.value; paint(); } })))
        : null,
      !valid ? h('p', { class: 'hint' }, 'The "From" date must be before "To".') : null);

    const title = sel.yearMonth ? monthLabel(sel.yearMonth) : (ui.choice === 'all' ? 'All flights' : `${ui.from} to ${ui.to}`);
    const TILES = [['totalDuration', 'Total flight time', 'pic'], ['instructor', 'Instructor', 'instructor'], ['pic', 'PIC', 'pic'],
      ['synthetic', 'Simulator', 'synthetic'], ['dual', 'Dual', 'dual'], ['night', 'Night', 'night'], ['xc', 'Cross-country', 'xc'], ['hood', 'Hood', 'hood'], ['actual', 'Actual', 'actual']];
    const totals = periodTotal
      ? h('section', { class: 'card stack' },
        h('div', { class: 'recap-head' },
          h('h2', {}, title),
          h('span', { class: 'hero-chip recap-chip' }, `${count} ${count === 1 ? 'entry' : 'entries'}`)),
        h('div', { class: 'tiles' },
          TILES.map(([k, label, cat]) => h('div', { class: `tile c-${cat}${k === 'totalDuration' ? ' tile-main' : ''}` },
            h('small', {}, label), h('b', {}, fmt(k, periodTotal[k]))))),
        h('div', { class: 'to-date' },
          h('span', {}, 'Total to Date (flight time)'),
          h('b', {}, fmt('totalDuration', toDate.totalDuration))),
        h('details', { class: 'more-cols' },
          h('summary', {}, 'All columns'),
          h('table', { class: 'table' },
            h('tbody', {},
              COLUMN_KEYS.map((k) => h('tr', {}, h('td', {}, COLUMN_LABELS[k]), h('td', {}, fmt(k, periodTotal[k]))))))))
      : null;

    const runSafe = (fn) => async () => {
      try { await fn(); } catch (err) { actions.toast(err.message, { error: true }); }
    };

    const buttons = h('section', { class: 'stack' },
      h('section', { class: 'card stack' },
        h('h2', {}, 'Office PDF'),
        h('p', { class: 'hint' }, 'Monthly Instructor Log, times in hours:minutes.'),
        h('button', {
          type: 'button', class: 'btn primary block', disabled: !sel.yearMonth,
          onclick: runSafe(() => officePdf(sel)),
        }, 'Create Office PDF'),
        !sel.yearMonth ? h('p', { class: 'hint' }, 'The Office PDF is made per month. Choose "This month" or "Month".') : null),
      h('section', { class: 'card stack' },
        h('h2', {}, 'Personal Logbook PDF'),
        h('div', { class: 'field' }, h('span', {}, 'Time format in the PDF'),
          h('div', { class: 'segmented', role: 'group', 'aria-label': 'Time format in the PDF' },
            [['decimal', 'Decimal (1.5)'], ['hhmm', 'Hours:minutes (1:30)']].map(([v, l]) => h('button', {
              type: 'button', 'aria-pressed': String(pdfMode === v), onclick: () => rememberPdfMode(v),
            }, l)))),
        h('button', { type: 'button', class: 'btn primary block', disabled: !valid, onclick: runSafe(() => personalPdf(sel)) }, 'Create Personal Logbook PDF')));

    root.replaceChildren(
      h('header', { class: 'topbar' }, h('h1', {}, 'Summary')),
      picker, totals || '', buttons);
  }

  paint();
}
