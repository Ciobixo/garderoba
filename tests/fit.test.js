import test from 'node:test';
import assert from 'node:assert/strict';
import { armCenter, bodyHalfWidth, fitScale, hugScale, sleeveRotation } from '../docs/js/fit.js';
import { findSleeves, isSleevePixel } from '../docs/js/shape.js';

test('the body is narrower at the waist than at the chest and hips', () => {
  assert.ok(bodyHalfWidth(0.38) < bodyHalfWidth(0.26) && bodyHalfWidth(0.38) < bodyHalfWidth(0.49));
});

test('pulls a straight shirt in at the waist but not at the shoulders', () => {
  assert.ok(hugScale('topuri', 0.38, 0.12) < 0.95);
  assert.equal(hugScale('topuri', 0.2, 0.12), 1);
});

test('lets a skirt fall freely below the hips', () => {
  assert.equal(hugScale('rochii', 0.7, 0.2), 1);
});

test('scales a garment by its body width within sensible limits', () => {
  assert.ok(Math.abs(fitScale('topuri', 500, 700) * 500 - 0.235) < 1e-9);
  assert.ok(fitScale('pantaloni', 10, 900) * 900 <= 0.53 + 1e-9);
});

test('lowers a raised sleeve and leaves a hanging one alone', () => {
  const pivot = { x: 0.11, y: 0.19 };
  assert.ok(sleeveRotation(pivot, { x: 0.18, y: 0.21 }) > 0.5);
  const hanging = { x: armCenter(0.3), y: 0.3 };
  assert.ok(sleeveRotation(pivot, hanging) < 0.1);
});

test('finds both sleeves of a shirt and none on a tank top', () => {
  const shirt = Array.from({ length: 100 }, (_, y) => (y < 40 ? [[10, 190]] : [[50, 150]]));
  const body = { axis: 100, width: 100 };
  const sleeves = findSleeves(shirt, body);
  assert.deepEqual(sleeves.map(({ side }) => side), [-1, 1]);
  assert.equal(sleeves[0].armpit, 40);
  assert.ok(Math.abs(sleeves[1].center.x - 170) < 2);
  assert.deepEqual(findSleeves(shirt.map(() => [[50, 150]]), body), []);
});

test('finds long sleeves that hang apart from the body', () => {
  const rows = Array.from({ length: 100 }, (_, y) => (y < 30 ? [[20, 180]] : [[10, 35], [50, 150], [165, 190]]));
  const sleeves = findSleeves(rows, { axis: 100, width: 100 });
  assert.equal(sleeves.length, 2);
  assert.ok(sleeves[0].center.y > 40);
});

test('does not mistake a sleeve for the body right below the armpit', () => {
  // The body is slightly narrower here than where its width was measured.
  const rows = Array.from({ length: 100 }, (_, y) => (y < 30 ? [[10, 190]] : [[10, 54], [56, 144], [146, 190]]));
  const [left, right] = findSleeves(rows, { axis: 100, width: 100 });
  assert.equal(isSleevePixel(20, 35, rows, left), true);
  assert.equal(isSleevePixel(180, 35, rows, right), true);
  assert.equal(isSleevePixel(60, 35, rows, left), false);
});

test('keeps a sleeve whole where it touches the body again below the armpit', () => {
  const rows = Array.from({ length: 100 }, (_, y) => (y < 30 || y === 32 ? [[10, 190]] : [[10, 48], [50, 150], [152, 190]]));
  const [, right] = findSleeves(rows, { axis: 100, width: 100 });
  assert.equal(isSleevePixel(180, 32, rows, right), true);
  assert.equal(isSleevePixel(120, 32, rows, right), false);
});
