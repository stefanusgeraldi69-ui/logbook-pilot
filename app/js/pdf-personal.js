import { cellText, numberText } from './pdf-util.js';
import { splitCell } from './report-personal.js';
import { logbookRemark } from './entry.js';

// Personal logbook in the paper book's column order. A4 landscape, mm, 16 rows per page.
const T = 'time';
const N = 'count';
const COLS = [
  { id: 'date', label: ['Date'], w: 9 },
  { id: 'aircraftType', label: ['Aircraft', 'Type'], w: 13 },
  { id: 'reg', label: ['Ident.', 'Reg. No.'], w: 12 },
  { id: 'from', label: ['From'], w: 9.5, group: 'dep' },
  { id: 'depTime', label: ['Time'], w: 7.5, group: 'dep' },
  { id: 'to', label: ['To'], w: 9.5, group: 'dep' },
  { id: 'arrTime', label: ['Time'], w: 7.5, group: 'dep' },
  { id: 'miles', label: ['Miles', 'Flown'], w: 6.5 },
  { id: 'flightNo', label: ['Flight', 'No.'], w: 7.5 },
  { id: 'toDay', label: ['TO', 'Day'], w: 6.5, type: N, group: 'num' },
  { id: 'toNight', label: ['TO', 'Night'], w: 6.5, type: N, group: 'num' },
  { id: 'ldgDay', label: ['LDG', 'Day'], w: 6.5, type: N, group: 'num' },
  { id: 'ldgNight', label: ['LDG', 'Night'], w: 6.5, type: N, group: 'num' },
  { id: 'instrAppr', label: ['No.', 'Instr.', 'Appr.'], w: 7, type: N, group: 'num' },
  { id: 'se', label: ['SE'], w: 9.5, type: T, group: 'cat' },
  { id: 'me', label: ['ME'], w: 9.5, type: T, group: 'cat' },
  { id: 'pic', label: ['PIC'], w: 9.5, type: T, group: 'fn' },
  { id: 'copilot', label: ['Co-Pilot'], w: 9.5, type: T, group: 'fn' },
  { id: 'dual', label: ['Dual', 'Received'], w: 9.5, type: T, group: 'fn' },
  { id: 'instructor', label: ['Instr./', 'Exam./', 'Ck. Pilot'], w: 9.5, type: T, group: 'fn' },
  { id: 'xc', label: ['Cross-', 'Country'], w: 9.5, type: T, group: 'op' },
  { id: 'night', label: ['Night'], w: 9.5, type: T, group: 'op' },
  { id: 'actual', label: ['Actual', 'Instr.'], w: 9.5, type: T, group: 'op' },
  { id: 'hood', label: ['Instr.', '(Hood)'], w: 9.5, type: T, group: 'op' },
  { id: 'synthetic', label: ['Time of', 'Session'], w: 9.5, type: T, group: 'syn' },
  { id: 'instructionType', label: ['Type of', 'Instruc-', 'tion'], w: 11, group: 'syn' },
  { id: 'device', label: ['Type and', 'Device No.'], w: 16, group: 'syn' },
  { id: 'totalDuration', label: ['Total', 'Duration', 'of Flight'], w: 9.5, type: T },
  { id: 'remarks', label: ['Remarks, Procedures,', 'Maneuvers, Endorse-', 'ments, PIC Name'], w: 29, align: 'left' },
];
const GROUPS = {
  dep: 'Departure & Arrival',
  num: 'Number of',
  cat: ['Aircraft Category', 'and Class'],
  fn: 'Pilot Function',
  op: 'Operational Conditions',
  syn: 'Synthetic Flight',
};
const LEFT = 6;
const TOP = 14;
const GROUP_H = 6;
const LABEL_H = 10;
const ROW_H = 7.6;
const TOTAL_H = 5.6;
const ROWS = 16;

const dd = (date) => String(date || '').slice(8, 10) + '/' + String(date || '').slice(5, 7);

function entryText(e, id, stages) {
  switch (id) {
    case 'date': return dd(e.date);
    case 'miles': return e.milesFlown == null ? '' : String(e.milesFlown);
    case 'reg': return e.kind === 'sim' ? '' : e.reg;
    case 'device': return e.kind === 'sim' ? e.device : '';
    case 'instructionType': return e.kind === 'sim' ? e.instructionType : '';
    case 'remarks': return logbookRemark(e, stages);
    default: return e[id] ?? '';
  }
}

function drawTimeCell(doc, value, x, y, w, h, mode, blankZero) {
  const split = x + w * (mode === 'decimal' ? 0.68 : 0.62);
  doc.rect(x, y, w, h);
  doc.line(split, y, split, y + h);
  const [a, b] = splitCell(value, mode, { blankZero });
  numberText(doc, a, x, y, split - x, h, 'right', 0.5);
  numberText(doc, b, split, y, x + w - split, h, 'center', 0.2);
}

function drawHeader(doc, title) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(title, LEFT, 10);
  doc.setFontSize(5.5);
  let x = LEFT;
  let i = 0;
  while (i < COLS.length) {
    const c = COLS[i];
    if (c.group) {
      let w = 0;
      let j = i;
      while (j < COLS.length && COLS[j].group === c.group) { w += COLS[j].w; j++; }
      doc.rect(x, TOP, w, GROUP_H);
      cellText(doc, GROUPS[c.group], x, TOP, w, GROUP_H);
      for (let k = i; k < j; k++) {
        doc.rect(x, TOP + GROUP_H, COLS[k].w, LABEL_H);
        cellText(doc, COLS[k].label, x, TOP + GROUP_H, COLS[k].w, LABEL_H, 'center', 0.3);
        x += COLS[k].w;
      }
      i = j;
    } else {
      doc.rect(x, TOP, c.w, GROUP_H + LABEL_H);
      cellText(doc, c.label, x, TOP, c.w, GROUP_H + LABEL_H, 'center', 0.3);
      x += c.w;
      i++;
    }
  }
}

function drawTotalsRow(doc, label, values, y, mode) {
  const labelW = COLS.slice(0, 9).reduce((s, c) => s + c.w, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  cellText(doc, label, LEFT, y, labelW, TOTAL_H, 'right', 1.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  let x = LEFT + labelW;
  for (const c of COLS.slice(9)) {
    if (c.type === T) drawTimeCell(doc, values[c.id], x, y, c.w, TOTAL_H, mode, false);
    else if (c.type === N) { doc.rect(x, y, c.w, TOTAL_H); numberText(doc, String(values[c.id] || 0), x, y, c.w, TOTAL_H); }
    else if (c.id !== 'remarks') doc.rect(x, y, c.w, TOTAL_H);
    x += c.w;
  }
}

function drawPage(doc, page, mode, title, stages) {
  drawHeader(doc, title);
  doc.setFont('helvetica', 'normal');
  let y = TOP + GROUP_H + LABEL_H;
  for (let r = 0; r < ROWS; r++) {
    const row = page.rows[r];
    let x = LEFT;
    doc.setFontSize(6);
    for (const c of COLS) {
      if (c.type === T) {
        drawTimeCell(doc, row ? row.values[c.id] : 0, x, y, c.w, ROW_H, mode, true);
      } else {
        doc.rect(x, y, c.w, ROW_H);
        if (row && c.type === N) {
          numberText(doc, row.values[c.id] ? String(row.values[c.id]) : '', x, y, c.w, ROW_H);
        } else if (row && c.id === 'remarks') {
          // Remarks get up to two lines ("SOLO SUPERVISED FLIGHT CROSS COUNTRY · ...").
          const flat = String(entryText(row.entry, c.id, stages)).replace(/\s*[\r\n]+\s*/g, ' ');
          const lines = doc.splitTextToSize(flat, c.w - 1);
          const two = lines.length > 2 ? [lines[0], lines.slice(1).join(' ')] : lines;
          cellText(doc, two, x, y, c.w, ROW_H, 'left', 0.5);
        } else if (row) {
          cellText(doc, entryText(row.entry, c.id, stages), x, y, c.w, ROW_H, c.align || 'center', 0.5);
        }
      }
      x += c.w;
    }
    y += ROW_H;
  }
  drawTotalsRow(doc, 'Page Total', page.pageTotal, y, mode);
  drawTotalsRow(doc, 'Amount Forward', page.amountForward, y + TOTAL_H, mode);
  drawTotalsRow(doc, 'Total to Date', page.totalToDate, y + TOTAL_H * 2, mode);

  const endY = y + TOTAL_H * 3;
  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  doc.text('I certify that the statements made by me on this form are true.', LEFT + 285, endY + 5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text("Pilot's Signature ______________________", LEFT + 285, endY + 13, { align: 'right' });
}

/** Render personal logbook pages (from buildPersonalPages). JsPDF is window.jspdf.jsPDF. */
export function renderPersonalPdf(pages, opts, JsPDF) {
  const mode = opts?.mode === 'hhmm' ? 'hhmm' : 'decimal';
  const title = opts?.title || 'PILOT LOGBOOK';
  const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setLineWidth(0.15);
  pages.forEach((page, i) => {
    if (i > 0) doc.addPage();
    // The Date column shows DD/MM only, as in the book; the year goes in the page heading.
    const years = [...new Set(page.rows.map((r) => String(r.entry.date).slice(0, 4)))].sort();
    const year = years.length ? `  ·  Year ${years.join(', ')}` : '';
    drawPage(doc, page, mode, `${title}${year}  ·  page ${i + 1} of ${pages.length}`, opts?.stages);
  });
  return doc;
}
