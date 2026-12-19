import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePixels, fitWithin } from '../docs/js/pixels.js';

function imageWith(width, height, isOpaque) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4 + 3] = isOpaque(i % width, Math.floor(i / width)) ? 255 : 0;
  }
  return { data, width, height };
}

test('finds the garment inside a transparent image', () => {
  const image = imageWith(10, 8, (x, y) => x >= 2 && x <= 5 && y >= 1 && y <= 6);
  assert.deepEqual(analyzePixels(image), {
    bounds: { x: 2, y: 1, width: 4, height: 6 },
    hasTransparency: true,
  });
});

test('reports a photo with a full background', () => {
  const result = analyzePixels(imageWith(10, 8, () => true));
  assert.equal(result.hasTransparency, false);
  assert.deepEqual(result.bounds, { x: 0, y: 0, width: 10, height: 8 });
});

test('returns no bounds for a fully transparent image', () => {
  assert.equal(analyzePixels(imageWith(4, 4, () => false)).bounds, null);
});

test('scales down large images and never enlarges small ones', () => {
  assert.deepEqual(fitWithin(4000, 2000, 1000), { width: 1000, height: 500 });
  assert.deepEqual(fitWithin(300, 200, 1000), { width: 300, height: 200 });
  assert.deepEqual(fitWithin(5000, 1, 1000), { width: 1000, height: 1 });
});
