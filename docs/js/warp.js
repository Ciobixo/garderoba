import { smooth } from './shape.js';

// Strength of the shadow at the edges and of the light in the middle of the fabric.
const EDGE_SHADOW = 0.42;
const CENTER_LIGHT = 16;
const LIGHT_POSITION = -0.2;

/** Blends the four nearest pixels, weighted by alpha so edges keep their color. */
function sample({ data, width, height }, x, y, out, target) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  let red = 0;
  let green = 0;
  let blue = 0;
  let alpha = 0;
  for (let corner = 0; corner < 4; corner += 1) {
    const cx = x0 + (corner & 1);
    const cy = y0 + (corner >> 1);
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
    const i = (cy * width + cx) * 4;
    const weight = ((corner & 1) ? fx : 1 - fx) * ((corner >> 1) ? fy : 1 - fy) * data[i + 3];
    red += data[i] * weight;
    green += data[i + 1] * weight;
    blue += data[i + 2] * weight;
    alpha += weight;
  }
  if (alpha === 0) return;
  out[target] = red / alpha;
  out[target + 1] = green / alpha;
  out[target + 2] = blue / alpha;
  out[target + 3] = alpha;
}

/**
 * Narrows every row by "scales" around the axis and curves the fabric downwards in the
 * middle by up to "sag" pixels, as if wrapped around a body.
 */
export function wrapAroundBody(image, { axis, halfWidth, scales, sag }) {
  const { width, height } = image;
  const out = new Uint8ClampedArray(width * height * 4);
  for (let x = 0; x < width; x += 1) {
    const u = Math.min(1, Math.abs(x - axis) / halfWidth);
    const curve = sag * (1 - u * u);
    for (let y = 0; y < height; y += 1) {
      const sourceY = y - curve * Math.min(1, y / scales.length);
      const scale = scales[Math.min(scales.length - 1, Math.max(0, Math.round(sourceY)))];
      sample(image, axis + (x - axis) / scale, sourceY, out, (y * width + x) * 4);
    }
  }
  return { data: out, width, height };
}

/** Left and right edge of the fabric on every row, smoothed so loose threads do not show. */
function findEdges({ data, width, height }, from, to) {
  const edges = [];
  let last = [from, to];
  for (let y = 0; y < height; y += 1) {
    let start = from;
    while (start < to && data[(y * width + start) * 4 + 3] < 128) start += 1;
    let end = to;
    while (end > start && data[(y * width + end - 1) * 4 + 3] < 128) end -= 1;
    if (end > start) last = [start, end];
    edges.push(last);
  }
  const reach = Math.round(height * 0.02);
  const [left, right] = [0, 1].map((side) => smooth(edges.map((edge) => edge[side]), reach));
  return { left, right };
}

/**
 * Adds volume: darker towards the edges, lighter slightly left of the middle.
 * "shadowAt(y, side)" from 0 to 1 softens an edge that is a seam, not the end of the fabric.
 */
export function shadeVolume(image, { from = 0, to = image.width, shadowAt = () => 1 } = {}) {
  const { data, width, height } = image;
  const shaded = new Uint8ClampedArray(data);
  const { left, right } = findEdges(image, from, to);
  for (let y = 0; y < height; y += 1) {
    const center = (left[y] + right[y]) / 2;
    const strength = [shadowAt(y, -1), shadowAt(y, 1)];
    const half = Math.max(1, (right[y] - left[y]) / 2);
    for (let x = from; x < to; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const u = Math.max(-1, Math.min(1, (x - center) / half));
      const shadow = 1 - EDGE_SHADOW * strength[u < 0 ? 0 : 1] * Math.abs(u) ** 3;
      const light = CENTER_LIGHT * Math.max(0, 1 - ((u - LIGHT_POSITION) / 0.55) ** 2);
      for (let channel = 0; channel < 3; channel += 1) {
        shaded[i + channel] = data[i + channel] * shadow + light;
      }
    }
  }
  return { data: shaded, width, height };
}
