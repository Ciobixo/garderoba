import test from 'node:test';
import assert from 'node:assert/strict';
import { ironFabric } from '../docs/js/iron.js';
import { findTilt } from '../docs/js/straighten.js';
import { getRows } from '../docs/js/shape.js';

const SIDE = 200;

function paint(colorAt, alphaAt = () => 255) {
  const data = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y += 1) {
    for (let x = 0; x < SIDE; x += 1) data.set([...colorAt(x, y), alphaAt(x, y)], (y * SIDE + x) * 4);
  }
  return { data, width: SIDE, height: SIDE };
}

/** Difference between the brightest and darkest pixel of one channel along the middle. */
function contrast({ data }, channel = 1) {
  const values = Array.from({ length: SIDE - 60 }, (_, i) => data[((SIDE / 2) * SIDE + i + 30) * 4 + channel]);
  return Math.max(...values) - Math.min(...values);
}

test('removes most of a soft crease', () => {
  const creased = paint((x) => { const value = 60 + 10 * Math.sin(x / 4); return [value, value, value + 12]; });
  assert.ok(contrast(ironFabric(creased)) < contrast(creased) * 0.45);
});

test('keeps a print with strong contrast', () => {
  const printed = paint((x) => (x > 90 && x < 110 ? [230, 230, 230] : [40, 45, 60]));
  assert.ok(contrast(ironFabric(printed)) > contrast(printed) * 0.85);
});

test('keeps colored stripes that are as faint as a crease', () => {
  const stripe = (x) => Math.floor(x / 8) % 2 === 0;
  const colored = paint((x) => (stripe(x) ? [235, 190, 200] : [240, 225, 226]));
  const gray = paint((x) => (stripe(x) ? [190, 190, 190] : [215, 215, 215]));
  const kept = (image) => contrast(ironFabric(image)) / contrast(image);
  assert.ok(kept(colored) > kept(gray) + 0.1, `${kept(colored)} ${kept(gray)}`);
});

test('leaves the outline and the original picture untouched', () => {
  const image = paint((x) => [x, x, x], (x) => (x < 100 ? 0 : 255));
  const before = image.data.slice();
  const { data } = ironFabric(image);
  assert.deepEqual(image.data, before);
  assert.ok(data.every((value, i) => i % 4 !== 3 || value === before[i]));
});

test('strength 0 changes nothing', () => {
  const image = paint((x, y) => [x, y, 90]);
  assert.deepEqual(ironFabric(image, 0).data, image.data);
});

/** Rows of a garment with sleeves, turned by some degrees. */
function shirtRows(degrees) {
  const angle = (-degrees * Math.PI) / 180;
  const isShirt = (x, y) => Math.abs(y) < 70 && (Math.abs(x) < 40 || (y < -30 && Math.abs(x) < 75));
  return getRows(paint(() => [0, 0, 0], (px, py) => {
    const [x, y] = [px - SIDE / 2, py - SIDE / 2];
    return isShirt(x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)) ? 255 : 0;
  }));
}

test('finds how far a garment has to be turned to hang straight', () => {
  assert.equal(findTilt(shirtRows(0), SIDE), 0);
  for (const tilt of [-5, 4]) assert.ok(Math.abs(findTilt(shirtRows(tilt), SIDE) + tilt) <= 1, `${tilt}: ${findTilt(shirtRows(tilt), SIDE)}`);
});

test('does not turn a garment without a middle', () => {
  const rows = Array.from({ length: SIDE }, (_, y) => [[0, 20 + y * 0.8]]);
  assert.equal(findTilt(rows, SIDE), 0);
});
