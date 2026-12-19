// A single shoe photographed from the side becomes a pair, one on each foot, toes turned out.
import { createCanvas, readPixels } from './canvas.js';
import { getRows } from './shape.js';

// Wider than this for its height, a photo shows one shoe from the side.
const SINGLE_ASPECT = 1.6;
const PIXELS_PER_UNIT = 2400;
// In canvas units. "length" is shortened, because a shoe turned outwards is seen at an angle.
const SHOE = Object.freeze({ heel: 0.009, length: 0.095, trueLength: 0.132, ground: 0.967, toeDrop: 0.007 });

/** The toe is the low end of the shoe: 1 when it points right, -1 left, 0 when unclear. */
export function findToe(rows) {
  const left = Math.min(...rows.flatMap((runs) => runs.map(([start]) => start)));
  const right = Math.max(...rows.flatMap((runs) => runs.map(([, end]) => end)));
  const width = right - left;
  if (!(width / rows.length >= SINGLE_ASPECT)) return 0;
  const heightAt = (share) => {
    const x = left + width * share;
    return rows.length - rows.findIndex((runs) => runs.some(([start, end]) => start <= x && end > x));
  };
  return heightAt(0.12) >= heightAt(0.88) ? 1 : -1;
}

/** Returns null when the photo already shows a pair, or a shoe from another angle. */
export function pairShoe(shoe) {
  const toe = findToe(getRows(readPixels(shoe)));
  if (toe === 0) return null;
  const height = SHOE.trueLength * (shoe.height / shoe.width);
  const total = { width: (SHOE.heel + SHOE.length) * 2, height: height + SHOE.toeDrop };
  const { canvas, context } = createCanvas(
    Math.round(total.width * PIXELS_PER_UNIT), Math.round(total.height * PIXELS_PER_UNIT),
  );
  context.imageSmoothingQuality = 'high';
  for (const side of [-1, 1]) {
    context.setTransform(side * PIXELS_PER_UNIT, 0, 0, PIXELS_PER_UNIT, canvas.width / 2, 0);
    // From the heel outwards, sinking slightly towards the toe, which is closer to the viewer.
    context.transform(1, SHOE.toeDrop / SHOE.length, 0, 1, SHOE.heel, 0);
    if (toe < 0) context.transform(-1, 0, 0, 1, SHOE.length, 0);
    context.drawImage(shoe, 0, 0, SHOE.length, height);
  }
  return {
    canvas,
    aspect: canvas.width / canvas.height,
    home: { x: 0, y: SHOE.ground + SHOE.toeDrop - total.height / 2, width: total.width },
  };
}
