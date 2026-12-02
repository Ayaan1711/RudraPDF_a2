import { degrees, PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPORT_OPTIONS, exportPdf } from '../src/lib/export';
import { normalizeRotation, turnAnnotation, turnViewRect, turnViewPoint, viewPointToPage, viewRectToPage } from '../src/lib/rotation';
import { lineEnds } from '../src/lib/annotations';
import type { Annotation } from '../src/lib/types';

describe('Mark-ups on turned pages', () => {
  it('leaves coordinates alone without a turn and normalizes odd angles', () => {
    expect(viewRectToPage({ x: 0.2, y: 0.2, w: 0.25, h: 0.1 }, 0)).toEqual({ x: 0.2, y: 0.2, w: 0.25, h: 0.1 });
    expect(viewPointToPage({ x: 0.3, y: 0.6 }, 360)).toEqual({ x: 0.3, y: 0.6 });
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
  });

  it('turns a rectangle with the page', () => {
    const rect = { x: 0.2, y: 0.2, w: 0.25, h: 0.1 };
    const close = (got: { x: number; y: number; w: number; h: number }, want: typeof got) => {
      expect(got.x).toBeCloseTo(want.x);
      expect(got.y).toBeCloseTo(want.y);
      expect(got.w).toBeCloseTo(want.w);
      expect(got.h).toBeCloseTo(want.h);
    };
    close(viewRectToPage(rect, 90), { x: 0.2, y: 0.55, w: 0.1, h: 0.25 });
    close(viewRectToPage(rect, 180), { x: 0.55, y: 0.7, w: 0.25, h: 0.1 });
    close(viewRectToPage(rect, 270), { x: 0.7, y: 0.2, w: 0.1, h: 0.25 });
  });

  it('turns a point with the page and keeps it inside the page', () => {
    const point = viewPointToPage({ x: 0.2, y: 0.3 }, 90);
    expect(point.x).toBeCloseTo(0.3);
    expect(point.y).toBeCloseTo(0.8);
    const { x, y } = viewRectToPage({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, 270);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y + 0.3).toBeLessThanOrEqual(1.0001);
  });

  it('turns a whole mark-up so it stays over what it was drawn on', () => {
    expect(turnViewPoint({ x: 0.2, y: 0.3 }, 0, 0)).toEqual({ x: 0.2, y: 0.3 });
    expect(turnViewPoint({ x: 0.2, y: 0.3 }, 0, 90)).toEqual({ x: 0.7, y: 0.2 });
    // A mark turns with the content under it, so another quarter turn is another quarter turn.
    expect(turnViewPoint({ x: 0.2, y: 0.3 }, 90, 180)).toEqual({ x: 0.7, y: 0.19999999999999996 });
    const box = turnViewRect({ x: 0.2, y: 0.2, w: 0.25, h: 0.1 }, 0, 90);
    expect(box.x).toBeCloseTo(0.7); expect(box.y).toBeCloseTo(0.2);
    expect(box.w).toBeCloseTo(0.1); expect(box.h).toBeCloseTo(0.25);
    // Four quarter turns bring a mark back exactly where it started.
    let rect = { x: 0.14, y: 0.26, w: 0.3, h: 0.12 };
    for (let turn = 0; turn < 4; turn += 1) rect = turnViewRect(rect, turn * 90, (turn + 1) * 90);
    expect(rect.x).toBeCloseTo(0.14); expect(rect.y).toBeCloseTo(0.26);
    expect(rect.w).toBeCloseTo(0.3); expect(rect.h).toBeCloseTo(0.12);
  });

  it('turns a line and its end points together', () => {
    const line: Annotation = {
      id: 'l', page: 0, kind: 'line', x: 0.2, y: 0.2, w: 0.25, h: 0.1, color: '#111', opacity: 1, strokeWidth: 2,
      points: [{ x: 0.2, y: 0.2 }, { x: 0.45, y: 0.3 }],
    };
    const turned = turnAnnotation(line, 0, 90);
    expect(turned.points?.[0].x).toBeCloseTo(0.8); expect(turned.points?.[0].y).toBeCloseTo(0.2);
    expect(turned.points?.[1].x).toBeCloseTo(0.7); expect(turned.points?.[1].y).toBeCloseTo(0.45);
    const back = turnAnnotation(turned, 90, 0);
    expect(back.x).toBeCloseTo(0.2); expect(back.y).toBeCloseTo(0.2);
    expect(back.points?.[0].x).toBeCloseTo(0.2); expect(back.points?.[0].y).toBeCloseTo(0.2);
  });

  it('reads a line as its end points, and an older one as its box diagonal', () => {
    const line: Annotation = {
      id: 'l', page: 0, kind: 'line', x: 0.2, y: 0.2, w: 0.4, h: 0.1, color: '#111', opacity: 1, strokeWidth: 2,
      points: [{ x: 0.2, y: 0.3 }, { x: 0.6, y: 0.2 }],
    };
    expect(lineEnds(line)).toEqual([{ x: 0.2, y: 0.3 }, { x: 0.6, y: 0.2 }]);
    const older: Annotation = { ...line, points: undefined };
    const [from, to] = lineEnds(older);
    expect(from).toEqual({ x: 0.2, y: 0.2 });
    expect(to.x).toBeCloseTo(0.6); expect(to.y).toBeCloseTo(0.3);
  });

  it('writes wrapped text and upright decorations into a turned page', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([612, 792]);
    page.setRotation(degrees(90));
    const bytes = await source.save();
    const output = await exportPdf(bytes, [{
      id: 'text', page: 0, kind: 'text', x: 0.2, y: 0.2, w: 0.3, h: 0.2,
      color: '#111111', opacity: 1, strokeWidth: 1, text: 'A long note that has to wrap over several lines inside its box',
    }], {
      ...DEFAULT_EXPORT_OPTIONS, pageNumbers: true, watermark: 'RudraPDF', watermarkOpacity: 0.14,
      metadata: { title: '', author: '', subject: '', keywords: '' },
    });
    const reopened = await PDFDocument.load(output);
    expect(reopened.getPageCount()).toBe(1);
    expect(reopened.getPage(0).getRotation().angle).toBe(90);
  });

  it('exports a turned page with a mark-up and keeps the rotation', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([612, 792]);
    page.setRotation(degrees(90));
    const bytes = await source.save();
    const output = await exportPdf(bytes, [{
      id: 'turned', page: 0, kind: 'highlight', x: 0.2, y: 0.2, w: 0.25, h: 0.1,
      color: '#ffd400', opacity: 0.8, strokeWidth: 2,
    }], {
      ...DEFAULT_EXPORT_OPTIONS,
      metadata: { title: '', author: '', subject: '', keywords: '' },
    });
    const reopened = await PDFDocument.load(output);
    expect(reopened.getPageCount()).toBe(1);
    expect(reopened.getPage(0).getRotation().angle).toBe(90);
  });
});
