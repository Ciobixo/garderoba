// Prepares the photo of a garment without a simulated shape: hanging straight and ironed.
import { copyArea, readPixels, toCanvas } from './canvas.js';
import { ironFabric } from './iron.js';
import { analyzePixels } from './pixels.js';
import { getRows, measureGarment } from './shape.js';
import { findTilt, turnCanvas } from './straighten.js';

// Folds are part of a dress, so half of them stay.
const STRENGTH = Object.freeze({ rochii: 0.5 });

/** Shoes, accessories and photos with a background are returned as they are. */
export function freshenPhoto(photo, category) {
  const rows = getRows(readPixels(photo));
  if (!measureGarment(rows, category)) return photo;
  const tilt = findTilt(rows, photo.width);
  const turned = tilt === 0 ? photo : turnCanvas(photo, tilt);
  const pixels = readPixels(turned);
  return copyArea(toCanvas(ironFabric(pixels, STRENGTH[category])), analyzePixels(pixels).bounds);
}
