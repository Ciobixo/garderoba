import test from 'node:test';
import assert from 'node:assert/strict';
import { paintDrape, parseDrape } from '../docs/js/drape.js';
import { findShirt, findTrousers } from '../docs/js/landmarks.js';
import { getRows, measureGarment } from '../docs/js/shape.js';
import { createSpline } from '../docs/js/spline.js';

function draw(width, height, polygon) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let inside = false;
      polygon.forEach(([x0, y0], i) => {
        const [x1, y1] = polygon[(i + 1) % polygon.length];
        if ((y0 > y + 0.5) !== (y1 > y + 0.5) && x + 0.5 < ((x1 - x0) * (y + 0.5 - y0)) / (y1 - y0) + x0) inside = !inside;
      });
      data[(y * width + x) * 4 + 3] = inside ? 255 : 0;
    }
  }
  return getRows({ data, width, height });
}

// The shapes of two real photos, reduced to their corners.
const SHIRT = [[137, 4], [217, 0], [282, 32], [354, 92], [313, 154], [285, 145], [308, 330], [66, 338], [70, 152], [54, 161], [2, 115], [73, 38]];
const LONG_SLEEVES = [[137, 4], [217, 0], [282, 32], [350, 300], [320, 306], [285, 145], [308, 330], [66, 338], [70, 152], [30, 306], [2, 300], [73, 38]];
const JEANS = [[50, 12], [210, 4], [228, 60], [303, 385], [217, 396], [141, 138], [86, 396], [3, 386], [42, 60]];
const SHORTS = [[50, 12], [210, 4], [228, 60], [250, 230], [160, 236], [141, 138], [120, 236], [20, 230], [42, 60]];

const photoOf = ({ halves }, [x, y]) => halves.flat().find(([[a, b]]) => Math.hypot(a - x, b - y) < 1e-6)[1];
const isNear = ([x, y], [a, b], reach = 10) => Math.hypot(x - a, y - b) <= reach;

test('finds shoulders, sleeves and hem of a T-shirt', () => {
  const rows = draw(360, 340, SHIRT);
  const shirt = findShirt(rows, measureGarment(rows, 'topuri'));
  assert.ok(isNear(photoOf(shirt, [-0.196, 0.262]), [2, 115]));
  assert.ok(isNear(photoOf(shirt, [0.196, 0.262]), [354, 92]));
  assert.ok(isNear(photoOf(shirt, [-0.14, 0.322]), [54, 161]));
  assert.ok(isNear(photoOf(shirt, [0.14, 0.322]), [313, 154]));
  assert.ok(isNear(photoOf(shirt, [-0.134, 0.53]), [66, 338]));
  assert.equal(shirt.cut, 0.53);
});

test('does not take the corner of a wavy hem for a sleeve', () => {
  const wavy = SHIRT.flatMap((point) => (point[1] === 330 ? [point, [250, 312]] : [point]));
  const rows = draw(360, 340, wavy);
  const shirt = findShirt(rows, measureGarment(rows, 'topuri'));
  assert.ok(isNear(photoOf(shirt, [0.196, 0.262]), [354, 92]));
  assert.ok(isNear(photoOf(shirt, [0.134, 0.53]), [308, 330]));
});

test('leaves long sleeves and sleeveless tops to the flat fitting', () => {
  const long = draw(360, 340, LONG_SLEEVES);
  assert.equal(findShirt(long, measureGarment(long, 'topuri')), null);
  const tank = draw(200, 300, [[20, 0], [180, 0], [180, 300], [20, 300]]);
  assert.equal(findShirt(tank, { axis: 100, width: 160 }), null);
});

test('finds waist, crotch and hems of spread jeans', () => {
  const jeans = findTrousers(draw(305, 400, JEANS));
  assert.ok(isNear(photoOf(jeans, [0, 0.597]), [141, 138]));
  assert.ok(isNear(photoOf(jeans, [-0.112, 0.905]), [3, 386]));
  assert.ok(isNear(photoOf(jeans, [0.014, 0.905]), [217, 396]));
  assert.equal(jeans.cut, 0.905);
});

test('keeps the middle of every spread leg in the middle', () => {
  const rows = draw(305, 400, JEANS);
  const { halves } = findTrousers(rows);
  halves.forEach((pairs, index) => {
    const out = [0, 0];
    createSpline(pairs)((index ? 1 : -1) * 0.065, 0.75, out);
    const [start, end] = rows[Math.round(out[1])].at(index ? -1 : 0);
    assert.ok(Math.abs(out[0] - (start + end) / 2) < (end - start) * 0.1, `${out} in ${start}-${end}`);
  });
});

test('ends shorts above the knee instead of stretching them', () => {
  const { cut } = findTrousers(draw(305, 240, SHORTS));
  assert.ok(cut >= 0.66 && cut < 0.78, `${cut}`);
});

test('does not see a skirt as trousers', () => {
  assert.equal(findTrousers(draw(200, 200, [[60, 0], [140, 0], [190, 200], [10, 200]])), null);
});

test('moves every corner exactly onto its pair', () => {
  const pairs = [[[0, 0], [5, 5]], [[1, 0], [20, 4]], [[0, 1], [6, 30]], [[1, 1], [25, 28]], [[0.5, 0.4], [12, 15]]];
  const move = createSpline(pairs);
  for (const [[x, y], to] of pairs) {
    const out = [0, 0];
    move(x, y, out);
    assert.ok(isNear(out, to, 1e-6));
  }
});

test('reads a packed shape and paints the photo with its light', () => {
  const buffer = new ArrayBuffer(8 + 2 * 7);
  new Uint16Array(buffer, 0, 4).set([10, 20, 2, 1]);
  new Uint16Array(buffer, 8, 2).set([16384, 100]);
  new Uint16Array(buffer, 12, 2).set([8000, 20000]);
  new Uint8Array(buffer, 16).set([128, 0, 200, 55, 0, 0]);
  const drape = parseDrape(buffer);
  assert.deepEqual([...drape.u], [16384, 16484]);
  assert.deepEqual([...drape.alpha], [200, 255]);
  const texture = { data: new Uint8ClampedArray(16).fill(120), width: 2, height: 2 };
  const pairs = [[[0, 0], [0, 0]], [[1, 0], [1, 0]], [[0, 1], [0, 1]], [[1, 1], [1, 1]]];
  const { data } = paintDrape(drape, texture, { halves: [pairs, pairs], cut: 0.5, inside: [0, 0, 0] });
  assert.ok(Math.abs(data[0] - 120) <= 2);
  assert.equal(data[3], 200);
  assert.equal(data[7], 0, 'fabric below the hem stays empty');
});
