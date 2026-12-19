// Finds points on the outline of a garment, given as image rows (see shape.js).
import { isSleevePixel } from './shape.js';

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const mean = (a, b) => (a + b) / 2;

export function interpolate(points, at) {
  const next = Math.max(1, points.findIndex(([position]) => position >= at));
  const [[y0, v0], [y1, v1]] = [points[next - 1], points[next]];
  return v0 + ((v1 - v0) * (at - y0)) / (y1 - y0);
}

/** The outline point that lies farthest in a direction. */
export function farthest(rows, [dx, dy], accepts) {
  let best = null;
  let bestReach = -Infinity;
  rows.forEach((runs, y) => {
    for (const x of runs.flatMap(([start, end]) => [start, end - 1])) {
      const reach = x * dx + y * dy;
      if (reach <= bestReach || !accepts(x, y)) continue;
      bestReach = reach;
      best = [x, y];
    }
  });
  return best;
}

export const topAt = (rows, x) => rows.findIndex((runs) => runs.some(([start, end]) => start <= x && end > x));

// A garment this close to the full length is meant to have it.
const FULL_LENGTH = 0.85;

/** Ends a short garment earlier on the pattern instead of stretching it. */
export function findCut(top, length, full, shortest) {
  return length >= (full - top) * FULL_LENGTH ? full : clamp(top + length, shortest, full);
}

export function findSleeveCorners(rows, sleeve, shoulder) {
  const isSleeve = (x, y) => isSleevePixel(x, y, rows, sleeve);
  const along = [sleeve.center.x - shoulder[0], sleeve.center.y - shoulder[1]];
  const length = Math.hypot(...along);
  const [ax, ay] = along.map((value) => value / length);
  const [nx, ny] = [sleeve.side * ay, -sleeve.side * ax];
  return {
    out: farthest(rows, [ax + nx, ay + ny], isSleeve),
    // Mostly along the sleeve, so the armpit does not win over the hem.
    inner: farthest(rows, [ax - 0.5 * nx, ay - 0.5 * ny], isSleeve),
  };
}

const isOpaque = (rows, [x, y]) => {
  const runs = rows[Math.round(y)] ?? [];
  return runs.some(([start, end]) => start <= x && end > x);
};

/** Moves a point along a direction, or against it, until it meets the outline. */
export function snapToEdge(rows, point, [dx, dy], reach) {
  const isInside = isOpaque(rows, point);
  const step = isInside ? 1 : -1;
  for (let moved = 1; moved <= reach; moved += 1) {
    const next = [point[0] + dx * moved * step, point[1] + dy * moved * step];
    if (isOpaque(rows, next) !== isInside) return next;
  }
  return point;
}
