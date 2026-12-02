import { PDFDocument } from 'pdf-lib';
import { loadPdf, renderPageToCanvas } from './pdf';

export interface CompressionOptions { dpi: number; quality: number; grayscale: boolean }

export async function compressPdf(bytes: Uint8Array, options: CompressionOptions): Promise<{ bytes: Uint8Array; mode: 'original' | 'lossless' | 'raster'; saved: number }> {
  const original = bytes.length;
  let lossless = bytes;
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const candidate = await doc.save({ useObjectStreams: true, updateFieldAppearances: false });
    if (candidate.length < original) lossless = candidate;
  } catch { /* Retain the exact source when it cannot be safely rewritten. */ }

  const source = await loadPdf(bytes);
  const rasterDoc = await PDFDocument.create({ updateMetadata: false });
  const scale = Math.max(0.65, Math.min(4, options.dpi / 72));
  for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
    const { canvas } = await renderPageToCanvas(source, pageNumber, scale);
    if (options.grayscale) {
      const context = canvas.getContext('2d');
      if (context) {
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
          const gray = Math.round(0.2126 * pixels.data[i] + 0.7152 * pixels.data[i + 1] + 0.0722 * pixels.data[i + 2]);
          pixels.data[i] = gray; pixels.data[i + 1] = gray; pixels.data[i + 2] = gray;
        }
        context.putImageData(pixels, 0, 0);
      }
    }
    const imageData = canvas.toDataURL('image/jpeg', Math.max(0.25, Math.min(0.94, options.quality)));
    const imageBytes = Uint8Array.from(atob(imageData.split(',')[1]), (char) => char.charCodeAt(0));
    const image = await rasterDoc.embedJpg(imageBytes);
    const page = rasterDoc.addPage([canvas.width / scale, canvas.height / scale]);
    page.drawImage(image, { x: 0, y: 0, width: canvas.width / scale, height: canvas.height / scale });
  }
  const raster = await rasterDoc.save({ useObjectStreams: true });
  // Rasterization is intentionally opt-in only when it saves at least 10% over
  // the best non-raster output. Otherwise keep text, forms, and vector content.
  if (raster.length <= Math.min(original, lossless.length) * 0.9) return { bytes: raster, mode: 'raster', saved: Math.max(0, original - raster.length) };
  if (lossless.length < original) return { bytes: lossless, mode: 'lossless', saved: original - lossless.length };
  return { bytes, mode: 'original', saved: 0 };
}
