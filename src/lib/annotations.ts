import type { Annotation } from './types';
import type { Point } from './rotation';

/**
 * A line is kept as its two end points, not as a box with a corner-to-corner
 * overlay: a diagonal drawn on a turned page cannot be written as a box, and the
 * two points map through the page's rotation one by one.
 */
export function lineEnds(annotation: Annotation): [Point, Point] {
  const points = annotation.points;
  if (points && points.length >= 2) return [points[0], points[points.length - 1]];
  return [
    { x: annotation.x, y: annotation.y },
    { x: annotation.x + annotation.w, y: annotation.y + annotation.h },
  ];
}
