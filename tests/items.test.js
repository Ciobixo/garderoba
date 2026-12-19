import test from 'node:test';
import assert from 'node:assert/strict';
import { createItem, itemsInCategory, updateItem } from '../docs/js/items.js';

const image = new Blob(['x'], { type: 'image/png' });

test('creates a garment with sensible defaults', () => {
  const item = createItem({ category: 'rochii', image });
  assert.equal(item.category, 'rochii');
  assert.equal(item.favorite, false);
  assert.equal(item.color, null);
  assert.equal(item.notes, '');
  assert.ok(item.id && item.createdAt);
});

test('rejects an unknown category, color or a missing image', () => {
  assert.throws(() => createItem({ category: 'nimic', image }));
  assert.throws(() => createItem({ category: 'rochii', image, color: 'nimic' }));
  assert.throws(() => createItem({ category: 'rochii', image: null }));
});

test('updates a copy and leaves the original unchanged', () => {
  const item = createItem({ category: 'rochii', image });
  const updated = updateItem(item, { favorite: true, notes: '  nuntă ' });
  assert.equal(item.favorite, false);
  assert.equal(updated.favorite, true);
  assert.equal(updated.notes, 'nuntă');
  assert.equal(updated.id, item.id);
});

test('lists one category, newest first', () => {
  const items = [
    { id: 'a', category: 'geci', createdAt: '2026-01-01' },
    { id: 'b', category: 'rochii', createdAt: '2026-01-02' },
    { id: 'c', category: 'geci', createdAt: '2026-01-03' },
  ];
  assert.deepEqual(itemsInCategory(items, 'geci').map(({ id }) => id), ['c', 'a']);
});
