import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import type { PDFFont, RGB } from 'pdf-lib';
import { loadPdf, renderPageToCanvas } from './pdf';
import { normalizeRotation, viewPointToPage, viewRectToPage } from './rotation';
import { lineEnds } from './annotations';
import type { Annotation, DocumentMetadata, ExportOptions } from './types';

const PREFS_KEY = 'rudrapdf.export';

/** The studio's muted grey, the colour the watermark and page numbers use until one is chosen. */
export const DEFAULT_DECOR_COLOR = '#5a606b';

export const DEFAULT_EXPORT_OPTIONS: Omit<ExportOptions, 'metadata'> = {
  flattenForms: false,
  pageNumbers: false,
  pageNumberSkipFirst: false,
  pageNumberFormat: 'plain',
  pageNumberCorner: 'bottom-center',
  watermark: '',
  watermarkColor: DEFAULT_DECOR_COLOR,
  watermarkOpacity: 0.14,
  watermarkSize: 0.075,
  watermarkPosition: 'diagonal',
};

/** The watermark and numbering last chosen, so the next export opens with them. */
export function readExportPrefs(): Partial<ExportOptions> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const held = localStorage.getItem(PREFS_KEY);
    return held ? JSON.parse(held) as Partial<ExportOptions> : {};
  } catch { return {}; }
}

export function storeExportPrefs(options: ExportOptions) {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(options)); } catch { /* storage can be unavailable in private contexts */ }
}

function winAnsi(text: string): string {
  const punctuation: Record<string, string> = { '—': '-', '–': '-', '…': '...', '“': '"', '”': '"', '‘': "'", '’': "'", '•': '-', '−': '-' };
  return Array.from(text, (char) => punctuation[char] ?? (char.codePointAt(0)! <= 255 ? char : '?')).join('');
}

function color(hex: string) {
  const clean = hex.replace('#', '');
  const value = Number.parseInt(clean.length === 3 ? clean.split('').map((part) => part + part).join('') : clean, 16);
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

function fontFor(doc: PDFDocument, font: Annotation['font'], bold = false, italic = false) {
  const family = font ?? 'Helvetica';
  const key = family === 'TimesRoman'
    ? bold ? italic ? StandardFonts.TimesRomanBoldItalic : StandardFonts.TimesRomanBold : italic ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman
    : family === 'Courier'
      ? bold ? italic ? StandardFonts.CourierBoldOblique : StandardFonts.CourierBold : italic ? StandardFonts.CourierOblique : StandardFonts.Courier
      : bold ? italic ? StandardFonts.HelveticaBoldOblique : StandardFonts.HelveticaBold : italic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica;
  return doc.embedStandardFont(key);
}

type PdfPage = ReturnType<PDFDocument['getPages']>[number];

/** Break text into lines that fit a width, as the preview does with CSS. */
function wrapLines(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(candidate, size) > width) { lines.push(line); line = word; }
      else line = candidate;
    }
    lines.push(line);
  }
  return lines;
}

/** The page as the reader sees it: a turned page is as wide and tall as its turn makes it. */
function viewSize(page: PdfPage) {
  const { width, height } = page.getSize();
  const turned = normalizeRotation(page.getRotation().angle);
  return turned === 90 || turned === 270 ? { width: height, height: width } : { width, height };
}

/**
 * Draw text from the top of its box down, one line at a time, in the turned view:
 * every line starts where the reader sees it start and is turned with the page, so a
 * note on a turned page reads the way it was written rather than sideways.
 */
function drawTextInBox(page: PdfPage, text: string, font: PDFFont, box: { x: number; y: number; w: number; h: number }, rotation: number, size: number, color: RGB, alpha: number, inset = 0) {
  const { width, height } = page.getSize();
  const view = viewSize(page);
  const left = box.x * view.width + inset;
  const top = box.y * view.height + inset;
  const room = Math.max(8, box.w * view.width - inset * 2);
  const depth = Math.max(8, box.h * view.height - inset * 2);
  const lineHeight = size * 1.22;
  let baseline = top + size;
  for (const line of wrapLines(text, font, size, room)) {
    if (baseline > top + depth + 1) break;
    if (line) {
      const mapped = viewPointToPage({ x: left / view.width, y: baseline / view.height }, rotation);
      page.drawText(line, { x: mapped.x * width, y: height - mapped.y * height, size, font, color, opacity: alpha, rotate: degrees(rotation) });
    }
    baseline += lineHeight;
  }
}

/** A size that fits the mark's box, never so small it cannot be read. */
function textSize(page: PdfPage, box: { w: number; h: number }) {
  const view = viewSize(page);
  return Math.max(8, Math.min(28, Math.min(box.w * view.width, box.h * view.height) * 0.16));
}

async function drawAnnotation(doc: PDFDocument, page: ReturnType<PDFDocument['getPages']>[number], annotation: Annotation) {
  const { width, height } = page.getSize();
  const rotation = page.getRotation().angle;
  const box = viewRectToPage({ x: annotation.x, y: annotation.y, w: annotation.w, h: annotation.h }, rotation);
  const x = box.x * width;
  const w = Math.max(0.002, box.w) * width;
  const h = Math.max(0.002, box.h) * height;
  const y = height - box.y * height - h;
  const ink = color(annotation.color || '#2463eb');
  const alpha = Math.max(0.05, Math.min(1, annotation.opacity ?? 1));
  const thickness = Math.max(0.5, annotation.strokeWidth ?? 2);

  if (annotation.kind === 'redact') {
    page.drawRectangle({ x, y, width: w, height: h, color: rgb(0, 0, 0), borderColor: rgb(0, 0, 0), opacity: 1 });
  } else if (annotation.kind === 'highlight') {
    page.drawRectangle({ x, y, width: w, height: h, color: ink, opacity: alpha * 0.4, borderWidth: 0 });
  } else if (annotation.kind === 'rect' || annotation.kind === 'note') {
    const fill = annotation.kind === 'note' ? rgb(1, 0.91, 0.55) : ink;
    page.drawRectangle({ x, y, width: w, height: h, color: annotation.fill || annotation.kind === 'note' ? fill : undefined, opacity: alpha, borderColor: ink, borderWidth: thickness });
    if (annotation.text || annotation.comment) {
      const font = await fontFor(doc, annotation.font, annotation.bold, annotation.italic);
      drawTextInBox(page, winAnsi(annotation.text ?? annotation.comment ?? ''), font, annotation, rotation, 12, rgb(0.12, 0.15, 0.2), 1, 5);
    }
  } else if (annotation.kind === 'ellipse') {
    page.drawEllipse({ x: x + w / 2, y: y + h / 2, xScale: w / 2, yScale: h / 2, color: annotation.fill ? ink : undefined, opacity: alpha, borderColor: ink, borderWidth: thickness });
  } else if (annotation.kind === 'line' || annotation.kind === 'arrow') {
    const onPage = (point: { x: number; y: number }) => {
      const mapped = viewPointToPage(point, rotation);
      return { x: mapped.x * width, y: height - mapped.y * height };
    };
    const [from, to] = lineEnds(annotation);
    const start = onPage(from);
    const end = onPage(to);
    page.drawLine({ start, end, thickness, color: ink, opacity: alpha });
    if (annotation.kind === 'arrow') {
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const head = 9 + thickness;
      for (const offset of [-0.5, 0.5]) {
        page.drawLine({ start: end, end: { x: end.x - head * Math.cos(angle + offset), y: end.y - head * Math.sin(angle + offset) }, thickness, color: ink, opacity: alpha });
      }
    }
  } else if (annotation.kind === 'ink' && annotation.points && annotation.points.length > 1) {
    for (let i = 1; i < annotation.points.length; i += 1) {
      const a = annotation.points[i - 1];
      const b = annotation.points[i];
      page.drawLine({ start: { x: a.x * width, y: height - a.y * height }, end: { x: b.x * width, y: height - b.y * height }, thickness, color: ink, opacity: alpha });
    }
  } else if (annotation.kind === 'text' || annotation.kind === 'signature') {
    const font = await fontFor(doc, annotation.font, annotation.bold, annotation.italic);
    drawTextInBox(page, winAnsi(annotation.text ?? ''), font, annotation, rotation, textSize(page, annotation), ink, alpha, 2);
  } else if (annotation.kind === 'image' && annotation.imageData) {
    const data = annotation.imageData;
    const bytes = Uint8Array.from(atob(data.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
    const image = data.startsWith('data:image/jpeg') ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
    page.drawImage(image, { x, y, width: w, height: h, opacity: alpha });
  }
}

async function drawCanvasAnnotation(ctx: CanvasRenderingContext2D, annotation: Annotation, width: number, height: number): Promise<void> {
  const x = annotation.x * width;
  const y = annotation.y * height;
  const w = Math.max(0.002, annotation.w) * width;
  const h = Math.max(0.002, annotation.h) * height;
  ctx.save();
  ctx.globalAlpha = annotation.kind === 'redact' ? 1 : Math.max(0.05, Math.min(1, annotation.opacity ?? 1));
  ctx.lineWidth = annotation.strokeWidth ?? 2;
  ctx.strokeStyle = annotation.color || '#2463eb';
  ctx.fillStyle = annotation.kind === 'redact' ? '#000' : annotation.color || '#2463eb';
  if (annotation.kind === 'redact' || annotation.kind === 'highlight' || annotation.kind === 'rect' || annotation.kind === 'note') {
    if (annotation.kind === 'redact') ctx.fillRect(x, y, w, h);
    else {
      if (annotation.kind === 'highlight' || annotation.fill || annotation.kind === 'note') {
        ctx.globalAlpha *= annotation.kind === 'highlight' ? 0.4 : 1;
        ctx.fillStyle = annotation.kind === 'note' ? '#ffe88c' : annotation.color;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeRect(x, y, w, h);
      if (annotation.text || annotation.comment) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#20242d';
        ctx.font = '12px sans-serif';
        ctx.fillText(annotation.text ?? annotation.comment ?? '', x + 5, y + 16, Math.max(20, w - 8));
      }
    }
  } else if (annotation.kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    if (annotation.fill) ctx.fill();
    ctx.stroke();
  } else if (annotation.kind === 'line' || annotation.kind === 'arrow') {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.stroke();
    if (annotation.kind === 'arrow') {
      const angle = Math.atan2(h, w); const size = 10;
      ctx.beginPath(); ctx.moveTo(x + w, y + h); ctx.lineTo(x + w - size * Math.cos(angle - 0.45), y + h - size * Math.sin(angle - 0.45));
      ctx.moveTo(x + w, y + h); ctx.lineTo(x + w - size * Math.cos(angle + 0.45), y + h - size * Math.sin(angle + 0.45)); ctx.stroke();
    }
  } else if (annotation.kind === 'ink' && annotation.points?.length) {
    ctx.beginPath(); annotation.points.forEach((point, index) => index ? ctx.lineTo(point.x * width, point.y * height) : ctx.moveTo(point.x * width, point.y * height)); ctx.stroke();
  } else if (annotation.kind === 'text' || annotation.kind === 'signature') {
    ctx.fillStyle = annotation.color; ctx.font = `${annotation.italic ? 'italic ' : ''}${annotation.bold ? 'bold ' : ''}${Math.max(12, h * 0.65)}px ${annotation.font === 'Courier' ? 'monospace' : annotation.font === 'TimesRoman' ? 'serif' : 'sans-serif'}`;
    ctx.fillText(annotation.text ?? '', x, y + h * 0.75, Math.max(20, w));
  } else if (annotation.kind === 'image' && annotation.imageData) {
    const image = new Image();
    await new Promise<void>((resolve) => { image.onload = () => resolve(); image.onerror = () => resolve(); image.src = annotation.imageData!; });
    if (image.complete && image.naturalWidth) ctx.drawImage(image, x, y, w, h);
  }
  ctx.restore();
}

// Page numbers and the watermark belong to the turned view, not to the page's own
// axes: they are placed where the reader sees them and turned with the page, so a
// rotated page still reads its number upright, and a watermark runs the way it was
// chosen to run.
function drawPageDecor(doc: PDFDocument, page: PdfPage, options: ExportOptions, pageNumber: number, totalPages: number) {
  const { width, height } = page.getSize();
  const rotation = page.getRotation().angle;
  const turned = normalizeRotation(rotation);
  const viewWidth = turned === 90 || turned === 270 ? height : width;
  const viewHeight = turned === 90 || turned === 270 ? width : height;
  const onPage = (view: { x: number; y: number }) => {
    const mapped = viewPointToPage(view, rotation);
    return { x: mapped.x * width, y: height - mapped.y * height };
  };
  const decorColor = color(options.watermarkColor || DEFAULT_DECOR_COLOR);
  if (options.pageNumbers && !(options.pageNumberSkipFirst && pageNumber === 1)) {
    const font = doc.embedStandardFont(StandardFonts.Helvetica);
    const text = options.pageNumberFormat === 'of' ? `${pageNumber} of ${totalPages}` : `${pageNumber}`;
    const size = 9;
    const textWidth = font.widthOfTextAtSize(text, size);
    const side = 24;
    const corner = options.pageNumberCorner;
    const left = corner === 'bottom-right' || corner === 'top-right' ? viewWidth - textWidth - side : (viewWidth - textWidth) / 2;
    const top = corner === 'top-right' ? 16 : viewHeight - 18;
    const spot = onPage({ x: left / viewWidth, y: top / viewHeight });
    page.drawText(text, { x: spot.x, y: spot.y, size, font, color: decorColor, rotate: degrees(rotation) });
  }
  const mark = options.watermark.trim();
  if (mark) {
    const font = doc.embedStandardFont(StandardFonts.HelveticaBold);
    const text = winAnsi(mark);
    // A size given as a share of the shorter side keeps the mark proportional on a
    // landscape page as well as a portrait one.
    const size = Math.max(6, Math.min(viewWidth, viewHeight) * Math.max(0.03, Math.min(0.16, options.watermarkSize || 0.075)));
    const textWidth = font.widthOfTextAtSize(text, size);
    const position = options.watermarkPosition;
    const angle = position === 'diagonal' ? 35 : 0;
    const turn = (angle * Math.PI) / 180;
    const spot = position === 'bottom'
      ? onPage({ x: 0.5 - (Math.cos(turn) * textWidth) / (2 * viewWidth), y: 0.92 })
      : onPage({
        x: 0.5 - (Math.cos(turn) * textWidth) / (2 * viewWidth),
        y: 0.5 + (Math.sin(turn) * textWidth) / (2 * viewHeight) - (size / 2) / viewHeight,
      });
    page.drawText(text, { x: spot.x, y: spot.y, size, font, color: decorColor, opacity: Math.max(0.03, Math.min(0.8, options.watermarkOpacity)), rotate: degrees(rotation + angle) });
  }
}

export async function exportPdf(bytes: Uint8Array, annotations: Annotation[], options: ExportOptions): Promise<Uint8Array> {
  const hasRedaction = annotations.some((annotation) => annotation.kind === 'redact');
  if (hasRedaction) {
    const source = await loadPdf(bytes);
    const output = await PDFDocument.create({ updateMetadata: false });
    for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
      const { canvas, scale } = await renderPageToCanvas(source, pageNumber, 1.7);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to rasterize page for secure redaction.');
      for (const annotation of annotations.filter((item) => item.page === pageNumber - 1)) await drawCanvasAnnotation(ctx, annotation, canvas.width, canvas.height);
      const image = await output.embedPng(canvas.toDataURL('image/png'));
      const page = output.addPage([canvas.width / scale, canvas.height / scale]);
      page.drawImage(image, { x: 0, y: 0, width: canvas.width / scale, height: canvas.height / scale });
      drawPageDecor(output, page, options, pageNumber, source.numPages);
    }
    // Rebuilding from pixels intentionally discards source metadata, XMP, outlines,
    // attachments, optional-content layers, AcroForms, and original annotations.
    return output.save({ useObjectStreams: true });
  }

  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const pages = doc.getPages();
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    for (const annotation of annotations.filter((item) => item.page === pageIndex)) await drawAnnotation(doc, pages[pageIndex], annotation);
    if (options.flattenForms) {
      try { doc.getForm().flatten(); } catch { /* PDFs without AcroForms need no flattening. */ }
    }
    drawPageDecor(doc, pages[pageIndex], options, pageIndex + 1, pages.length);
  }
  const { metadata } = options;
  if (metadata.title.trim()) doc.setTitle(winAnsi(metadata.title.trim()));
  if (metadata.author.trim()) doc.setAuthor(winAnsi(metadata.author.trim()));
  if (metadata.subject.trim()) doc.setSubject(winAnsi(metadata.subject.trim()));
  if (metadata.keywords.trim()) doc.setKeywords(metadata.keywords.split(',').map((item) => winAnsi(item.trim())).filter(Boolean));
  return doc.save({ useObjectStreams: true });
}

export function downloadBytes(bytes: Uint8Array, filename: string, type = 'application/pdf') {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  // The download attribute is what keeps the studio open: the blank target is not
  // used, because where downloads are blocked it navigates the tab to the file and
  // the open document is lost.
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => anchor.remove(), 0);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}



/** The file a share sheet hands to Messages, Mail or Files. */
export function bytesFile(bytes: Uint8Array, filename: string): File {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer], filename, { type: 'application/pdf' });
}

export function canShareBytes(bytes: Uint8Array, filename: string): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare || !navigator.share) return false;
  try { return navigator.canShare({ files: [bytesFile(bytes, filename)] }); } catch { return false; }
}

/** Offer the file where the reader can send it on; false when this browser has no share sheet. */
export async function shareBytes(bytes: Uint8Array, filename: string): Promise<boolean> {
  if (!canShareBytes(bytes, filename)) return false;
  try { await navigator.share({ files: [bytesFile(bytes, filename)], title: filename }); return true; } catch { return false; }
}

export type Delivery = 'shared' | 'downloaded';

/** On a phone an export goes to the share sheet; on a laptop it is downloaded. */
export async function deliverBytes(bytes: Uint8Array, filename: string, preferShare = false): Promise<Delivery> {
  if (preferShare && await shareBytes(bytes, filename)) return 'shared';
  downloadBytes(bytes, filename);
  return 'downloaded';
}
