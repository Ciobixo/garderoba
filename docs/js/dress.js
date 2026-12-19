import { findFabricTop, findLegShifts, getRows, measureGarment } from './shape.js';
import { analyzePixels } from './pixels.js';

// Legs photographed spread apart look shorter than when they hang straight.
const LEG_STRETCH = 1.1;

function copyArea(source, { x, y, width, height }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(source, x, y, width, height, 0, 0, width, height);
  return canvas;
}

const readPixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);

/** Slides every row of each leg sideways, then lengthens the legs slightly. */
function straightenLegs(source, { start, shifts }) {
  const { width } = source;
  const canvas = copyArea(source, { x: 0, y: 0, width, height: source.height });
  const context = canvas.getContext('2d');
  context.clearRect(0, start, width, canvas.height - start);
  shifts.forEach(({ split, left, right }, index) => {
    const y = start + index;
    const middle = Math.round(split);
    context.drawImage(source, 0, y, middle, 1, left, y, middle, 1);
    context.drawImage(source, middle, y, width - middle, 1, middle + right, y, width - middle, 1);
  });
  const legs = { y: start, height: canvas.height - start };
  const longLegs = Math.round(legs.height * LEG_STRETCH);
  const result = document.createElement('canvas');
  result.width = width;
  result.height = start + longLegs;
  const resultContext = result.getContext('2d', { willReadFrequently: true });
  resultContext.drawImage(canvas, 0, 0, width, start, 0, 0, width, start);
  resultContext.drawImage(canvas, 0, legs.y, width, legs.height, 0, start, width, longLegs);
  return result;
}

/** Prepares a saved photo for the mannequin. The photo in the wardrobe stays untouched. */
export function dressGarment(image, category) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const original = copyArea(image, { x: 0, y: 0, width, height });
  const top = findFabricTop(getRows(readPixels(original)), category);
  const fabric = copyArea(original, { x: 0, y: top, width, height: height - top });
  const legs = category === 'pantaloni' ? findLegShifts(getRows(readPixels(fabric))) : null;
  const straight = legs ? straightenLegs(fabric, legs) : fabric;

  const canvas = copyArea(straight, analyzePixels(readPixels(straight)).bounds);
  return {
    canvas,
    aspect: canvas.width / canvas.height,
    measure: measureGarment(getRows(readPixels(canvas)), category),
  };
}
