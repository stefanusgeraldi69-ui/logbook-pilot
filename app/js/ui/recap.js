import { h } from './dom.js';
import { COLUMN_KEYS, COLUMN_LABELS } from '../columns.js';
import { isTimeKey } from '../totals.js';
import { buildPersonalPages } from '../report-personal.js';
import { buildOfficeReport } from '../report-office.js';
import { renderOfficePdf } from '../pdf-office.js';
import { renderPersonalPdf } from '../pdf-personal.js';
import { sharePdf } from '../share.js';
import { formatHM, formatTenths } from '../time.js';
import { periodFor } from './period.js';
import { monthLabel, yearMonthOf, isoDateOf } from './format.js';

const CHOICES = [['this-month', 'Bulan ini'], ['month', 'Bulan'], ['range', 'Rentang'], ['all', 'Semua']];

// The picker state survives switching tabs within one app session.
const ui = { choice: 'this-month', month: yearMonthOf(), from: `${yearMonthOf()}-01`, to: isoDateOf() };

export function render(root, state, actions) {
  const mode = state.settings.personalTimeFormat;
  const fmt = (key, v) => (isTimeKey(key) ? (mode === 'decimal' ? formatTenths(v) : formatHM(v)) : String(v));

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

  async function personalPdf(sel, pages) {
    const doc = renderPersonalPdf(pages, { mode, title: 'PILOT LOGBOOK' }, jsPDF());
    await sharePdf(doc, `Logbook-${sel.suffix}.pdf`);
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
    const totals = periodTotal
      ? h('section', { class: 'card' },
        h('h2', {}, `${title}: ${count} entri`),
        h('table', { class: 'table' },
          h('tbody', {},
            COLUMN_KEYS.filter((k) => periodTotal[k] || ['totalDuration', 'synthetic', 'pic', 'instructor'].includes(k))
              .map((k) => h('tr', {}, h('td', {}, COLUMN_LABELS[k]), h('td', {}, fmt(k, periodTotal[k])))),
            h('tr', {}, h('td', {}, h('b', {}, 'Total to Date (Total Duration)')), h('td', {}, h('b', {}, fmt('totalDuration', toDate.totalDuration)))))))
      : null;

    const runSafe = (fn) => async () => {
      try { await fn(); } catch (err) { actions.toast(err.message, { error: true }); }
    };

    const buttons = h('section', { class: 'stack' },
      h('button', {
        type: 'button', class: 'btn primary block', disabled: !sel.yearMonth,
        onclick: runSafe(() => officePdf(sel)),
      }, 'PDF Kantor (Instructor Log)'),
      !sel.yearMonth ? h('p', { class: 'hint' }, 'PDF Kantor dibuat per bulan. Pilih "Bulan ini" atau "Pilih bulan".') : null,
      h('button', { type: 'button', class: 'btn block', disabled: !valid, onclick: runSafe(() => personalPdf(sel, pages)) }, 'PDF Logbook Pribadi'));

    root.replaceChildren(
      h('header', { class: 'topbar' }, h('h1', {}, 'Rekap')),
      picker, totals || '', buttons);
  }

  paint();
}
