// Shows a photo on the matching garment shape made in Blender.
import { copyArea, createCanvas, readPixels, toCanvas } from './canvas.js';
import { DRAPE_CANVAS, loadDrape, paintDrape } from './drape.js';
import { ironFabric } from './iron.js';
import { findShirt, findTrousers } from './landmarks.js';
import { analyzePixels, fitWithin } from './pixels.js';
import { getRows, measureGarment } from './shape.js';
import { findJacket, findSweater } from './uppers.js';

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
function fillBackground(trimmed, color) {
  const { width, height } = trimmed;
  const fabric = toCanvas(trimmed);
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

// The first shape that recognizes the photo is used.
const SHAPES = Object.freeze({
  topuri: [{ name: 'tshirt', find: findShirt }, { name: 'sweater', find: findSweater }],
  geci: [{ name: 'jacket', find: findJacket }],
  pantaloni: [{ name: 'jeans', find: findTrousers }],
});

function findShape(rows, category) {
  const measure = measureGarment(rows, category);
  if (!measure) return null;
  for (const { name, find } of SHAPES[category] ?? []) {
    const corners = find(rows, measure);
    if (corners) return { name, corners };
  }
  return null;
}
// Pixels removed along the edge of a cut-out.
const HALO = 4;
// Photo pixels kept for every rendered pixel.
const DETAIL = 1.3;

/**
 * Puts the photo on the matching simulated garment; null when no shape matches.
 * Shapes named in "skip" keep their photo, so null is returned for them too.
 * "opening" is the hole left for the neck and the color behind it, if the shape has one.
 */
export async function shapeGarment(image, category, trimmed, hook, { skip = [], isIroned = true } = {}) {
  const shape = findShape(getRows(readPixels(trimmed)), category);
  if (!shape || skip.includes(shape.name)) return null;
  const { name, corners } = shape;
  const drape = await loadDrape(name);

  // Draw the original again at the right size: sharper than the working copy.
  const zoom = Math.min(DRAPE_CANVAS.height * DETAIL * corners.scale, image.naturalHeight / (trimmed.height + hook));
  const { canvas, context } = createCanvas(Math.round(trimmed.width * zoom), Math.round(trimmed.height * zoom));
  context.imageSmoothingQuality = 'high';
  const fullHeight = (trimmed.height + hook) * zoom;
  context.drawImage(image, 0, canvas.height - fullHeight, canvas.width, fullHeight);
  const photo = readPixels(canvas);
  const pixels = isIroned ? ironFabric(photo) : photo;
  const inside = findFabricColor(pixels);
  const fabric = trimEdge(pixels, HALO);
  const enlarge = (pieces) => pieces?.map((pairs) => (
    pairs.map(([pattern, photo]) => [pattern, photo.map((value) => value * zoom)])
  ));
  const painted = toCanvas(paintDrape(drape, fillBackground(fabric, inside), {
    ...corners,
    halves: enlarge(corners.halves),
    sleeves: enlarge(corners.sleeves),
    outline: fabric,
    inside,
  }));
  const { bounds } = analyzePixels(readPixels(painted));
  const picture = copyArea(painted, bounds);
  return {
    canvas: picture,
    aspect: bounds.width / bounds.height,
    opening: corners.neckline ? { ...corners.neckline, color: inside } : null,
    home: {
      x: (drape.x + bounds.x + bounds.width / 2 - DRAPE_CANVAS.width / 2) / DRAPE_CANVAS.height,
      y: (drape.y + bounds.y + bounds.height / 2) / DRAPE_CANVAS.height,
      width: bounds.width / DRAPE_CANVAS.height,
    },
  };
}
