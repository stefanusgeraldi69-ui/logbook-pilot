import { cellText, addImageSafe } from './pdf-util.js';

// Replica of the paper Instructor Log, Form No. 141D-01-010 (Jan 2020). A4 portrait, mm.
const COLS = [
  { key: 'date', label: 'Date', w: 12 },
  { key: 'acReg', label: 'A/C REG', w: 26 },
  { key: 'student', label: ['STUDENT/', '2ND PILOT'], w: 38, align: 'left' },
  { key: 'route', label: 'ROUTE', w: 27 },
  { key: 'stage', label: 'STAGE', w: 15 },
  { key: 'ldg', label: 'LDG', w: 11 },
  { key: 'flight', label: 'FLIGHT', w: 18 },
  { key: 'sim', label: 'SIM', w: 18 },
  { key: 'remark', label: 'REMARK', w: 21, align: 'left' },
];
const LEFT = 12;
const ROWS = 30;
const ROW_H = 5.2;

function header(doc, report, opts) {
  addImageSafe(doc, opts.logos?.left, LEFT, 9, 22, 22);
  addImageSafe(doc, opts.logos?.right, 176, 9, 22, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('INDONESIA AVIATION POLYTECHNIC', 105, 14, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PILOT TRAINING DIVISION', 105, 21, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('P.O. Box 509 Tangerang 15001', 105, 26.5, { align: 'center' });
  doc.text('Telp. (021) 598-92125, e-mail: penerbang@ppicurug.ac.id', 105, 31, { align: 'center' });
  doc.setLineWidth(0.6);
  doc.line(LEFT, 34, 198, 34);
  doc.setLineWidth(0.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('INSTRUCTOR LOG', 105, 40, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('NAME', LEFT, 47);
  doc.text(`:  ${opts.name || ''}`, 28, 47);
  doc.line(31, 48, 90, 48);
  doc.text('MONTH', LEFT, 53);
  doc.text(`:  ${report.monthName}`, 28, 53);
  doc.line(31, 54, 90, 54);
  doc.text('YEARS', 150, 53);
  doc.text(`:  ${report.year}`, 163, 53);
  doc.line(166, 54, 198, 54);
}

function table(doc, rows, report, isLast) {
  const top = 58;
  const headH = 11;
  let x = LEFT;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  for (const c of COLS) {
    if (c.key === 'flight') {
      doc.rect(x, top, 36, headH / 2);
      cellText(doc, 'TIME', x, top, 36, headH / 2);
      doc.rect(x, top + headH / 2, c.w, headH / 2);
      cellText(doc, c.label, x, top + headH / 2, c.w, headH / 2);
    } else if (c.key === 'sim') {
      doc.rect(x, top + headH / 2, c.w, headH / 2);
      cellText(doc, c.label, x, top + headH / 2, c.w, headH / 2);
    } else {
      doc.rect(x, top, c.w, headH);
      cellText(doc, c.label, x, top, c.w, headH);
    }
    x += c.w;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  let y = top + headH;
  for (let i = 0; i < ROWS; i++) {
    const row = rows[i];
    x = LEFT;
    for (const c of COLS) {
      doc.rect(x, y, c.w, ROW_H);
      if (row) cellText(doc, row[c.key], x, y, c.w, ROW_H, c.align || 'center');
      x += c.w;
    }
    y += ROW_H;
  }

  // TOTAL row: label + sums only on the last page.
  const totalStart = COLS.slice(0, 6).reduce((s, c) => s + c.w, 0);
  doc.rect(LEFT, y, totalStart, ROW_H);
  x = LEFT + totalStart;
  for (const c of COLS.slice(6)) {
    doc.rect(x, y, c.w, ROW_H);
    x += c.w;
  }
  if (isLast) {
    doc.setFont('helvetica', 'bold');
    const routeX = LEFT + COLS.slice(0, 3).reduce((s, c) => s + c.w, 0);
    cellText(doc, 'TOTAL', routeX, y, 27, ROW_H, 'left');
    const flightX = LEFT + totalStart;
    cellText(doc, report.totalFlight, flightX, y, 18, ROW_H);
    cellText(doc, report.totalSim, flightX + 18, y, 18, ROW_H);
    doc.setFont('helvetica', 'normal');
  }
  return y + ROW_H;
}

function footer(doc, startY) {
  const y0 = startY + 5;
  doc.setFontSize(7.5);

  // FLIGHT TIME CURRENT RECORD (printed empty, as on the paper form).
  const fx = LEFT;
  const dateW = 36;
  const tW = 26;
  const h = 4.6;
  doc.setFont('helvetica', 'bold');
  doc.rect(fx, y0, dateW + tW * 2, h);
  cellText(doc, 'FLIGHT TIME CURRENT RECORD', fx, y0, dateW + tW * 2, h, 'left');
  doc.setFont('helvetica', 'normal');
  doc.rect(fx, y0 + h, dateW, h * 2);
  cellText(doc, 'DATE', fx, y0 + h, dateW, h);
  doc.rect(fx + dateW, y0 + h, tW * 2, h);
  cellText(doc, 'TOTAL TIME', fx + dateW, y0 + h, tW * 2, h);
  doc.rect(fx + dateW, y0 + h * 2, tW, h);
  cellText(doc, 'FLIGHT', fx + dateW, y0 + h * 2, tW, h);
  doc.rect(fx + dateW + tW, y0 + h * 2, tW, h);
  cellText(doc, 'SIMULATOR', fx + dateW + tW, y0 + h * 2, tW, h);
  let ry = y0 + h * 3;
  for (let i = 0; i < 5; i++) {
    doc.rect(fx, ry, dateW, h);
    cellText(doc, '_____ TO _____', fx, ry, dateW, h);
    doc.rect(fx + dateW, ry, tW, h);
    doc.rect(fx + dateW + tW, ry, tW, h);
    ry += h;
  }
  doc.rect(fx, ry, dateW, h);
  cellText(doc, 'TOTAL THIS MONTH', fx, ry, dateW, h, 'left');
  doc.rect(fx + dateW, ry, tW, h);
  doc.rect(fx + dateW + tW, ry, tW, h);

  // Signature boxes.
  const bw = 36;
  const sx = 198 - bw * 2;
  doc.setFontSize(7);
  doc.rect(sx, y0, bw, 8);
  cellText(doc, 'CHIEF FOO', sx, y0, bw, 8);
  doc.rect(sx + bw, y0, bw, 8);
  cellText(doc, 'CHIEF FLIGHT INSTRUCTOR', sx + bw, y0, bw, 8);
  doc.setFontSize(7.5);
  doc.rect(sx, y0 + 8, bw, 16);
  doc.rect(sx + bw, y0 + 8, bw, 16);

  // Remark legend.
  const ly = y0 + 29;
  doc.setFont('helvetica', 'bold');
  doc.text('REMARK :', 104, ly);
  doc.setFont('helvetica', 'normal');
  const legend = [
    ['NF : Night Flight', 'XC : Nav X-Country', 'IF : Instrument Flight', 'VF : Visual Flight'],
    ['CF : Check Flight', 'PX : Prog Check', 'PC : Proff Check', 'FF : Ferry Flight'],
    ['SA : SE Airplane', 'MA : ME Airplane', 'SH : SE Helicopter', 'MH : ME Helicopter'],
  ];
  legend.forEach((col, ci) => {
    col.forEach((t, ri) => doc.text(t, 104 + ci * 32, ly + 4.5 + ri * 4));
  });

  doc.setFontSize(7);
  doc.text('Form No. 141D-01-010 (Jan 2020)', LEFT, 290);
}

/** Render the Instructor Log for one month. JsPDF is window.jspdf.jsPDF. */
export function renderOfficePdf(report, opts, JsPDF) {
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setLineWidth(0.2);
  report.pages.forEach((rows, i) => {
    if (i > 0) doc.addPage();
    header(doc, report, opts || {});
    const end = table(doc, rows, report, i === report.pages.length - 1);
    footer(doc, end);
  });
  return doc;
}
