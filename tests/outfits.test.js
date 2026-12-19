import test from 'node:test';
import assert from 'node:assert/strict';
import { createOutfit, newestFirst, outfitFileName, updateOutfit } from '../docs/js/outfits.js';

const image = new Blob(['x'], { type: 'image/jpeg' });
const placements = [{ itemId: 'a', layer: 1, x: 0, y: 0.5, width: 0.3 }];

test('creates an outfit with an optional name', () => {
  assert.equal(createOutfit({ name: '  Cină ', placements, image }).name, 'Cină');
  assert.equal(createOutfit({ name: '', placements, image }).name, '');
});

test('rejects an outfit without clothes or image', () => {
  assert.throws(() => createOutfit({ name: '', placements: [], image }));
  assert.throws(() => createOutfit({ name: '', placements, image: null }));
});

test('updates a copy and keeps the id and creation date', () => {
  const outfit = createOutfit({ name: 'A', placements, image });
  const updated = updateOutfit(outfit, { name: 'B' });
  assert.equal(outfit.name, 'A');
  assert.deepEqual([updated.name, updated.id, updated.createdAt], ['B', outfit.id, outfit.createdAt]);
});

test('lists the newest outfit first', () => {
  const list = [{ id: 'a', createdAt: '2026-01-01' }, { id: 'b', createdAt: '2026-02-01' }];
  assert.deepEqual(newestFirst(list).map(({ id }) => id), ['b', 'a']);
});

test('makes a safe file name for sharing', () => {
  assert.equal(outfitFileName({ name: 'Cină / Nuntă la țară!' }), 'cina-nunta-la-tara.jpg');
  assert.equal(outfitFileName({ name: '' }), 'tinuta.jpg');
});
