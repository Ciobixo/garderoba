// Makes fabric look new: removes the creases and uneven light of a photo, but keeps what belongs
// to the garment, such as prints, zippers, seams and the weave.

// Sizes are shares of the longer side of the picture.
const CREASE_REACHES = Object.freeze([0.045, 0.0225]);
const WEAVE_REACH = 0.005;
const LIGHT_REACH = 0.12;
// Differences in brightness (0-1) well below this are creases; well above it, details to keep.
const CREASE_CONTRAST = 0.07;
const WEAVE_SHARE = 0.75;
// Part of the uneven light that is removed; the rest keeps the fabric from looking like paper.
const LIGHT_SHARE = 0.6;
// How much of the whole change is applied; a trace of the creases stays, for the same reason.
const STRENGTH = 0.88;
// Creases only change the brightness, so differences in color are prints and stripes.
const COLOR_WEIGHT = 25;
const FABRIC_ALPHA = 200;

const fill = (length, valueAt) => {
  const values = new Float32Array(length);
  for (let i = 0; i < length; i += 1) values[i] = valueAt(i);
  return values;
};

/** Sums of a window around every pixel, along one direction. */
function slide(values, reach, { count, step, lines, lineStep }) {
  const sums = new Float32Array(values.length);
  for (let line = 0; line < lines; line += 1) {
    const start = line * lineStep;
    let sum = 0;
    for (let i = 0; i < Math.min(reach, count); i += 1) sum += values[start + i * step];
    for (let i = 0; i < count; i += 1) {
      if (i + reach < count) sum += values[start + (i + reach) * step];
      if (i - reach > 0) sum -= values[start + (i - reach - 1) * step];
      sums[start + i * step] = sum;
    }
  }
  return sums;
}

/** Average of the fabric around every pixel; the transparent background never counts. */
function createAverage(mask, width, height) {
  const sumAround = (values, reach) => slide(
    slide(values, reach, { count: width, step: 1, lines: height, lineStep: width }),
    reach,
    { count: height, step: width, lines: width, lineStep: 1 },
  );
  return (values, share) => {
    const reach = Math.max(1, Math.round(Math.max(width, height) * share));
    const sums = sumAround(fill(values.length, (i) => values[i] * mask[i]), reach);
    const weights = sumAround(mask, reach);
    return fill(values.length, (i) => (weights[i] > 0.5 ? sums[i] / weights[i] : 0));
  };
}

function findVariance(values, average, reach) {
  const mean = average(values, reach);
  const square = average(values.map((value) => value * value), reach);
  return { mean, variance: fill(values.length, (i) => Math.max(0, square[i] - mean[i] ** 2)) };
}

/** One smoothing pass (a guided filter); "detail" tells from 0 to 1 how much each pixel was kept. */
function smoothCreases(light, tones, average, reach) {
  const { mean, variance: contrast } = findVariance(light, average, reach);
  const colors = tones.map((tone) => findVariance(tone, average, reach).variance);
  const keep = fill(light.length, (i) => {
    const variance = contrast[i] + COLOR_WEIGHT * (colors[0][i] + colors[1][i]);
    const share = variance / (variance + CREASE_CONTRAST ** 2);
    return share * share * (3 - 2 * share);
  });
  const detail = average(keep, reach / 2);
  const base = average(fill(light.length, (i) => mean[i] * (1 - keep[i])), reach / 2);
  return { light: fill(light.length, (i) => detail[i] * light[i] + base[i]), detail };
}

/** Returns the ironed copy of a cut-out { data, width, height }; "strength" goes from 0 to 1. */
export function ironFabric({ data, width, height }, strength = STRENGTH) {
  const length = width * height;
  const mask = fill(length, (i) => (data[i * 4 + 3] > FABRIC_ALPHA ? 1 : 0));
  const average = createAverage(mask, width, height);
  const original = fill(length, (i) => (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255);

  const tones = [0, 2].map((channel) => fill(length, (i) => data[i * 4 + channel] / 255 - original[i]));

  let light = original;
  let detail = new Float32Array(length);
  for (const reach of CREASE_REACHES) {
    const pass = smoothCreases(light, tones, average, reach);
    const before = detail;
    light = pass.light;
    detail = fill(length, (i) => Math.max(before[i], pass.detail[i]));
  }

  const soft = average(original, WEAVE_REACH);
  const uneven = average(light, LIGHT_REACH);
  const total = mask.reduce((sum, value) => sum + value, 0);
  const typical = light.reduce((sum, value, i) => sum + value * mask[i], 0) / Math.max(1, total);
  const ironed = new Uint8ClampedArray(data);
  for (let i = 0; i < length; i += 1) {
    if (!mask[i]) continue;
    const plain = 1 - detail[i];
    const weave = (original[i] - soft[i]) * WEAVE_SHARE * plain;
    const next = light[i] + weave - (uneven[i] - typical) * LIGHT_SHARE * plain;
    const change = (next - original[i]) * strength * 255;
    for (let channel = 0; channel < 3; channel += 1) ironed[i * 4 + channel] = data[i * 4 + channel] + change;
  }
  return { data: ironed, width, height };
}
