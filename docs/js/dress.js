import { copyArea, createCanvas, readPixels, toCanvas } from './canvas.js';
import { FITS, fitScale, hugScale, sleeveRotation } from './fit.js';
import { freshenPhoto } from './freshen.js';
import { analyzePixels, fitWithin } from './pixels.js';
import {
  centralRun, findFabricTop, findLegShifts, findSleeves, getRows, isSleevePixel, measureGarment, smooth,
} from './shape.js';
import { shapeGarment } from './shaped.js';
import { pairShoe } from './shoes.js';
import { shadeVolume, wrapAroundBody } from './warp.js';

// Enough detail for a phone screen while keeping the work fast.
const WORK_SIDE = 800;
// Legs photographed spread apart look shorter than when they hang straight.
const LEG_STRETCH = 1.2;
// Free space around the garment for lowered sleeves and curved hems.
const MARGIN = 0.2;
// Fabric shared by sleeve and body at the shoulder, as a share of the body width.
const SEAM_OVERLAP = 0.05;
// Shadow left on the shoulder seam.
const SEAM_SHADOW = 0.2;

/** Slides every row of each leg sideways, then lengthens the legs slightly. */
function straightenLegs(source, { start, shifts }) {
  const { width, height } = source;
  const straight = createCanvas(width, height);
  straight.context.drawImage(source, 0, 0, width, start, 0, 0, width, start);
  shifts.forEach(({ split, left, right }, index) => {
    const y = start + index;
    const middle = Math.round(split);
    straight.context.drawImage(source, 0, y, middle, 1, left, y, middle, 1);
    straight.context.drawImage(source, middle, y, width - middle, 1, middle + right, y, width - middle, 1);
  });
  const legs = height - start;
  const longLegs = Math.round(legs * LEG_STRETCH);
  const long = createCanvas(width, start + longLegs);
  long.context.drawImage(straight.canvas, 0, 0, width, start, 0, 0, width, start);
  long.context.drawImage(straight.canvas, 0, start, width, legs, 0, start, width, longLegs);
  return long.canvas;
}

/** Width correction per row, so the fabric follows chest, waist and hips. */
function findHugScales(rows, category, { axis, width }, scale, legStart) {
  const { top } = FITS[category];
  const scales = rows.map((runs, y) => {
    const run = centralRun(runs, axis);
    const half = (run ? (run[1] - run[0]) / 2 : width / 2) * scale;
    return hugScale(category, top + y * scale, half);
  });
  // Below the crotch both legs keep the width of the hips.
  const held = legStart === null ? scales : scales.map((value, y) => (y < legStart ? value : scales[legStart - 1]));
  return smooth(held, Math.round(rows.length * 0.03));
}

/** Separates the sleeves from the body; both keep a strip of fabric at the shoulder seam. */
function splitSleeves(image, rows, sleeves, overlap) {
  const { data, width, height } = image;
  const body = new Uint8ClampedArray(data);
  const parts = sleeves.map(() => new Uint8ClampedArray(data.length));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      sleeves.forEach((sleeve, index) => {
        const isSleeve = isSleevePixel(x, y, rows, sleeve);
        // Kept below the shoulder, so the strip does not stick out when the sleeve turns.
        const isSeam = y > sleeve.pivot.y + overlap && y < sleeve.armpit
          && (sleeve.edge - x) * sleeve.side < overlap;
        if (isSleeve || isSeam) parts[index].set(data.subarray(i, i + 4), i);
        if (isSleeve) body[i + 3] = 0;
      });
    }
  }
  return { body: { data: body, width, height }, parts: parts.map((part) => ({ data: part, width, height })) };
}

function addMargin(source, margin) {
  const { canvas, context } = createCanvas(source.width + 2 * margin, source.height + margin);
  context.drawImage(source, margin, 0);
  return canvas;
}

function drawSleeve(context, part, sleeve, axis, scale, top) {
  const toBody = ({ x, y }) => ({ x: (x - axis) * sleeve.side * scale, y: top + y * scale });
  const angle = sleeveRotation(toBody(sleeve.pivot), toBody(sleeve.center)) * sleeve.side;
  const { canvas, context: rotated } = createCanvas(part.width, part.height);
  rotated.translate(sleeve.pivot.x, sleeve.pivot.y);
  rotated.rotate(angle);
  rotated.drawImage(toCanvas(part), -sleeve.pivot.x, -sleeve.pivot.y);
  const shadowAt = (_, side) => (side === sleeve.side ? 1 : SEAM_SHADOW);
  context.globalCompositeOperation = 'destination-over';
  context.drawImage(toCanvas(shadeVolume(readPixels(canvas), { shadowAt })), 0, 0);
}

function shadeLegs(image, axis) {
  const middle = Math.round(axis);
  return shadeVolume(shadeVolume(image, { to: middle }), { from: middle });
}

function wrapGarment(fabric, category, measure, legs) {
  const { top, sag } = FITS[category];
  const scale = fitScale(category, measure.width, fabric.height);
  const margin = Math.round(Math.max(fabric.width, fabric.height) * MARGIN);
  const image = readPixels(addMargin(fabric, margin));
  const axis = measure.axis + margin;
  const rows = getRows(image).slice(0, fabric.height);
  const body = { axis, width: measure.width };

  const sleeves = category === 'pantaloni' ? [] : findSleeves(rows, body);
  const allRows = [...rows, ...Array.from({ length: image.height - rows.length }, () => [])];
  const split = splitSleeves(image, allRows, sleeves, measure.width * SEAM_OVERLAP);
  const wrapped = wrapAroundBody(split.body, {
    axis,
    halfWidth: measure.width / 2,
    scales: findHugScales(rows, category, body, scale, legs?.start ?? null),
    sag: sag * measure.width,
  });
  const shadowAt = (y, side) => {
    const sleeve = sleeves.find((candidate) => candidate.side === side);
    return sleeve ? Math.min(1, Math.max(SEAM_SHADOW, y / sleeve.armpit) ** 2) : 1;
  };
  const result = toCanvas(legs ? shadeLegs(wrapped, axis) : shadeVolume(wrapped, { shadowAt }));
  split.parts.forEach((part, index) => drawSleeve(result.getContext('2d'), part, sleeves[index], axis, scale, top));

  const { bounds } = analyzePixels(readPixels(result));
  return {
    canvas: copyArea(result, bounds),
    home: {
      x: (bounds.x + bounds.width / 2 - axis) * scale,
      y: top + (bounds.y + bounds.height / 2) * scale,
      width: bounds.width * scale,
    },
  };
}

/** Fits the photo itself to the mannequin, for garments without a simulated shape. */
function dressFlat(trimmed, category) {
  const legs = category === 'pantaloni' ? findLegShifts(getRows(readPixels(trimmed))) : null;
  const fabric = legs ? straightenLegs(trimmed, legs) : trimmed;
  const measure = measureGarment(getRows(readPixels(fabric)), category);
  const { canvas, home } = measure
    ? wrapGarment(fabric, category, legs ? { ...measure, axis: legs.axis } : measure, legs)
    : { canvas: fabric, home: null };
  return { canvas, home, aspect: canvas.width / canvas.height };
}

/** The photo at working size without the hook of a hanger above it; "hook" is the height cut off. */
export function trimGarment(image, category) {
  const size = fitWithin(image.naturalWidth, image.naturalHeight, WORK_SIDE);
  const { canvas: original, context } = createCanvas(size.width, size.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, size.width, size.height);
  const hook = findFabricTop(getRows(readPixels(original)), category);
  const trimmed = copyArea(original, { x: 0, y: hook, width: size.width, height: size.height - hook });
  return { original, trimmed, hook };
}

/**
 * Prepares a saved photo for the mannequin; the photo in the wardrobe stays untouched.
 * "home" is its natural place on the body, or null when the outline gives no measure.
 */
export async function dressGarment(image, category, { isIroned = true } = {}) {
  const { original, trimmed, hook } = trimGarment(image, category);
  if (category === 'incaltaminte') return pairShoe(original) ?? dressFlat(original, category);
  try {
    const shaped = await shapeGarment(image, category, trimmed, hook, { isIroned });
    if (shaped) return shaped;
  } catch (error) {
    // The flat fitting still gives a usable picture, for example while offline.
    console.error('The simulated garment could not be used', error);
  }
  return dressFlat(isIroned ? freshenPhoto(trimmed, category) : trimmed, category);
}
