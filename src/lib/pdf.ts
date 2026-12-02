import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, degrees, PageSizes } from 'pdf-lib';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfHandle = pdfjs.PDFDocumentProxy;

export async function loadPdf(bytes: Uint8Array, password?: string): Promise<PdfHandle> {
  return pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false }).promise;
}

export interface RenderQuality {
  /** Device pixels per CSS pixel. Defaults to 1, the canvas' own size. */
  pixelRatio?: number;
  /** Size the render from the page and this screen's density instead of pixelRatio. */
  auto?: boolean;
  /** Extra sampling on top of the screen density, so text stays crisp between zoom steps. */
  extra?: number;
}

/** Ceiling for a preview canvas, about 48 MB of pixels, so deep zooms stay responsive. */
export const PREVIEW_MAX_PIXELS = 12_000_000;
const MAX_PIXEL_RATIO = 3;

export function previewPixelRatio(cssWidth: number, cssHeight: number, extra = 1.25): number {
  const density = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const area = cssWidth * cssHeight;
  const budget = area > 0 ? Math.sqrt(PREVIEW_MAX_PIXELS / area) : MAX_PIXEL_RATIO;
  const ratio = Math.min(MAX_PIXEL_RATIO, density * extra, budget);
  return Number.isFinite(ratio) && ratio > 1 ? ratio : 1;
}

export interface RenderedPage {
  canvas: HTMLCanvasElement;
  /** Layout size in CSS pixels; the canvas itself holds pixelRatio times as many. */
  width: number;
  height: number;
  scale: number;
  pixelRatio: number;
}

export async function renderPageToCanvas(doc: PdfHandle, pageNumber: number, scale = 1.2, canvas?: HTMLCanvasElement, quality: RenderQuality = {}): Promise<RenderedPage> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const target = canvas ?? document.createElement('canvas');
  const context = target.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas rendering is not available in this browser.');
  const requested = quality.pixelRatio ?? (quality.auto ? previewPixelRatio(viewport.width, viewport.height, quality.extra) : 1);
  const pixelRatio = Math.max(1, Math.min(MAX_PIXEL_RATIO, Number.isFinite(requested) ? requested : 1));
  const deviceViewport = pixelRatio === 1 ? viewport : page.getViewport({ scale: scale * pixelRatio });
  target.width = Math.ceil(deviceViewport.width);
  target.height = Math.ceil(deviceViewport.height);
  // Render into a private buffer: a second render on the same canvas would throw while the first is still running.
  const buffer = document.createElement('canvas');
  buffer.width = target.width;
  buffer.height = target.height;
  const bufferContext = buffer.getContext('2d', { alpha: false });
  if (!bufferContext) throw new Error('Canvas rendering is not available in this browser.');
  bufferContext.imageSmoothingEnabled = true;
  bufferContext.imageSmoothingQuality = 'high';
  await page.render({ canvasContext: bufferContext, viewport: deviceViewport, background: '#fff' }).promise;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(buffer, 0, 0);
  return { canvas: target, width: viewport.width, height: viewport.height, scale, pixelRatio };
}

export interface TextLine {
  text: string;
  y: number;
  x: number;
}

export async function getPageLines(doc: PdfHandle, pageNumber: number): Promise<TextLine[]> {
  const page = await doc.getPage(pageNumber);
  const content = await page.getTextContent();
  const rows: { text: string; x: number; y: number }[] = [];
  for (const item of content.items as Array<{ str?: string; transform?: number[]; hasEOL?: boolean }>) {
    if (!item.str?.trim() || !item.transform) continue;
    rows.push({ text: item.str, x: item.transform[4] ?? 0, y: item.transform[5] ?? 0 });
  }
  rows.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: TextLine[] = [];
  for (const item of rows) {
    let line = lines.find((candidate) => Math.abs(candidate.y - item.y) < 3.5);
    if (!line) {
      line = { text: '', x: item.x, y: item.y };
      lines.push(line);
    }
    line.text = `${line.text}${line.text ? ' ' : ''}${item.text}`;
    line.x = Math.min(line.x, item.x);
  }
  return lines.sort((a, b) => b.y - a.y);
}

export async function getDocumentText(doc: PdfHandle): Promise<string> {
  const parts: string[] = [];
  for (let page = 1; page <= doc.numPages; page += 1) {
    const lines = await getPageLines(doc, page);
    parts.push(lines.map((line) => line.text).join('\n'));
  }
  return parts.join('\n\n');
}

export async function searchDocument(doc: PdfHandle, query: string): Promise<{ page: number; text: string }[]> {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return [];
  const matches: { page: number; text: string }[] = [];
  for (let page = 1; page <= doc.numPages; page += 1) {
    const lines = await getPageLines(doc, page);
    for (const line of lines) {
      if (line.text.toLocaleLowerCase().includes(needle)) matches.push({ page, text: line.text });
    }
  }
  return matches;
}

export async function reorderPdf(bytes: Uint8Array, order: number[]): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, { updateMetadata: false });
  if (order.length !== source.getPageCount() || new Set(order).size !== order.length || order.some((i) => i < 0 || i >= source.getPageCount())) throw new Error('Invalid page order.');
  const output = await PDFDocument.create({ updateMetadata: false });
  const copied = await output.copyPages(source, order);
  copied.forEach((page) => output.addPage(page));
  return output.save();
}

/** The page's own /Rotate, the turn PDF.js applies when it shows the page. */
export async function pageRotation(doc: PdfHandle, index: number): Promise<number> {
  const page = await doc.getPage(index + 1);
  return page.rotate ?? 0;
}

export async function rotatePage(bytes: Uint8Array, index: number, amount = 90): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const page = doc.getPage(index);
  page.setRotation(degrees((page.getRotation().angle + amount + 360) % 360));
  return doc.save();
}

export async function duplicatePage(bytes: Uint8Array, index: number): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, { updateMetadata: false });
  const output = await PDFDocument.create({ updateMetadata: false });
  const order = Array.from({ length: source.getPageCount() }, (_, i) => i);
  order.splice(index + 1, 0, index);
  const pages = await output.copyPages(source, order);
  pages.forEach((page) => output.addPage(page));
  return output.save();
}

export async function deletePage(bytes: Uint8Array, index: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (doc.getPageCount() <= 1) throw new Error('A PDF must keep at least one page.');
  doc.removePage(index);
  return doc.save();
}

export async function insertBlankPage(bytes: Uint8Array, index: number, size: [number, number] = PageSizes.Letter): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  doc.insertPage(index, size);
  return doc.save();
}

export async function extractPages(bytes: Uint8Array, indices: number[]): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, { updateMetadata: false });
  const output = await PDFDocument.create({ updateMetadata: false });
  const pages = await output.copyPages(source, indices);
  pages.forEach((page) => output.addPage(page));
  return output.save();
}

export function parsePageRanges(value: string, pageCount: number): number[] {
  const indices = new Set<number>();
  for (const part of value.split(',').map((v) => v.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (start < 1 || end < start || end > pageCount) throw new Error(`Invalid page range: ${part}`);
      for (let page = start; page <= end; page += 1) indices.add(page - 1);
    } else {
      const page = Number(part);
      if (!Number.isInteger(page) || page < 1 || page > pageCount) throw new Error(`Invalid page number: ${part}`);
      indices.add(page - 1);
    }
  }
  return [...indices].sort((a, b) => a - b);
}
