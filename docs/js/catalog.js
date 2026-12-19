// Clean pictures of garments, like in a shop catalog: straight, without the hanger of the photo,
// always the same size and centered, however they were photographed.
import { createCanvas, readPixels, toCanvas } from './canvas.js';
import { trimGarment } from './dress.js';
import { FITS } from './fit.js';
import { freshenPhoto } from './freshen.js';
import { getRows, measureGarment } from './shape.js';
import { shapeGarment } from './shaped.js';

// Raise after a change here, so every saved picture is made again.
export const PICTURE_VERSION = 3;
const TILE = Object.freeze({ width: 480, height: 600, full: 0.86 });
// Largest size of a garment in a collage, in canvas units (see placement.js).
const LIMITS = Object.freeze({
  topuri: [0.4, 0.42],
  geci: [0.42, 0.6],
  rochii: [0.42, 0.8],
  pantaloni: [0.34, 0.58],
  incaltaminte: [0.21, 0.17],
  accesorii: [0.19, 0.24],
});
// How dark the inside of the back looks through the collar.
const INSIDE_SHADE = 0.7;
const HALO = 2;
// Short sleeves lie well in a photo; long ones are spread out, so those garments are straightened.
const NATURAL_SHAPES = ['tshirt'];

/** The inside of the back, seen through the opening that the mannequin's neck fills otherwise. */
function drawInside(context, { half, top, bottom, color }) {
  const shade = (share) => `rgb(${color.map((value) => Math.round(value * share)).join()})`;
  const edge = half + 0.002;
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, shade(INSIDE_SHADE));
  gradient.addColorStop(1, shade(INSIDE_SHADE * 0.6));
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(-edge, top - 0.004);
  context.quadraticCurveTo(0, top + 0.004, edge, top - 0.004);
  context.lineTo(edge, top);
  context.ellipse(0, top, edge, bottom - top + 0.002, 0, 0, Math.PI);
  context.fill();
}

function closeNeck({ canvas: garment, aspect, home, opening }) {
  if (!opening) return garment;
  const scale = garment.width / home.width;
  const { canvas, context } = createCanvas(garment.width, garment.height);
  context.setTransform(scale, 0, 0, scale, (home.width / 2 - home.x) * scale, (home.width / aspect / 2 - home.y) * scale);
  drawInside(context, opening);
  context.resetTransform();
  context.drawImage(garment, 0, 0);
  return canvas;
}

/** Size of a photo in canvas units: clothes by the width of the body, so they all match. */
export function measurePhoto(rows, { width, height }, category) {
  const [maxWidth, maxHeight] = LIMITS[category];
  const measure = measureGarment(rows, category);
  const scale = Math.min(measure ? FITS[category].body / measure.width : Infinity, maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

async function findShaped(image, category, { trimmed, hook }, isIroned) {
  try {
    const shaped = await shapeGarment(image, category, trimmed, hook, { skip: NATURAL_SHAPES, isIroned });
    if (!shaped) return null;
    const { width } = shaped.home;
    return { picture: closeNeck(shaped), size: { width, height: width / shaped.aspect } };
  } catch (error) {
    // The photo itself still gives a usable picture.
    console.error('The simulated garment could not be used', error);
    return null;
  }
}

/** Clears the pale halo around a cut-out; the edge stays as smooth as it was. */
function shrinkEdge({ data, width, height }) {
  const alphaAt = (x, y) => (x >= 0 && y >= 0 && x < width && y < height ? data[(y * width + x) * 4 + 3] : 0);
  const shrunk = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      shrunk[(y * width + x) * 4 + 3] = Math.min(
        alphaAt(x, y), alphaAt(x - HALO, y), alphaAt(x + HALO, y), alphaAt(x, y - HALO), alphaAt(x, y + HALO),
      );
    }
  }
  return { data: shrunk, width, height };
}

/** The garment without empty borders, and its size in canvas units. */
export async function createCatalogGarment(image, category, { isIroned = true } = {}) {
  const photo = trimGarment(image, category);
  const shaped = await findShaped(image, category, photo, isIroned);
  if (shaped) return shaped;
  const fabric = isIroned ? freshenPhoto(photo.trimmed, category) : photo.trimmed;
  const pixels = readPixels(fabric);
  return { picture: toCanvas(shrinkEdge(pixels)), size: measurePhoto(getRows(pixels), fabric, category) };
}

/** The picture shown in the wardrobe: the garment fills the tile and sits in its middle. */
export async function createTile(image, category, options) {
  const { picture } = await createCatalogGarment(image, category, options);
  const { canvas, context } = createCanvas(TILE.width, TILE.height);
  const scale = Math.min(TILE.width / picture.width, TILE.height / picture.height) * TILE.full;
  const [width, height] = [picture.width * scale, picture.height * scale];
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, (TILE.width - width) / 2, (TILE.height - height) / 2, width, height);
  return canvas;
}
