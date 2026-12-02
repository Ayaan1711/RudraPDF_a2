import { describe, expect, it } from 'vitest';
import { MAX_FIT_ZOOM, MAX_ZOOM, MIN_ZOOM, clampZoom, fitZoomForWidth } from '../src/lib/zoom';

describe('Page zoom', () => {
  it('keeps a zoom inside the renderable range and rounds to whole percents', () => {
    expect(clampZoom(0.1)).toBe(MIN_ZOOM);
    expect(clampZoom(9)).toBe(MAX_ZOOM);
    expect(clampZoom(1.2345)).toBe(1.23);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('fits a page to the room it is given', () => {
    // A letter page at 612 px in a 393 px phone window, 14 px free on each side.
    expect(fitZoomForWidth(612, 393, 14)).toBe(0.6);
    expect(fitZoomForWidth(612, 1224)).toBe(1.5);
  });

  it('never magnifies a fit past the fit ceiling, but a narrow window still shrinks it', () => {
    expect(fitZoomForWidth(200, 1200)).toBe(MAX_FIT_ZOOM);
    expect(fitZoomForWidth(1200, 300)).toBe(MIN_ZOOM);
  });

  it('falls back to 100% when the page or the room cannot be measured', () => {
    expect(fitZoomForWidth(0, 400)).toBe(1);
    expect(fitZoomForWidth(612, 0)).toBe(1);
    expect(fitZoomForWidth(612, 10, 14)).toBe(MIN_ZOOM);
  });
});
