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

const CHOICES = [['this-month', 'Bulan ini'], ['month', 'Bulan'], ['range', 'Rentang'], ['all', 'Semua']];

// The picker state survives switching tabs within one app session.
const ui = { choice: 'this-month', month: yearMonthOf(), from: `${yearMonthOf()}-01`, to: isoDateOf() };

export function render(root, state, actions) {
  // The screen always shows hours:minutes; decimal is only a format choice for the personal PDF.
  const mode = 'hhmm';
  const fmt = (key, v) => (isTimeKey(key) ? formatHM(v) : String(v));
  let pdfMode = state.settings.personalTimeFormat === 'hhmm' ? 'hhmm' : 'decimal';

  function jsPDF() {
    const ctor = window.jspdf?.jsPDF;
    if (!ctor) throw new Error('Modul PDF belum termuat. Coba lagi sebentar.');
    return ctor;
  }

  async function officePdf(sel) {
    if (!state.settings.instructorName.trim()) {
      actions.toast('Isi nama instruktur di Pengaturan dulu.', { error: true });
      actions.navigate('#/settings');
      return;
    }
    const report = buildOfficeReport(state.entries, sel.yearMonth);
    const doc = renderOfficePdf(report, { name: state.settings.instructorName, logos: state.settings.logos }, jsPDF());
    await sharePdf(doc, `Instructor-Log-${sel.yearMonth}.pdf`);
  }

  async function personalPdf(sel) {
    const pages = buildPersonalPages(state.entries, state.settings.opening, sel.period, pdfMode);
    const doc = renderPersonalPdf(pages, { mode: pdfMode, title: 'PILOT LOGBOOK' }, jsPDF());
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
      h('div', { class: 'segmented', role: 'group', 'aria-label': 'Periode' },
        CHOICES.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(ui.choice === v), onclick: () => { ui.choice = v; paint(); } }, l))),
      ui.choice === 'month'
        ? h('label', { class: 'field' }, h('span', {}, 'Bulan'),
          h('input', { type: 'month', value: ui.month, onchange: (ev) => { ui.month = ev.target.value || ui.month; paint(); } }))
        : null,
      ui.choice === 'range'
        ? h('div', { class: 'grid2' },
          h('label', { class: 'field' }, h('span', {}, 'Dari'), h('input', { type: 'date', value: ui.from, onchange: (ev) => { ui.from = ev.target.value; paint(); } })),
          h('label', { class: 'field' }, h('span', {}, 'Sampai'), h('input', { type: 'date', value: ui.to, onchange: (ev) => { ui.to = ev.target.value; paint(); } })))
        : null,
      !valid ? h('p', { class: 'hint' }, 'Tanggal "Dari" harus sebelum "Sampai".') : null);

    const title = sel.yearMonth ? monthLabel(sel.yearMonth) : (ui.choice === 'all' ? 'Semua penerbangan' : `${ui.from} sampai ${ui.to}`);
    const TILES = [['totalDuration', 'Total terbang', 'pic'], ['instructor', 'Instructor', 'instructor'], ['pic', 'PIC', 'pic'],
      ['synthetic', 'Simulator', 'synthetic'], ['dual', 'Dual', 'dual'], ['night', 'Night', 'night'], ['xc', 'Cross-country', 'xc'], ['hood', 'Hood', 'hood'], ['actual', 'Actual', 'actual']];
    const totals = periodTotal
      ? h('section', { class: 'card stack' },
        h('div', { class: 'recap-head' },
          h('h2', {}, title),
          h('span', { class: 'hero-chip recap-chip' }, `${count} entri`)),
        h('div', { class: 'tiles' },
          TILES.map(([k, label, cat]) => h('div', { class: `tile c-${cat}${k === 'totalDuration' ? ' tile-main' : ''}` },
            h('small', {}, label), h('b', {}, fmt(k, periodTotal[k]))))),
        h('div', { class: 'to-date' },
          h('span', {}, 'Total to Date (total terbang)'),
          h('b', {}, fmt('totalDuration', toDate.totalDuration))),
        h('details', { class: 'more-cols' },
          h('summary', {}, 'Semua kolom'),
          h('table', { class: 'table' },
            h('tbody', {},
              COLUMN_KEYS.map((k) => h('tr', {}, h('td', {}, COLUMN_LABELS[k]), h('td', {}, fmt(k, periodTotal[k]))))))))
      : null;

    const runSafe = (fn) => async () => {
      try { await fn(); } catch (err) { actions.toast(err.message, { error: true }); }
    };

    const buttons = h('section', { class: 'stack' },
      h('section', { class: 'card stack' },
        h('h2', {}, 'PDF Kantor'),
        h('p', { class: 'hint' }, 'Instructor Log per bulan, jam ditulis jam:menit.'),
        h('button', {
          type: 'button', class: 'btn primary block', disabled: !sel.yearMonth,
          onclick: runSafe(() => officePdf(sel)),
        }, 'Buat PDF Kantor'),
        !sel.yearMonth ? h('p', { class: 'hint' }, 'PDF Kantor dibuat per bulan. Pilih "Bulan ini" atau "Bulan".') : null),
      h('section', { class: 'card stack' },
        h('h2', {}, 'PDF Logbook Pribadi'),
        h('div', { class: 'field' }, h('span', {}, 'Format jam di PDF'),
          h('div', { class: 'segmented', role: 'group', 'aria-label': 'Format jam di PDF' },
            [['decimal', 'Desimal (1.5)'], ['hhmm', 'Jam:menit (1:30)']].map(([v, l]) => h('button', {
              type: 'button', 'aria-pressed': String(pdfMode === v), onclick: () => rememberPdfMode(v),
            }, l)))),
        h('button', { type: 'button', class: 'btn primary block', disabled: !valid, onclick: runSafe(() => personalPdf(sel)) }, 'Buat PDF Logbook Pribadi')));

    root.replaceChildren(
      h('header', { class: 'topbar' }, h('h1', {}, 'Rekap')),
      picker, totals || '', buttons);
  }

  paint();
}
