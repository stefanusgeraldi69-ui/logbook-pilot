import { test, eq, ok } from './harness.js';

test('harness works', () => { eq({ b: 1, a: [1, 2] }, { a: [1, 2], b: 1 }); ok(true); });
test('jsPDF loaded', () => { ok(typeof window.jspdf?.jsPDF === 'function'); });
