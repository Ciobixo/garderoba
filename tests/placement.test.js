import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../docs/js/categories.js';
import {
  FIT_VERSION, addPlacement, countBehindArms, createPlacement, moveLayer, parseDraft, pickPlacement, refreshPlacements, transformPlacement,
} from '../docs/js/placement.js';

const place = (itemId, category, aspect = 1) => createPlacement({ id: itemId, category }, aspect);
const ids = (placements) => placements.map(({ itemId }) => itemId);

test('starts tops above trousers and trousers above shoes', () => {
  const [top, trousers, shoes] = ['topuri', 'pantaloni', 'incaltaminte'].map((c) => place(c, c));
  assert.ok(top.y < trousers.y && trousers.y < shoes.y);
});

test('keeps every new garment fully on the canvas, whatever its shape', () => {
  for (const { id } of CATEGORIES) {
    for (const aspect of [0.3, 1, 3]) {
      const { y, width } = place('a', id, aspect);
      const half = width / aspect / 2;
      assert.ok(y - half >= 0 && y + half <= 1, `${id} ${aspect}`);
    }
  }
});

test('puts a measured garment at its place on the mannequin', () => {
  const home = { x: 0.01, y: 0.3, width: 0.35 };
  assert.deepEqual(createPlacement({ id: 'a', category: 'topuri' }, 1, home), { itemId: 'a', layer: 3, fit: FIT_VERSION, ...home });
});

test('moves only garments saved with an older fitting to their new place', () => {
  const home = { x: 0, y: 0.3, width: 0.3 };
  const old = { itemId: 'old', layer: 3, x: 0.1, y: 0.5, width: 0.5 };
  const current = { ...old, itemId: 'new', fit: FIT_VERSION };
  const [moved, kept] = refreshPlacements([old, current], () => home);
  assert.deepEqual(moved, { itemId: 'old', layer: 3, fit: FIT_VERSION, ...home });
  assert.equal(kept, current);
  assert.equal(refreshPlacements([old], () => null)[0].width, 0.5);
});

test('keeps the arms over trousers and inside tops', () => {
  const all = ['incaltaminte', 'pantaloni', 'topuri', 'geci'].map((c) => place(c, c));
  assert.equal(countBehindArms(all), 2);
  assert.equal(countBehindArms(all.slice(0, 2)), 2);
  assert.equal(countBehindArms([]), 0);
});

test('layers a jacket over a top even when the jacket was added first', () => {
  const placements = ['geci', 'topuri', 'pantaloni'].reduce((all, c) => addPlacement(all, place(c, c)), []);
  assert.deepEqual(ids(placements), ['pantaloni', 'topuri', 'geci']);
});

test('moves a garment one layer at a time and stops at the ends', () => {
  const all = ['a', 'b', 'c'].map((id) => place(id, 'topuri'));
  assert.deepEqual(ids(moveLayer(all, 'a', 1)), ['b', 'a', 'c']);
  assert.deepEqual(ids(moveLayer(all, 'a', -1)), ['a', 'b', 'c']);
  assert.deepEqual(ids(moveLayer(all, 'c', 1)), ['a', 'b', 'c']);
  assert.deepEqual(ids(all), ['a', 'b', 'c']);
});

test('drags with one finger', () => {
  const start = { itemId: 'a', x: 0, y: 0.5, width: 0.4 };
  const moved = transformPlacement(start, { x: 0, y: 0.5, distance: 1 }, { x: 0.1, y: 0.4, distance: 1 }, 0.5);
  assert.ok(Math.abs(moved.x - 0.1) < 1e-9 && Math.abs(moved.y - 0.4) < 1e-9);
  assert.equal(moved.width, 0.4);
});

test('pinches around the point between the fingers', () => {
  const start = { itemId: 'a', x: 0.1, y: 0.5, width: 0.2 };
  const pinch = transformPlacement(start, { x: 0, y: 0.5, distance: 0.2 }, { x: 0, y: 0.5, distance: 0.4 }, 0.5);
  assert.ok(Math.abs(pinch.width - 0.4) < 1e-9 && Math.abs(pinch.x - 0.2) < 1e-9);
});

test('limits size and keeps the garment reachable', () => {
  const start = { itemId: 'a', x: 0, y: 0.5, width: 0.4 };
  const from = { x: 0, y: 0, distance: 1 };
  const far = transformPlacement(start, from, { x: 9, y: 9, distance: 100 }, 0.5);
  assert.ok(far.x <= 0.5 && far.y <= 1 && far.width <= 2);
  assert.ok(transformPlacement(start, from, { x: 0, y: 0, distance: 0.001 }, 0.5).width >= 0.05);
});

test('picks the visible garment, not the transparent corner above it', () => {
  const all = [place('under', 'topuri'), place('over', 'topuri')];
  const point = { x: 0, y: all[0].y };
  const aspects = () => 1;
  assert.equal(pickPlacement(all, point, aspects, () => true), 'over');
  assert.equal(pickPlacement(all, point, aspects, (id) => id === 'under'), 'under');
  assert.equal(pickPlacement(all, point, aspects, () => false), 'over');
  assert.equal(pickPlacement(all, { x: 0.9, y: 0.99 }, aspects, () => true), null);
});

test('restores a draft without deleted garments or broken data', () => {
  const good = { itemId: 'a', x: 0, y: 0.5, width: 0.4 };
  const text = JSON.stringify([good, { ...good, itemId: 'gone' }, { itemId: 'a', x: 'no' }]);
  assert.deepEqual(parseDraft(text, (id) => id === 'a'), [good]);
  for (const broken of [null, '', '{', '{}']) assert.deepEqual(parseDraft(broken, () => true), []);
});
