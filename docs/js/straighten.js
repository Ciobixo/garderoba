// Turns a garment that was photographed tilted, so that it hangs straight.
import { createCanvas } from './canvas.js';

const MAX_TILT = 7;
const STEP = 0.5;
// Points of the outline compared with their mirror image.
const SAMPLE_SIDE = 90;
// Garments that are not symmetric give no reliable tilt. Small gains are not worth a blurrier picture.
const MIN_SYMMETRY = 0.86;
const MIN_GAIN = 0.012;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

function samplePoints(rows, width) {
  const step = Math.max(1, Math.max(width, rows.length) / SAMPLE_SIDE);
  const points = [];
  for (let y = 0; y < rows.length; y += step) {
    for (const [start, end] of rows[Math.floor(y)]) {
      for (let x = start; x < end; x += step) points.push([(x - width / 2) / step, (y - rows.length / 2) / step]);
    }
  }
  return points;
}

/** Share of the outline that is covered by its own mirror image after turning it. */
function symmetryAt(points, degrees) {
  const [sin, cos] = [Math.sin(toRadians(degrees)), Math.cos(toRadians(degrees))];
  const turned = points.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
  const center = turned.reduce((sum, [x]) => sum + x, 0) / turned.length;
  const key = (x, y) => Math.round(x) * 4096 + Math.round(y);
  const covered = new Set(turned.map(([x, y]) => key(x - center, y)));
  return turned.filter(([x, y]) => covered.has(key(center - x, y))).length / turned.length;
}

/** Degrees to turn the garment, 0 when it is straight or has no clear middle. */
export function findTilt(rows, width) {
  const points = samplePoints(rows, width);
  if (points.length === 0) return 0;
  const straight = symmetryAt(points, 0);
  let best = { degrees: 0, symmetry: straight };
  for (let degrees = -MAX_TILT; degrees <= MAX_TILT; degrees += STEP) {
    const symmetry = symmetryAt(points, degrees);
    if (symmetry > best.symmetry) best = { degrees, symmetry };
  }
  return best.symmetry >= MIN_SYMMETRY && best.symmetry - straight >= MIN_GAIN ? best.degrees : 0;
}

export function turnCanvas(source, degrees) {
  const angle = toRadians(degrees);
  const [sin, cos] = [Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle))];
  const { canvas, context } = createCanvas(
    Math.ceil(source.width * cos + source.height * sin),
    Math.ceil(source.width * sin + source.height * cos),
  );
  context.imageSmoothingQuality = 'high';
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(angle);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}
