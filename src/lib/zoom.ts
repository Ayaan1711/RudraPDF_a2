/** The zoom range every page view shares, from the studio's phone fit to the ± buttons. */
export const MIN_ZOOM = 0.4;
export const MAX_ZOOM = 4;
/** A fit never magnifies a page beyond this, so a small page stays a page. */
export const MAX_FIT_ZOOM = 1.5;

/** Keep a zoom inside the range the page can render, rounded to the 1% the controls show. */
export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

/**
 * The zoom at which a page `pageWidth` CSS px wide (at 100%) fills `availableWidth`,
 * with `margin` px kept free on each side. Bad measurements fall back to 100%.
 */
export function fitZoomForWidth(pageWidth: number, availableWidth: number, margin = 0): number {
  if (!(pageWidth > 0) || !(availableWidth > 0)) return 1;
  const room = availableWidth - margin * 2;
  if (room <= 0) return MIN_ZOOM;
  return clampZoom(Math.min(MAX_FIT_ZOOM, room / pageWidth));
}
