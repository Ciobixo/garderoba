// Wardrobe pictures (see catalog.js) are made once per garment and kept on the phone.
import { createTile, PICTURE_VERSION } from './catalog.js';
import { findPicture, savePicture } from './db.js';
import { toBlob } from './image.js';
import { isIroned } from './items.js';
import { imageUrl } from './ui.js';

// Item id -> { key, url } of the pictures already shown.
const shown = new Map();

/** A picture is made again after a change of category, of ironing or of the drawing itself. */
const keyOf = (item) => `${PICTURE_VERSION}:${item.category}:${isIroned(item) ? 'ironed' : 'photo'}`;

async function createPicture(item) {
  const photo = new Image();
  photo.src = imageUrl(item);
  await photo.decode();
  return toBlob(await createTile(photo, item.category, { isIroned: isIroned(item) }), 'image/png');
}

async function loadPicture(item) {
  const key = keyOf(item);
  const saved = await findPicture(item.id);
  if (saved?.key === key) return saved.image;
  const image = await createPicture(item);
  // Only a copy: without it the picture is simply made again next time.
  savePicture({ id: item.id, key, image }).catch((error) => console.error('The picture could not be kept', error));
  return image;
}

async function findUrl(item) {
  const key = keyOf(item);
  const blob = await loadPicture(item);
  releasePicture(item.id);
  const url = URL.createObjectURL(blob);
  shown.set(item.id, { key, url });
  return url;
}

export function releasePicture(id) {
  if (shown.has(id)) URL.revokeObjectURL(shown.get(id).url);
  shown.delete(id);
}

const isReady = (item) => shown.get(item.id)?.key === keyOf(item);

/**
 * Fills image elements, given as [item, element] pairs. New pictures are made one at a time,
 * so the screen stays responsive, and only while "isCurrent" says they are still needed.
 */
export async function showPictures(pairs, isCurrent) {
  const waiting = pairs.filter(([item, element]) => {
    if (isReady(item)) element.src = shown.get(item.id).url;
    return !isReady(item);
  });
  for (const [item, element] of waiting) {
    if (!isCurrent()) return;
    try {
      element.src = isReady(item) ? shown.get(item.id).url : await findUrl(item);
    } catch (error) {
      console.error('The wardrobe picture could not be made', item.id, error);
      element.src = imageUrl(item);
    }
  }
}
