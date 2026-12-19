import { validateItem } from './items.js';
import { validateNote } from './notes.js';
import { validateOutfit } from './outfits.js';
import { toDay } from './statistics.js';
import { createZip, openZip } from './zip.js';

const MANIFEST = 'garderoba.json';
const FORMAT = 1;
const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const ID = /^[\w-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A file that is not a Garderoba backup, as opposed to a damaged one. */
export class BackupFormatError extends Error {}

export const backupFileName = (now) => `garderoba-${toDay(now)}.zip`;

function packImages(records, folder) {
  return records.map((record) => {
    const { image, ...fields } = record;
    const extension = EXTENSIONS[image.type];
    if (!extension) throw new Error(`Unexpected image type: ${image.type}`);
    const file = `${folder}/${record.id}.${extension}`;
    return { fields: { ...fields, image: { file, type: image.type } }, file: { name: file, blob: image } };
  });
}

/** Everything in one .zip that also opens on a computer, with the photos as normal files. */
export function createBackup({ items, outfits, notes, days }, now) {
  const packedItems = packImages(items, 'haine');
  const packedOutfits = packImages(outfits, 'tinute');
  const manifest = {
    app: 'garderoba',
    format: FORMAT,
    createdAt: now.toISOString(),
    items: packedItems.map(({ fields }) => fields),
    outfits: packedOutfits.map(({ fields }) => fields),
    notes,
    days,
  };
  const manifestBlob = new Blob([JSON.stringify(manifest, null, 1)], { type: 'application/json' });
  return createZip([{ name: MANIFEST, blob: manifestBlob }, ...[...packedItems, ...packedOutfits].map(({ file }) => file)]);
}

async function readManifest(readFile) {
  const manifest = JSON.parse(new TextDecoder().decode(await readFile(MANIFEST)));
  if (manifest?.app !== 'garderoba') throw new Error('The file belongs to another app');
  if (manifest.format !== FORMAT) throw new Error(`Unknown backup format: ${manifest.format}`);
  return manifest;
}

function checkRecord(record) {
  if (!ID.test(record.id)) throw new Error('A record has an invalid id');
  if (Number.isNaN(Date.parse(record.createdAt))) throw new Error('A record has an invalid date');
  return record;
}

/**
 * Opens a backup. Photos load one at a time through "loadItem" and "loadOutfit",
 * so the phone never holds the whole wardrobe in memory.
 */
export async function openBackup(file) {
  let readFile;
  let manifest;
  try {
    readFile = await openZip(file);
    manifest = await readManifest(readFile);
  } catch (error) {
    throw new BackupFormatError('Not a Garderoba backup', { cause: error });
  }
  const loadWith = (validate) => async ({ image, ...fields }) => {
    if (!Object.hasOwn(EXTENSIONS, image.type)) throw new Error(`Unexpected image type: ${image.type}`);
    return validate({ ...fields, image: new Blob([await readFile(image.file)], { type: image.type }) });
  };
  return {
    items: manifest.items.map(checkRecord),
    outfits: manifest.outfits.map(checkRecord),
    notes: manifest.notes.map(checkRecord).map(validateNote),
    days: manifest.days.filter((day) => DAY.test(day)),
    loadItem: loadWith(validateItem),
    loadOutfit: loadWith(validateOutfit),
  };
}
