// Puts the fabric of a photo on a garment simulated in Blender (see tools/blender/pack.py).
import { createSpline } from './spline.js';

// The shapes were rendered as seen on a canvas this tall.
export const DRAPE_CANVAS = Object.freeze({ width: 1080, height: 1440 });
const UNITS = 32768;
const MAX_LIGHT = 4;
const ENCODE_STEPS = 4096;
// Bright fabric fades softly to white instead of losing its folds.
const SOFT_WHITE = 0.75;
// The inside of the back, seen through the collar, lies in shadow.
const INSIDE_LIGHT = 0.7;
// Sleeves lie beside the body on the pattern, past this distance from the middle.
const SLEEVE_FROM = 0.2;
// The photo itself ends the collar, up to this distance from the middle; shoulders are smooth.
const COLLAR_HALF = [0.046, 0.049];
// How much lower a curved hem hangs in the middle than at the sides.
const HEM_SAG = 0.007;
const BODY_HALF = 0.134;
// Shadow of the collar on the neck.
const NECK_SHADOW = Object.freeze({ color: [43, 31, 34], strength: 80, softness: 5 });

const toLinear = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const toScreen = Uint8ClampedArray.from({ length: ENCODE_STEPS + 1 }, (_, i) => {
  const c = i / ENCODE_STEPS;
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
});

function encode(value) {
  const soft = value <= SOFT_WHITE
    ? value
    : 1 - (1 - SOFT_WHITE) * Math.exp((SOFT_WHITE - value) / (1 - SOFT_WHITE));
  return toScreen[(soft * ENCODE_STEPS) | 0];
}

/** Rows are stored as differences from the pixel to the left; typed arrays wrap around. */
function restoreRows(plane, width) {
  for (let i = 0; i < plane.length; i += 1) {
    if (i % width !== 0) plane[i] += plane[i - 1];
  }
  return plane;
}

export function parseDrape(buffer) {
  const [x, y, width, height] = new Uint16Array(buffer, 0, 4);
  const size = width * height;
  const byteAt = (index) => restoreRows(new Uint8Array(buffer, 8 + size * (4 + index), size), width);
  return {
    x, y, width, height,
    u: restoreRows(new Uint16Array(buffer, 8, size), width),
    v: restoreRows(new Uint16Array(buffer, 8 + size * 2, size), width),
    light: byteAt(0),
    alpha: byteAt(1),
    back: byteAt(2),
  };
}

async function load(name) {
  // The page lists the files with a content hash, so a phone never mixes versions.
  const { href } = document.querySelector(`link[data-drape="${name}"]`);
  const response = await fetch(href);
  if (!response.ok) throw new Error(`The ${name} shape could not be loaded: ${response.status}`);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return parseDrape(await new Response(stream).arrayBuffer());
}

const loading = new Map();

export function loadDrape(name) {
  if (!loading.has(name)) {
    const request = load(name);
    loading.set(name, request);
    // A failed download may work the next time.
    request.catch(() => loading.delete(name));
  }
  return loading.get(name);
}

const clampShare = (value) => Math.min(1, Math.max(0, value));

/** 1 at the edge of the neckline, less inside it, more on the fabric; see "neckline" below. */
function neckDistance({ half, top, bottom }, x, y) {
  return Math.hypot(x / half, Math.max(0, y - top) / (bottom - top));
}

/** How much of the photo lies around a point, from 0 to 1; averaged, so edges come out smooth. */
function coverAt({ data, width, height }, [x, y]) {
  let sum = 0;
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const px = Math.round(x + dx);
      const py = Math.round(y + dy);
      if (px >= 0 && py >= 0 && px < width && py < height) sum += data[(py * width + px) * 4 + 3];
    }
  }
  return sum / (25 * 255);
}

/** Linear color of the photo between its pixels, written to "out". */
function sample({ data, width, height }, [x, y], out) {
  const px = Math.min(width - 1.001, Math.max(0, x));
  const py = Math.min(height - 1.001, Math.max(0, y));
  const x0 = px | 0;
  const y0 = py | 0;
  const fx = px - x0;
  const fy = py - y0;
  const a = (y0 * width + x0) * 4;
  const b = a + width * 4;
  for (let c = 0; c < 3; c += 1) {
    const top = toLinear[data[a + c]] * (1 - fx) + toLinear[data[a + 4 + c]] * fx;
    const bottom = toLinear[data[b + c]] * (1 - fx) + toLinear[data[b + 4 + c]] * fx;
    out[c] = top * (1 - fy) + bottom * fy;
  }
}

/**
 * Colors a shape with "texture", the photo without a background. Options:
 * "halves", "sleeves": pairs of pattern points and photo pixels, for the left and right side.
 * "cut", "sleeveCut": pattern height where the garment and its sleeves end.
 * "inside": RGB color of the back piece, seen through the collar.
 * "outline": the photo with its transparency, which ends the collar above the height "collar".
 * "neckline": { half, top, bottom }, the opening for the neck in canvas units.
 */
export function paintDrape(drape, texture, options) {
  const { halves, sleeves = null, cut, sleeveCut = Infinity, inside, outline, collar = null, neckline = null } = options;
  const { width, height, u, v, light, alpha, back } = drape;
  const moveBody = halves.map(createSpline);
  const moveSleeve = sleeves?.map(createSpline);
  const out = new Uint8ClampedArray(width * height * 4);
  const photo = [0, 0];
  const color = [0, 0, 0];
  for (let i = 0; i < alpha.length; i += 1) {
    if (alpha[i] === 0) continue;
    const x = u[i] / UNITS - 0.5;
    const y = v[i] / UNITS;
    const isSleeve = sleeves !== null && Math.abs(x) > SLEEVE_FROM;
    const sag = collar === null || isSleeve ? 0 : HEM_SAG * (0.5 - (x / BODY_HALF) ** 2);
    const inHem = clampShare(((isSleeve ? sleeveCut : cut) + sag - y) * DRAPE_CANVAS.height + 0.5);
    if (inHem === 0) continue;
    const target = i * 4;
    const shade = MAX_LIGHT * (light[i] / 255) ** 2;
    out[target + 3] = alpha[i] * inHem;
    if (back[i]) {
      for (let c = 0; c < 3; c += 1) out[target + c] = encode(toLinear[inside[c]] * shade * INSIDE_LIGHT);
      continue;
    }
    (isSleeve ? moveSleeve : moveBody)[x < 0 ? 0 : 1](x, y, photo);
    sample(texture, photo, color);
    for (let c = 0; c < 3; c += 1) out[target + c] = encode(color[c] * shade);
    if (collar === null) continue;
    const [near, far] = COLLAR_HALF;
    const followed = isSleeve || y >= collar ? 0 : clampShare((far - Math.abs(x)) / (far - near));
    if (followed > 0) out[target + 3] *= 1 - followed * (1 - coverAt(outline, photo));
    if (!neckline) continue;
    const px = (drape.x + (i % width) + 0.5 - DRAPE_CANVAS.width / 2) / DRAPE_CANVAS.height;
    const py = (drape.y + Math.floor(i / width) + 0.5) / DRAPE_CANVAS.height;
    const distance = neckDistance(neckline, px, py);
    const covered = clampShare((distance - 1) * neckline.half * DRAPE_CANVAS.height + 0.5);
    if (covered >= 1) continue;
    // The neck itself is narrower than the collar, so the shadow starts where it widens.
    const depth = clampShare((py - neckline.top) / (neckline.bottom - neckline.top));
    const shadow = depth * NECK_SHADOW.strength * Math.exp((Math.min(1, distance) - 1) * NECK_SHADOW.softness);
    for (let c = 0; c < 3; c += 1) {
      out[target + c] = out[target + c] * covered + NECK_SHADOW.color[c] * (1 - covered);
    }
    out[target + 3] = out[target + 3] * covered + shadow * (1 - covered);
  }
  return { data: out, width, height };
}
