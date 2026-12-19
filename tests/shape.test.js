import test from 'node:test';
import assert from 'node:assert/strict';
import { findFabricTop, findLegShifts, getRows, measureGarment } from '../docs/js/shape.js';

const SIZE = 200;
function draw(isOpaque, width = SIZE, height = SIZE) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data[(y * width + x) * 4 + 3] = isOpaque(x, y) ? 255 : 0;
  }
  return getRows({ data, width, height });
}

// Legs that spread apart from y = 80 down to the hem.
const spread = (y) => Math.max(0, (y - 80) / 4);
const trousers = draw((x, y) => {
  const fromCenter = Math.abs(x - 100);
  return fromCenter >= spread(y) && fromCenter < 40 + spread(y);
});
const shirt = draw((x, y) => {
  if (y < 20) return Math.abs(x - 110) < 4; // hanger hook
  return Math.abs(x - 110) < (y < 90 ? 85 : 50);
});

test('reads the opaque runs of every row', () => {
  const rows = draw((x) => (x >= 2 && x < 5) || x >= 8, 10, 1);
  assert.deepEqual(rows, [[[2, 5], [8, 10]]]);
});

test('brings spread legs together', () => {
  const legs = findLegShifts(trousers);
  assert.ok(Math.abs(legs.start - 80) <= 12, String(legs.start));
  const hem = legs.shifts.at(-1);
  assert.ok(hem.left > 15 && hem.right < -15);
  assert.ok(Math.abs(hem.split - 100) < 3);
});

test('leaves skirts and solid garments alone', () => {
  assert.equal(findLegShifts(draw((x) => x > 50 && x < 150)), null);
  assert.equal(findLegShifts(shirt), null);
});

test('moves the legs smoothly from row to row', () => {
  const { shifts } = findLegShifts(trousers);
  for (let i = 1; i < shifts.length; i += 1) {
    assert.ok(Math.abs(shifts[i].left - shifts[i - 1].left) < 2);
  }
});

test('skips the hanger hook above a shirt, but not a normal neckline', () => {
  assert.equal(findFabricTop(shirt, 'topuri'), 20);
  assert.equal(findFabricTop(shirt.slice(20), 'topuri'), 0);
  assert.equal(findFabricTop(trousers, 'pantaloni'), 0);
});

test('measures the body of a shirt without its sleeves', () => {
  const { axis, width } = measureGarment(shirt.slice(20), 'topuri');
  assert.ok(Math.abs(axis - 110) <= 1 && Math.abs(width - 100) <= 2);
});

test('does not measure photos with a background or categories without a fit', () => {
  assert.equal(measureGarment(draw(() => true), 'topuri'), null);
  assert.equal(measureGarment(shirt, 'accesorii'), null);
});
