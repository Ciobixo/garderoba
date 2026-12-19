import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../docs/js/categories.js';
import { parseRoute } from '../docs/js/route.js';

test('opens the wardrobe when there is no route', () => {
  assert.deepEqual(parseRoute(''), { view: 'dulap', category: null });
});

test('opens each category from its link', () => {
  for (const { id } of CATEGORIES) {
    assert.deepEqual(parseRoute(`#/dulap/${id}`), { view: 'categorie', category: id });
  }
});

test('opens the main screens', () => {
  for (const view of ['tinuta', 'tinute', 'setari']) {
    assert.deepEqual(parseRoute(`#/${view}`), { view, category: null });
  }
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
