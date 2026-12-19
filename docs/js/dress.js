import { loadDrape, paintDrape } from './drape.js';
import { FITS, fitScale, hugScale, sleeveRotation } from './fit.js';
import { findShirt, findTrousers } from './landmarks.js';
import { analyzePixels, fitWithin } from './pixels.js';
import {
  centralRun, findFabricTop, findLegShifts, findSleeves, getRows, isSleevePixel, measureGarment, smooth,
} from './shape.js';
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

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true }) };
}

function copyArea(source, { x, y, width, height }) {
  const { canvas, context } = createCanvas(width, height);
  context.drawImage(source, x, y, width, height, 0, 0, width, height);
  return canvas;
}

const readPixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);

function toCanvas({ data, width, height }) {
  const { canvas, context } = createCanvas(width, height);
  context.putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}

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

/** Cut-outs end in a pale halo: clears the pixels next to the transparent ones. */
function trimEdge(image, reach) {
  const { data, width, height } = image;
  const isSolid = (x, y) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] > 250;
  const trimmed = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const isInside = isSolid(x - reach, y) && isSolid(x + reach, y) && isSolid(x, y - reach) && isSolid(x, y + reach);
      trimmed[(y * width + x) * 4 + 3] = isInside ? 255 : 0;
    }
  }
  return { data: trimmed, width, height };
}

/** Median color of the fabric in the middle of the garment. */
function findFabricColor({ data, width, height }) {
  const channels = [[], [], []];
  for (let y = Math.round(height * 0.4); y < height * 0.6; y += 3) {
    for (let x = Math.round(width * 0.3); x < width * 0.7; x += 3) {
      const i = (y * width + x) * 4;
      if (data[i + 3] > 250) channels.forEach((values, c) => values.push(data[i + c]));
    }
  }
  return channels.map((values) => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 128);
}

/** Continues the fabric past its edges, so no background shows where the photo falls short. */
function fillBackground(pixels, color) {
  const { width, height } = pixels;
  const fabric = toCanvas(trimEdge(pixels, 2));
  const { canvas, context } = createCanvas(width, height);
  context.fillStyle = `rgb(${color.join()})`;
  context.fillRect(0, 0, width, height);
  for (let size = 4; size < Math.max(width, height); size *= 2) {
    const small = fitWithin(width, height, size);
    const { canvas: blurred, context: draft } = createCanvas(small.width, small.height);
    draft.drawImage(fabric, 0, 0, small.width, small.height);
    context.drawImage(blurred, 0, 0, width, height);
  }
  context.drawImage(fabric, 0, 0);
  return readPixels(canvas);
}

const DRAPES = Object.freeze({
  topuri: { name: 'tshirt', find: (rows, measure) => findShirt(rows, measure) },
  pantaloni: { name: 'jeans', find: (rows) => findTrousers(rows) },
});
// The shapes were rendered as seen on a canvas this tall.
const DRAPE_CANVAS = Object.freeze({ width: 1080, height: 1440 });
// Photo pixels kept for every rendered pixel.
const DETAIL = 1.3;

/** Puts the photo on the matching simulated garment; null when no shape matches. */
async function drapeGarment(image, category, trimmed, hook, measure) {
  const shape = DRAPES[category];
  const corners = shape && measure && shape.find(getRows(readPixels(trimmed)), measure);
  if (!corners) return null;
  const drape = await loadDrape(shape.name);

  // Draw the original again at the right size: sharper than the working copy.
  const zoom = Math.min(DRAPE_CANVAS.height * DETAIL * corners.scale, image.naturalHeight / (trimmed.height + hook));
  const { canvas, context } = createCanvas(Math.round(trimmed.width * zoom), Math.round(trimmed.height * zoom));
  context.imageSmoothingQuality = 'high';
  const fullHeight = (trimmed.height + hook) * zoom;
  context.drawImage(image, 0, canvas.height - fullHeight, canvas.width, fullHeight);
  const pixels = readPixels(canvas);
  const inside = findFabricColor(pixels);
  const painted = toCanvas(paintDrape(drape, fillBackground(pixels, inside), {
    ...corners,
    halves: corners.halves.map((pairs) => (
      pairs.map(([pattern, photo]) => [pattern, photo.map((value) => value * zoom)])
    )),
    inside,
  }));
  const { bounds } = analyzePixels(readPixels(painted));
  const picture = copyArea(painted, bounds);
  return {
    canvas: picture,
    aspect: bounds.width / bounds.height,
    home: {
      x: (drape.x + bounds.x + bounds.width / 2 - DRAPE_CANVAS.width / 2) / DRAPE_CANVAS.height,
      y: (drape.y + bounds.y + bounds.height / 2) / DRAPE_CANVAS.height,
      width: bounds.width / DRAPE_CANVAS.height,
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

/**
 * Prepares a saved photo for the mannequin; the photo in the wardrobe stays untouched.
 * "home" is its natural place on the body, or null when the outline gives no measure.
 */
export async function dressGarment(image, category) {
  const size = fitWithin(image.naturalWidth, image.naturalHeight, WORK_SIDE);
  const { canvas: original, context } = createCanvas(size.width, size.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, size.width, size.height);
  const hook = findFabricTop(getRows(readPixels(original)), category);
  const trimmed = copyArea(original, { x: 0, y: hook, width: size.width, height: size.height - hook });
  const measure = measureGarment(getRows(readPixels(trimmed)), category);
  try {
    const draped = await drapeGarment(image, category, trimmed, hook, measure);
    if (draped) return draped;
  } catch (error) {
    // The flat fitting still gives a usable picture, for example while offline.
    console.error('The simulated garment could not be used', error);
  }
  return dressFlat(trimmed, category);
}
