/**
 * A page can carry a /Rotate, and PDF.js shows it turned: a mark-up the user draws
 * on that view has view coordinates, while PDF-lib writes into the page's own
 * coordinates. These helpers map one to the other, so exported mark-ups land on what
 * they cover on screen.
 */
import type { Annotation } from './types';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export function normalizeRotation(angle: number): 0 | 90 | 180 | 270 {
  const turned = ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
  return turned as 0 | 90 | 180 | 270;
}

/** Map a point from the turned view (top-left origin) to the page's own coordinates. */
export function viewPointToPage(point: Point, rotation: number): Point {
  switch (normalizeRotation(rotation)) {
    case 90: return { x: point.y, y: 1 - point.x };
    case 180: return { x: 1 - point.x, y: 1 - point.y };
    case 270: return { x: 1 - point.y, y: point.x };
    default: return { x: point.x, y: point.y };
  }
}

/** Map a rectangle from the turned view (top-left origin) to the page's own coordinates. */
export function viewRectToPage(rect: Rect, rotation: number): Rect {
  const w = Math.max(0.002, rect.w);
  const h = Math.max(0.002, rect.h);
  switch (normalizeRotation(rotation)) {
    case 90: return { x: rect.y, y: 1 - rect.x - w, w: h, h: w };
    case 180: return { x: 1 - rect.x - w, y: 1 - rect.y - h, w, h };
    case 270: return { x: 1 - rect.y - h, y: rect.x, w: h, h: w };
    default: return { x: rect.x, y: rect.y, w, h };
  }
}

/** Map a point from the page's own coordinates back into the turned view. */
export function pagePointToView(point: Point, rotation: number): Point {
  switch (normalizeRotation(rotation)) {
    case 90: return { x: 1 - point.y, y: point.x };
    case 180: return { x: 1 - point.x, y: 1 - point.y };
    case 270: return { x: point.y, y: 1 - point.x };
    default: return { x: point.x, y: point.y };
  }
}

/**
 * A mark is kept where the reader put it on the turned view. Turning the page turns
 * the content under it, so the mark travels with that content: the point it covered
 * on the page is the same point it covers after the turn.
 */
export function turnViewPoint(point: Point, fromRotation: number, toRotation: number): Point {
  const from = normalizeRotation(fromRotation);
  const to = normalizeRotation(toRotation);
  if (from === to) return { x: point.x, y: point.y };
  return pagePointToView(viewPointToPage(point, from), to);
}

/** The same turn, for a mark's box, as the box that holds its four turned corners. */
export function turnViewRect(rect: Rect, fromRotation: number, toRotation: number): Rect {
  const w = Math.max(0.002, rect.w);
  const h = Math.max(0.002, rect.h);
  if (normalizeRotation(fromRotation) === normalizeRotation(toRotation)) return { x: rect.x, y: rect.y, w, h };
  const corners = [
    turnViewPoint({ x: rect.x, y: rect.y }, fromRotation, toRotation),
    turnViewPoint({ x: rect.x + w, y: rect.y }, fromRotation, toRotation),
    turnViewPoint({ x: rect.x, y: rect.y + h }, fromRotation, toRotation),
    turnViewPoint({ x: rect.x + w, y: rect.y + h }, fromRotation, toRotation),
  ];
  const left = Math.min(...corners.map((corner) => corner.x));
  const top = Math.min(...corners.map((corner) => corner.y));
  const right = Math.max(...corners.map((corner) => corner.x));
  const bottom = Math.max(...corners.map((corner) => corner.y));
  return { x: left, y: top, w: Math.max(0.002, right - left), h: Math.max(0.002, bottom - top) };
}

/** Turn a whole mark-up with its page, so it stays over what it was drawn on. */
export function turnAnnotation<T extends Annotation>(annotation: T, fromRotation: number, toRotation: number): T {
  const box = turnViewRect(annotation, fromRotation, toRotation);
  const points = annotation.points?.map((point) => turnViewPoint(point, fromRotation, toRotation));
  return { ...annotation, ...box, points };
}
