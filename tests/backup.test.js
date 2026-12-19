import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupFileName, BackupFormatError, createBackup, openBackup } from '../docs/js/backup.js';
import { createItem } from '../docs/js/items.js';
import { createNote } from '../docs/js/notes.js';
import { createOutfit } from '../docs/js/outfits.js';
import { crc32, createZip, openZip } from '../docs/js/zip.js';

const NOW = new Date(2026, 11, 20, 12);
const photo = new Blob([Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 256)], { type: 'image/png' });

function createWardrobe() {
  const item = createItem({ category: 'topuri', image: photo, color: 'roz', notes: 'Cămașă țesută' });
  const outfit = createOutfit({
    name: 'Cină', image: new Blob(['jpeg'], { type: 'image/jpeg' }),
    placements: [{ itemId: item.id, layer: 3, fit: 5, x: 0, y: 0.3, width: 0.4 }],
  });
  return { items: [item], outfits: [outfit], notes: [createNote({ kind: 'idee', text: 'Mai mult roz', screen: 'Dulap' })], days: ['2026-12-20'] };
}

const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
const withoutImage = ({ image, ...fields }) => fields;

test('brings back every garment, outfit, note and day exactly', async () => {
  const wardrobe = createWardrobe();
  const backup = await openBackup(await createBackup(wardrobe, NOW));
  const item = await backup.loadItem(backup.items[0]);
  const outfit = await backup.loadOutfit(backup.outfits[0]);
  assert.deepEqual(withoutImage(item), withoutImage(wardrobe.items[0]));
  assert.deepEqual(withoutImage(outfit), withoutImage(wardrobe.outfits[0]));
  assert.equal(item.image.type, 'image/png');
  assert.deepEqual(await bytesOf(item.image), await bytesOf(photo));
  assert.deepEqual([backup.notes, backup.days], [wardrobe.notes, wardrobe.days]);
});

test('backs up an empty wardrobe', async () => {
  const backup = await openBackup(await createBackup({ items: [], outfits: [], notes: [], days: [] }, NOW));
  assert.deepEqual([backup.items, backup.outfits], [[], []]);
});

test('makes a zip that other programs accept', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'garderoba-'));
  try {
    const path = join(folder, backupFileName(NOW));
    writeFileSync(path, await bytesOf(await createBackup(createWardrobe(), NOW)));
    assert.match(execFileSync('unzip', ['-t', path], { encoding: 'utf8' }), /No errors detected/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('computes the standard checksum', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('explains a file that is not a backup', async () => {
  const otherZip = await createZip([{ name: 'garderoba.json', blob: new Blob(['{"app":"alta"}']) }]);
  for (const file of [new Blob([]), new Blob(['poza']), otherZip]) {
    await assert.rejects(openBackup(file), BackupFormatError);
  }
});

test('refuses a damaged photo instead of saving it', async () => {
  const zip = await bytesOf(await createZip([{ name: 'a', blob: photo }]));
  zip[200] ^= 1;
  await assert.rejects((await openZip(new Blob([zip])))('a'), /Damaged/);
});

test('refuses unsafe records', async () => {
  const wardrobe = createWardrobe();
  const unsafe = { ...wardrobe, notes: [{ ...wardrobe.notes[0], id: '../a' }] };
  await assert.rejects(createBackup(unsafe, NOW).then(openBackup), /invalid id/);
});
