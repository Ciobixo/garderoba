// Puts the fabric of a photo on a garment simulated in Blender (see tools/blender/pack.py).
import { createSpline } from './spline.js';

const UNITS = 32768;
const MAX_LIGHT = 4;
const ENCODE_STEPS = 4096;
// Bright fabric fades softly to white instead of losing its folds.
const SOFT_WHITE = 0.75;
// The inside of the back, seen through the collar, lies in shadow.
const INSIDE_LIGHT = 0.7;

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

/**
 * "texture" is the opaque photo, "halves" link pattern points to its pixels on each side, "cut" is the
 * pattern height where the garment ends and "inside" the RGB color seen through the collar.
 */
export function paintDrape(drape, texture, { halves, cut, inside }) {
  const { width, height, u, v, light, alpha, back } = drape;
  const { data, width: textureWidth, height: textureHeight } = texture;
  const [moveLeft, moveRight] = halves.map(createSpline);
  const out = new Uint8ClampedArray(width * height * 4);
  const photo = [0, 0];
  const lastCut = cut * UNITS;
  for (let i = 0; i < alpha.length; i += 1) {
    if (alpha[i] === 0 || v[i] > lastCut) continue;
    const target = i * 4;
    const shade = MAX_LIGHT * (light[i] / 255) ** 2;
    out[target + 3] = alpha[i];
    if (back[i]) {
      for (let c = 0; c < 3; c += 1) out[target + c] = encode(toLinear[inside[c]] * shade * INSIDE_LIGHT);
      continue;
    }
    const x = u[i] / UNITS - 0.5;
    (x < 0 ? moveLeft : moveRight)(x, v[i] / UNITS, photo);
    const px = Math.min(textureWidth - 1.001, Math.max(0, photo[0]));
    const py = Math.min(textureHeight - 1.001, Math.max(0, photo[1]));
    const x0 = px | 0;
    const y0 = py | 0;
    const fx = px - x0;
    const fy = py - y0;
    const a = (y0 * textureWidth + x0) * 4;
    const b = a + textureWidth * 4;
    for (let c = 0; c < 3; c += 1) {
      const top = toLinear[data[a + c]] * (1 - fx) + toLinear[data[a + 4 + c]] * fx;
      const bottom = toLinear[data[b + c]] * (1 - fx) + toLinear[data[b + 4 + c]] * fx;
      out[target + c] = encode((top * (1 - fy) + bottom * fy) * shade);
    }
  }
  return { data: out, width, height };
}
