import test from 'node:test';
import assert from 'node:assert/strict';
import { placeFlat } from '../docs/js/hanging.js';

/** A sleeveless dress: straps, then a body that widens towards the hem. */
function dressRows(size, shift = 0) {
  return Array.from({ length: size * 2 }, (_, y) => {
    const half = size * (0.2 + (0.25 * y) / (size * 2));
    const middle = size / 2 + shift;
    return [[Math.round(middle - half), Math.round(middle + half)]];
  });
}

const place = (size, shift) => placeFlat(dressRows(size, shift), { width: size * 1.2, height: size * 2 }, 'rochii');
const isClose = (a, b) => Math.abs(a - b) < 0.004;

test('shows a garment at the same size whatever the size of its photo', () => {
  const [small, large] = [place(200), place(800)];
  for (const side of ['x', 'y', 'width', 'height']) assert.ok(isClose(small[side], large[side]), side);
});

test('centers the collar on the hanger when the photo is off center', () => {
  const size = 400;
  const box = place(size, 60);
  const collar = box.x + (box.width * (size / 2 + 60)) / (size * 1.2);
  assert.ok(isClose(collar, 0), `${collar}`);
});

test('shrinks a very wide garment instead of cutting it off', () => {
  const rows = Array.from({ length: 300 }, (_, y) => (y < 60 ? [[0, 1000]] : [[450, 550]]));
  const box = placeFlat(rows, { width: 1000, height: 300 }, 'topuri');
  assert.ok(box.width <= 0.385 && box.x >= -0.1925, JSON.stringify(box));
});

test('fits a photo that still has its background', () => {
  const rows = Array.from({ length: 800 }, () => [[0, 600]]);
  const box = placeFlat(rows, { width: 600, height: 800 }, 'topuri');
  assert.ok(isClose(box.x, -box.width / 2) && box.y + box.height <= 0.57);
});
