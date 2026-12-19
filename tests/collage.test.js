import test from 'node:test';
import assert from 'node:assert/strict';
import { measurePhoto } from '../docs/js/catalog.js';
import { arrangeCollage, createCollagePlacement, layOut } from '../docs/js/collage.js';
import { createOutfit, modeOf } from '../docs/js/outfits.js';
import { addPlacement } from '../docs/js/placement.js';

const PIECES = {
  top: { category: 'topuri', width: 0.36, height: 0.4 },
  trousers: { category: 'pantaloni', width: 0.2, height: 0.56 },
  dress: { category: 'rochii', width: 0.3, height: 0.8 },
  jacket: { category: 'geci', width: 0.4, height: 0.4 },
  shoes: { category: 'incaltaminte', width: 0.2, height: 0.1 },
  bag: { category: 'accesorii', width: 0.19, height: 0.2 },
  glasses: { category: 'accesorii', width: 0.19, height: 0.07 },
};
const place = (...names) => layOut(names.map((itemId) => ({ itemId, ...PIECES[itemId] })));
const boxOf = (places, name) => {
  const { x, y, width } = places.get(name);
  const height = (width * PIECES[name].height) / PIECES[name].width;
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
};

test('keeps every garment inside the picture', () => {
  for (const names of [['top'], ['shoes'], ['top', 'trousers'], ['dress', 'jacket', 'shoes', 'bag', 'glasses'], Object.keys(PIECES)]) {
    const places = place(...names);
    assert.equal(places.size, names.length);
    for (const name of names) {
      const { left, right, top, bottom } = boxOf(places, name);
      assert.ok(left >= -0.3601 && right <= 0.3601 && top >= 0 && bottom <= 1, `${name} in ${names}`);
    }
  }
});

test('puts the top above the trousers, both in the middle', () => {
  const places = place('trousers', 'top');
  assert.equal(places.get('top').x, 0);
  assert.equal(places.get('trousers').x, 0);
  const overlap = boxOf(places, 'top').bottom - boxOf(places, 'trousers').top;
  assert.ok(overlap > 0 && overlap < 0.06, `${overlap}`);
});

test('makes room beside the clothes for a jacket', () => {
  const places = place('top', 'trousers', 'jacket');
  assert.ok(places.get('top').x < 0 && places.get('jacket').x > 0.1);
});

test('gives each small piece its own place', () => {
  const places = place('top', 'trousers', 'shoes', 'bag', 'glasses');
  const spots = ['shoes', 'bag', 'glasses'].map((name) => places.get(name)).map(({ x, y }) => `${x},${y}`);
  assert.equal(new Set(spots).size, 3);
});

test('rearranges the collage but leaves garments moved by hand', () => {
  const items = ['top', 'bag'].map((id) => ({ id, category: PIECES[id].category }));
  const placed = items.reduce((list, item) => addPlacement(list, createCollagePlacement(item, PIECES[item.id])), []);
  const moved = placed.map((placement) => (placement.itemId === 'bag' ? { ...placement, x: -0.1, y: 0.3, isMoved: true } : placement));
  const [top, bag] = arrangeCollage(moved, (id) => PIECES[id]);
  assert.deepEqual([bag.x, bag.y], [-0.1, 0.3]);
  assert.equal(top.itemId, 'top');
  assert.equal(top.x, 0);
});

test('sizes a garment by its body, whatever the size of the photo', () => {
  const photo = (size) => measurePhoto(
    Array.from({ length: size * 2 }, (_, y) => [[size * 0.1 - y * 0.01, size * 0.9 + y * 0.01]]),
    { width: size, height: size * 2 }, 'rochii',
  );
  const [small, large] = [photo(200), photo(800)];
  assert.ok(Math.abs(small.width - large.width) < 0.005 && Math.abs(small.height - large.height) < 0.01);
});

test('remembers the mode of an outfit and keeps old ones on the mannequin', () => {
  const placements = [{ itemId: 'a', x: 0, y: 0.5, width: 0.3 }];
  const outfit = createOutfit({ name: '', placements, image: new Blob(['x']), mode: 'colaj' });
  assert.equal(modeOf(outfit), 'colaj');
  assert.equal(modeOf({ placements }), 'manechin');
  assert.equal(modeOf(null), 'manechin');
});
