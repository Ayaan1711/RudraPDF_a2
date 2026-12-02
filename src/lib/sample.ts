import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function createWelcomePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: rgb(0.97, 0.98, 1) });
  page.drawRectangle({ x: 48, y: 48, width: 516, height: 696, borderColor: rgb(0.83, 0.87, 0.94), borderWidth: 1 });
  page.drawText('Your documents stay yours.', { x: 84, y: 594, size: 31, font: bold, color: rgb(0.11, 0.17, 0.28) });
  page.drawText('A private PDF toolkit, running entirely on this device.', { x: 84, y: 558, size: 14, font, color: rgb(0.28, 0.34, 0.43) });
  page.drawText('Open a PDF to begin, or explore the tools with this sample.', { x: 84, y: 502, size: 12, font, color: rgb(0.28, 0.34, 0.43) });
  page.drawText('No account. No upload. No watermark. MIT licensed.', { x: 84, y: 478, size: 12, font, color: rgb(0.28, 0.34, 0.43) });
  page.drawRectangle({ x: 84, y: 359, width: 444, height: 1, color: rgb(0.88, 0.9, 0.94) });
  page.drawText('Try the editor', { x: 84, y: 324, size: 16, font: bold, color: rgb(0.11, 0.17, 0.28) });
  ['1. Choose a tool above the page to mark it up.', '2. Browse pages, forms, comments, and search in the left panel.', '3. Export a clean PDF whenever you are ready.'].forEach((line, index) => {
    page.drawText(line, { x: 84, y: 290 - index * 28, size: 12, font, color: rgb(0.28, 0.34, 0.43) });
  });
  return doc.save();
}
