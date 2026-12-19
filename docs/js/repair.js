// Moves pictures saved by older versions of the app to the safe form described in records.js.
import { findPicture, listOldImages, saveItem, saveOutfit } from './db.js';
import { prepareImage } from './image.js';
import { readSetting, writeSetting } from './settings.js';

const DONE_KEY = 'images-moved';

/** A garment whose photo is gone gets the copy that was made for the wardrobe. */
async function rescue(item) {
  const picture = await findPicture(item.id);
  if (!picture) throw new Error('There is no copy of the photo');
  return { ...item, image: (await prepareImage(picture.image)).image };
}

async function moveItem(item) {
  try {
    await saveItem(item);
  } catch (error) {
    console.error('The photo is damaged, so its copy is used', item.id, error);
    await saveItem(await rescue(item));
  }
}

async function countLost(records, move) {
  let lost = 0;
  for (const record of records) {
    try {
      await move(record);
    } catch (error) {
      console.error('The picture could not be saved again', record.id, error);
      lost += 1;
    }
  }
  return lost;
}

/** Returns how many pictures are lost for good. Runs until everything was moved once. */
export async function repairImages() {
  if (readSetting(DONE_KEY)) return 0;
  const { items, outfits } = await listOldImages();
  const lost = await countLost(items, moveItem) + await countLost(outfits, saveOutfit);
  if (lost === 0) writeSetting(DONE_KEY, 'yes');
  return lost;
}
