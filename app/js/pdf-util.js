// Small drawing helpers shared by both PDF layouts (units: mm).

/** Shorten text with an ellipsis until it fits the width at the current font size. */
export function fitText(doc, text, width) {
  let t = String(text ?? '');
  if (doc.getTextWidth(t) <= width) return t;
  while (t.length > 1 && doc.getTextWidth(`${t}…`) > width) t = t.slice(0, -1);
  return `${t}…`;
}

/**
 * Write text inside a box, vertically centred. align: 'left' | 'center' | 'right'.
 * Multi-line labels are passed as arrays.
 */
export function cellText(doc, text, x, y, w, h, align = 'center', pad = 0.8) {
  // User text may contain line breaks (remarks); a row has room for one line.
  const lines = Array.isArray(text) ? text : [String(text ?? '').replace(/\s*[\r\n]+\s*/g, ' ')];
  const size = doc.getFontSize();
  const lineH = size * 0.3528 * 1.15;
  const blockH = lineH * lines.length;
  let ty = y + (h - blockH) / 2 + lineH * 0.8;
  for (const line of lines) {
    const s = fitText(doc, line, w - pad * 2);
    if (s) {
      if (align === 'left') doc.text(s, x + pad, ty);
      else if (align === 'right') doc.text(s, x + w - pad, ty, { align: 'right' });
      else doc.text(s, x + w / 2, ty, { align: 'center' });
    }
    ty += lineH;
  }
}

/** Numbers are never shortened: shrink the font until the value fits the box. */
export function numberText(doc, text, x, y, w, h, align = 'center', pad = 0.4) {
  const s = String(text ?? '');
  if (!s) return;
  const base = doc.getFontSize();
  let size = base;
  while (size > 3.5 && doc.getTextWidth(s) > w - pad * 2) {
    size -= 0.25;
    doc.setFontSize(size);
  }
  cellText(doc, s, x, y, w, h, align, Math.min(pad, Math.max(0, (w - doc.getTextWidth(s)) / 2)));
  doc.setFontSize(base);
}

export function addImageSafe(doc, dataUrl, x, y, w, h) {
  if (!dataUrl) return;
  try {
    const format = /^data:image\/jpe?g/i.test(dataUrl) ? 'JPEG' : 'PNG';
    doc.addImage(dataUrl, format, x, y, w, h);
  } catch {
    // A broken logo must never stop the report.
  }
}
