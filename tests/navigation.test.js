import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../docs/js/categories.js';
import { parseRoute } from '../docs/js/route.js';

test('opens the wardrobe when there is no route', () => {
  assert.deepEqual(parseRoute(''), { view: 'dulap', param: null });
});

test('opens each category from its link', () => {
  for (const { id } of CATEGORIES) {
    assert.deepEqual(parseRoute(`#/dulap/${id}`), { view: 'categorie', param: id });
  }
});

test('opens the main screens', () => {
  for (const view of ['tinuta', 'tinute', 'setari']) {
    assert.deepEqual(parseRoute(`#/${view}`), { view, param: null });
  }
});

test('opens the add screen with or without a chosen category', () => {
  assert.deepEqual(parseRoute('#/adauga'), { view: 'adauga', param: null });
  assert.deepEqual(parseRoute('#/adauga/geci'), { view: 'adauga', param: 'geci' });
  assert.deepEqual(parseRoute('#/adauga/nimic'), { view: 'adauga', param: null });
});

test('opens a saved outfit to view or to edit', () => {
  assert.deepEqual(parseRoute('#/tinute/abc'), { view: 'tinuta-salvata', param: 'abc' });
  assert.deepEqual(parseRoute('#/tinuta/abc'), { view: 'tinuta', param: 'abc' });
});

test('opens one garment only when the link has an id', () => {
  assert.deepEqual(parseRoute('#/haina/abc-1'), { view: 'haina', param: 'abc-1' });
  assert.equal(parseRoute('#/haina').view, 'dulap');
});

test('falls back to the wardrobe for unknown routes', () => {
  for (const hash of ['#/nimic', '#/dulap/nimic', '#/categorie', '#/constructor']) {
    assert.equal(parseRoute(hash).view, 'dulap');
  }
});

test('keeps every wardrobe zone inside the image and free of overlaps', () => {
  const zones = CATEGORIES.map(({ zone }) => zone);
  for (const { left, top, width, height } of zones) {
    assert.ok(left >= 0 && top >= 0 && left + width <= 100 && top + height <= 100);
  }
  const overlaps = (a, b) =>
    a.left < b.left + b.width && b.left < a.left + a.width &&
    a.top < b.top + b.height && b.top < a.top + a.height;
  zones.forEach((a, i) => zones.slice(i + 1).forEach((b) => assert.ok(!overlaps(a, b))));
});
