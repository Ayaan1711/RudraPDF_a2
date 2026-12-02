import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';

/**
 * The budgets for awkward files, measured here rather than guessed: a long book,
 * a page carrying thousands of marks, and a file that is not a PDF at all. Times
 * are for this laptop; a phone is slower, so it is given twice the room.
 */
const desktop = { book: 4000, marks: 2500 };

async function book(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pages; index += 1) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Page ${index + 1}`, { x: 48, y: 740, size: 18, font });
  }
  return doc.save({ useObjectStreams: true });
}

async function marked(marks: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let index = 0; index < Math.ceil(marks / 20); index += 1) {
    const page = doc.addPage([612, 792]);
    for (let mark = 0; mark < 20; mark += 1) {
      page.drawRectangle({ x: 40 + (mark % 5) * 100, y: 60 + index * 30, width: 60, height: 18, borderWidth: 1 });
    }
  }
  return doc.save({ useObjectStreams: true });
}

const timed = async <T>(run: () => Promise<T>) => {
  const started = performance.now();
  const value = await run();
  return { value, ms: performance.now() - started };
};

describe('the budget for awkward files', () => {
  it('opens a 200-page book inside the time to first page', async () => {
    const bytes = await book(200);
    const opened = await timed(() => PDFDocument.load(bytes));
    expect(opened.value.getPageCount()).toBe(200);
    expect(opened.ms).toBeLessThan(desktop.book);
  });

  it('opens a file carrying 4,000 marks inside its budget', async () => {
    const bytes = await marked(4000);
    const opened = await timed(() => PDFDocument.load(bytes));
    expect(opened.value.getPageCount()).toBe(200);
    expect(opened.ms).toBeLessThan(desktop.marks);
  });

  it('refuses a damaged file instead of waiting on it', async () => {
    const damaged = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x00, 0x00, 0x13, 0x37]);
    const opened = await timed(() => PDFDocument.load(damaged).then(() => 'opened', () => 'refused'));
    expect(opened.value).toBe('refused');
    expect(opened.ms).toBeLessThan(desktop.marks);
  });
});
