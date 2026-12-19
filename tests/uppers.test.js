import test from 'node:test';
import assert from 'node:assert/strict';
import { paintDrape } from '../docs/js/drape.js';
import { findShirt } from '../docs/js/landmarks.js';
import { findSleeves, getRows, measureGarment } from '../docs/js/shape.js';
import { findToe } from '../docs/js/shoes.js';
import { createSpline } from '../docs/js/spline.js';
import { findJacket, findSweater } from '../docs/js/uppers.js';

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

// Outlines of a real sweater, jacket and shoe photo, at a fifth of their size.
const SWEATER = [[173, 0], [217, 0], [229, 16], [276, 42], [360, 135], [399, 189], [380, 204], [284, 120], [290, 245], [131, 250], [124, 115], [83, 145], [18, 222], [1, 213], [8, 180], [83, 70], [110, 45], [160, 16]];
const JACKET = [[170, 0], [222, 0], [229, 20], [272, 33], [320, 70], [399, 204], [370, 221], [288, 127], [297, 215], [102, 229], [101, 135], [33, 227], [1, 210], [30, 150], [90, 60], [122, 37], [158, 22]];
const SHOE = [[5, 60], [25, 15], [60, 35], [150, 30], [160, 2], [250, 10], [380, 90], [398, 120], [350, 190], [100, 160], [12, 135]];

const STRAPLESS = [[110, 0], [290, 0], [318, 90], [310, 250], [296, 288], [300, 380], [200, 400], [95, 350], [104, 288], [85, 250], [80, 90]];

const measured = (polygon, height, category) => {
  const rows = draw(400, height, polygon);
  return [rows, measureGarment(rows, category)];
};
const move = (pairs, [x, y]) => {
  const out = [0, 0];
  createSpline(pairs)(x, y, out);
  return out;
};
const isNear = ([x, y], [a, b], reach) => Math.hypot(x - a, y - b) <= reach;

test('follows bent long sleeves from the shoulder to the cuff', () => {
  const [rows, body] = measured(SWEATER, 252, 'topuri');
  assert.equal(findShirt(rows, body), null, 'not a T-shirt');
  const { sleeves: [left, right], sleeveCut } = findSweater(rows, body);
  assert.equal(sleeveCut, Infinity);
  assert.ok(isNear(move(right, [0.35, 0.322]), [399, 189], 6));
  assert.ok(isNear(move(right, [0.25, 0.322]), [380, 204], 6));
  assert.ok(isNear(move(left, [-0.35, 0.322]), [1, 213], 6));
  for (const pairs of [left, right]) {
    const side = Math.sign(pairs[0][0][0]);
    const [x, y] = move(pairs, [side * 0.3, 0.25]);
    assert.ok(rows[Math.round(y)].some(([start, end]) => start < x && x < end), 'the middle lies on fabric');
  }
});

test('centers the collar on the neck even when the body hangs to one side', () => {
  const [rows, body] = measured(SWEATER, 252, 'topuri');
  const [x] = move(findSweater(rows, body).halves[0], [0, 0.163]);
  assert.ok(Math.abs(x - 195) < 5, `${x}`);
  assert.ok(Math.abs(body.axis - 195) > 5, 'the body itself is off center');
});

test('keeps the length of a short jacket', () => {
  const [rows, body] = measured(JACKET, 230, 'geci');
  const { cut } = findJacket(rows, body);
  assert.ok(cut > 0.42 && cut < 0.5, `${cut}`);
});

test('leaves tops without sleeves to the flat fitting', () => {
  const [rows, body] = measured([[120, 0], [280, 0], [290, 240], [110, 240]], 240, 'topuri');
  assert.deepEqual(findSleeves(rows, body), []);
  assert.equal(findSweater(rows, body), null);
});

test('finds the toe of a single shoe and ignores pairs', () => {
  const mirrored = SHOE.map(([x, y]) => [400 - x, y]);
  assert.equal(findToe(draw(400, 195, SHOE)), 1);
  assert.equal(findToe(draw(400, 195, mirrored)), -1);
  assert.equal(findToe(draw(300, 250, [[10, 0], [290, 0], [290, 250], [10, 250]])), 0);
});

test('opens the neckline and leaves only a shadow on the neck', () => {
  const size = 2;
  const drape = {
    x: 539, y: 250, width: 1, height: size,
    u: Uint16Array.of(16384, 16384), v: Uint16Array.of(6000, 9000),
    light: Uint8Array.of(128, 128), alpha: Uint8Array.of(255, 255), back: new Uint8Array(size),
  };
  const texture = { data: new Uint8ClampedArray(16).fill(255), width: 2, height: 2 };
  const pairs = [[[0, 0], [0, 0]], [[1, 0], [1, 0]], [[0, 1], [0, 1]], [[1, 1], [1, 1]]];
  const options = { halves: [pairs, pairs], cut: 0.5, inside: [0, 0, 0], outline: texture, collar: 0.1 };
  const open = paintDrape(drape, texture, { ...options, neckline: { half: 0.02, top: 0.16, bottom: 0.2 } }).data;
  const closed = paintDrape(drape, texture, options).data;
  assert.ok(open[3] < 80, `${open[3]}`);
  assert.equal(closed[3], 255);
});

test('does not give sleeves to a strapless top', () => {
  const [rows, body] = measured(STRAPLESS, 400, 'topuri');
  assert.deepEqual(findSleeves(rows, body), []);
  assert.equal(findSweater(rows, body), null);
});
