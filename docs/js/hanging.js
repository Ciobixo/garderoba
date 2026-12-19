// The picture of a garment in the wardrobe: on a wooden hanger, always the same size and centered,
// however it was photographed. Shoes and accessories stand on a shelf instead.
import { createCanvas, readPixels } from './canvas.js';
import { trimGarment } from './dress.js';
import { FITS } from './fit.js';
import { getRows, measureGarment } from './shape.js';
import { shapeGarment, trimEdge } from './shaped.js';
import { findNeckAxis } from './uppers.js';

// Raise after a change here, so every saved picture is made again.
export const PICTURE_VERSION = 1;
const PIXELS_WIDE = 480;
const NECK_Y = 0.163;
// Where the hanger holds the garment, how much of the mannequin's canvas is shown and where it
// ends, in canvas units (see placement.js). Garments keep their place on the body, so shoulders
// and waists line up along the rail.
const FRAMES = Object.freeze({
  topuri: { hold: NECK_Y + 0.006, width: 0.385, bottom: 0.57 },
  geci: { hold: NECK_Y + 0.006, width: 0.42, bottom: 0.66 },
  rochii: { hold: NECK_Y + 0.006, width: 0.46, bottom: 0.94 },
  pantaloni: { hold: 0.388, width: 0.33, bottom: 0.955 },
});
// Shoes and accessories fill this part of a lower picture and stand at its bottom.
const SHELF = Object.freeze({ height: 0.74, width: 0.8, ground: 0.03 });
// Free space kept around a garment that had to be made smaller.
const FULL = 0.96;
// The hook has the same size in every picture, so it always meets the rail: shares of the width.
const HOOK = Object.freeze({ top: 0.024, radius: 0.041, thickness: 0.0155, length: 0.235 });
const WOOD = ['#E6C7A3', '#C99F74', '#A97B55'];
const METAL = ['#8C6A5A', '#6B4C41', '#8C6A5A'];
const INSIDE_SHADE = 0.62;
const HALO = 2;
const SHADOW = Object.freeze({ color: 'rgba(59, 42, 46, .3)', blur: 16, x: 4, y: 9 });

function fillWith(context, colors, from, to) {
  const gradient = context.createLinearGradient(0, from, 0, to);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

function dropShadow(context) {
  Object.assign(context, {
    shadowColor: SHADOW.color, shadowBlur: SHADOW.blur, shadowOffsetX: SHADOW.x, shadowOffsetY: SHADOW.y,
  });
}

/** The hook curls over the rail; its stem ends at "bottom". "size" is the width of the picture. */
function drawHook(context, frame, bottom) {
  const size = frame.width;
  const radius = HOOK.radius * size;
  const middle = frame.top + HOOK.top * size + radius;
  context.lineWidth = HOOK.thickness * size;
  context.lineCap = 'round';
  context.strokeStyle = fillWith(context, METAL, middle - radius, bottom);
  context.beginPath();
  context.arc(0, middle, radius, Math.PI * 0.95, Math.PI * 2.25);
  context.quadraticCurveTo(0, middle + radius * 1.5, 0, middle + radius * 2.1);
  context.lineTo(0, bottom);
  context.stroke();
}

/** Wooden shoulders; the garment covers everything but the middle. */
function drawShoulders(context) {
  context.fillStyle = fillWith(context, WOOD, NECK_Y, NECK_Y + 0.036);
  context.beginPath();
  context.moveTo(0, NECK_Y);
  for (const side of [1, -1]) {
    context.moveTo(0, NECK_Y);
    context.bezierCurveTo(side * 0.025, NECK_Y, side * 0.05, NECK_Y + 0.014, side * 0.108, NECK_Y + 0.036);
    context.lineTo(side * 0.104, NECK_Y + 0.05);
    context.bezierCurveTo(side * 0.05, NECK_Y + 0.03, side * 0.025, NECK_Y + 0.019, 0, NECK_Y + 0.019);
  }
  context.fill();
}

/** The inside of the back, seen through the opening that the mannequin's neck fills otherwise. */
function drawInside(context, { half, top, bottom, color }) {
  const shade = (share) => `rgb(${color.map((value) => Math.round(value * share)).join()})`;
  const edge = half + 0.002;
  context.fillStyle = fillWith(context, [shade(INSIDE_SHADE), shade(INSIDE_SHADE * 0.6)], top, bottom);
  context.beginPath();
  context.moveTo(-edge, top - 0.004);
  context.quadraticCurveTo(0, top + 0.004, edge, top - 0.004);
  context.lineTo(edge, top);
  context.ellipse(0, top, edge, bottom - top + 0.002, 0, 0, Math.PI);
  context.fill();
}

const CLIP = Object.freeze({ x: 0.056, half: 0.0065, above: 0.012, below: 0.02 });

function drawBar(context, y) {
  context.fillStyle = fillWith(context, WOOD, y - 0.0055, y + 0.0055);
  context.beginPath();
  context.roundRect(-0.078, y - 0.0055, 0.156, 0.011, 0.0055);
  context.fill();
}

function drawClips(context, y) {
  for (const side of [-1, 1]) {
    context.fillStyle = fillWith(context, METAL, y - CLIP.above, y + CLIP.below);
    context.beginPath();
    context.roundRect(side * CLIP.x - CLIP.half, y - CLIP.above, CLIP.half * 2, CLIP.above + CLIP.below, 0.003);
    context.fill();
  }
}

/** The photo itself, sized by the width of the body, for garments without a simulated shape. */
export function placeFlat(rows, size, category) {
  const frame = FRAMES[category];
  const measure = measureGarment(rows, category);
  const top = category === 'pantaloni' ? frame.hold + 0.002 : NECK_Y - 0.006;
  const axis = measure && (category === 'pantaloni' ? measure.axis : findNeckAxis(rows));
  const center = axis ?? size.width / 2;
  const reach = Math.max(center, size.width - center);
  const scale = Math.min(
    measure ? FITS[category].body / measure.width : Infinity,
    (frame.width * FULL) / 2 / reach,
    (frame.bottom - top) * FULL / size.height,
  );
  return { x: -center * scale, y: top, width: size.width * scale, height: size.height * scale };
}

async function findShaped(image, category, trimmed, hook) {
  try {
    const shaped = await shapeGarment(image, category, trimmed, hook);
    if (!shaped) return null;
    const { canvas, aspect, home: { x, y, width }, opening } = shaped;
    return { picture: canvas, opening, box: { x: x - width / 2, y: y - width / aspect / 2, width, height: width / aspect } };
  } catch (error) {
    console.error('The simulated garment could not be used', error);
    return null;
  }
}

const softEdge = (canvas) => {
  const { data, width, height } = trimEdge(readPixels(canvas), HALO);
  const result = createCanvas(width, height);
  result.context.putImageData(new ImageData(data, width, height), 0, 0);
  return result.canvas;
};

async function hang(image, category) {
  const { hold, width, bottom } = FRAMES[category];
  const frame = { hold, width, bottom, top: hold - HOOK.length * width };
  const { trimmed, hook } = trimGarment(image, category);
  const garment = await findShaped(image, category, trimmed, hook)
    ?? { picture: softEdge(trimmed), opening: null, box: placeFlat(getRows(readPixels(trimmed)), trimmed, category) };

  const scale = PIXELS_WIDE / width;
  const { canvas, context } = createCanvas(PIXELS_WIDE, Math.round((bottom - frame.top) * scale));
  context.imageSmoothingQuality = 'high';
  context.setTransform(scale, 0, 0, scale, canvas.width / 2, -frame.top * scale);
  if (garment.opening) drawInside(context, garment.opening);
  drawHook(context, frame, hold);
  if (category === 'pantaloni') drawBar(context, hold);
  else drawShoulders(context);
  context.save();
  dropShadow(context);
  const { box } = garment;
  context.drawImage(garment.picture, box.x, box.y, box.width, box.height);
  context.restore();
  if (category === 'pantaloni') drawClips(context, hold);
  return canvas;
}

function stand(image, category) {
  const picture = softEdge(trimGarment(image, category).trimmed);
  const { canvas, context } = createCanvas(PIXELS_WIDE, Math.round(PIXELS_WIDE * SHELF.height));
  const ground = canvas.height * (1 - SHELF.ground);
  const scale = Math.min((PIXELS_WIDE * SHELF.width) / picture.width, (ground * FULL) / picture.height);
  const [width, height] = [picture.width * scale, picture.height * scale];
  context.imageSmoothingQuality = 'high';
  dropShadow(context);
  context.drawImage(picture, (canvas.width - width) / 2, ground - height, width, height);
  return canvas;
}

export async function createHangingPicture(image, category) {
  return FRAMES[category] ? hang(image, category) : stand(image, category);
}
