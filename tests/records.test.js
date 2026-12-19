import test from 'node:test';
import assert from 'node:assert/strict';
import { packImage, unpackImage } from '../docs/js/records.js';

const record = { id: 'a', favorite: true, image: new Blob(['photo'], { type: 'image/png' }) };

test('stores the picture as bytes and gives the same picture back', async () => {
  const packed = await packImage(record);
  assert.equal(packed.image instanceof Blob, false);
  const { image, ...rest } = unpackImage(structuredClone(packed));
  assert.deepEqual(rest, { id: 'a', favorite: true });
  assert.equal(image.type, 'image/png');
  assert.equal(await image.text(), 'photo');
});

test('leaves the given record unchanged', async () => {
  await packImage(record);
  assert.ok(record.image instanceof Blob);
});

test('still reads records saved by older versions, and missing ones', () => {
  assert.equal(unpackImage(record), record);
  assert.equal(unpackImage(undefined), undefined);
});

test('refuses to save a picture that can no longer be read', async () => {
  const damaged = new Blob(['x']);
  damaged.arrayBuffer = () => Promise.reject(new DOMException('gone', 'NotFoundError'));
  await assert.rejects(packImage({ id: 'a', image: damaged }), { name: 'NotFoundError' });
});
