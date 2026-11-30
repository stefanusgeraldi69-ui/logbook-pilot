import { test, eq, ok } from './harness.js';
import { mk } from './fixtures.js';
import { buildOfficeReport } from '../app/js/report-office.js';
import { buildPersonalPages } from '../app/js/report-personal.js';
import { renderOfficePdf } from '../app/js/pdf-office.js';
import { renderPersonalPdf } from '../app/js/pdf-personal.js';

const J = () => window.jspdf.jsPDF;

test('office pdf: halaman, teks, TOTAL sekali', () => {
  const es = Array.from({ length: 31 }, (_, i) => mk({ date: '2024-02-10', durationMin: 60, reg: 'PK-AEC', createdAt: String(i).padStart(2, '0') }));
  const doc = renderOfficePdf(buildOfficeReport(es, '2024-02'), { name: 'ST' }, J());
  const out = doc.output();
  eq(doc.getNumberOfPages(), 2);
  for (const t of ['INSTRUCTOR LOG', 'PK-AEC', '31:00', 'FEBRUARY', 'CHIEF FLIGHT INSTRUCTOR', 'Form No. 141D-01-010 \\(Jan 2020\\)']) ok(out.includes(t), t);
  eq(out.split('(TOTAL)').length - 1, 1);
});

test('office pdf bulan kosong tetap 1 halaman', () => {
  eq(renderOfficePdf(buildOfficeReport([], '2024-02'), { name: 'ST' }, J()).getNumberOfPages(), 1);
});

test('personal pdf', () => {
  const es = Array.from({ length: 17 }, (_, i) => mk({ date: '2024-11-01', durationMin: 60, createdAt: String(i).padStart(2, '0') }));
  const doc = renderPersonalPdf(buildPersonalPages(es, { asOf: '', values: {} }, {}, 'decimal'), { mode: 'decimal' }, J());
  const out = doc.output();
  eq(doc.getNumberOfPages(), 2);
  for (const t of ['Page Total', 'Amount Forward', 'Total to Date', 'I certify that the statements made by me on this form are true.', 'PK-ARB']) ok(out.includes(t), t);
});

test('office pdf: built-in Kemenhub and PPI logos are bundled and drawn', async () => {
  const load = async (p) => {
    const res = await fetch(p);
    ok(res.ok, p);
    const blob = await res.blob();
    return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  };
  const logos = { left: await load('../app/img/logo-kemenhub.png'), right: await load('../app/img/logo-ppi.png') };
  const out = renderOfficePdf(buildOfficeReport([], '2024-02'), { name: 'ST', logos }, J()).output();
  ok(out.split('/Subtype /Image').length - 1 >= 2, 'two logos');
});
