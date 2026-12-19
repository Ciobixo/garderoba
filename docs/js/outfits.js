export const MAX_NAME_LENGTH = 60;
// An outfit is worn by the mannequin or laid out as a collage.
export const MODES = Object.freeze(['manechin', 'colaj']);

/** Outfits saved before collages existed are on the mannequin. */
export const modeOf = (outfit) => (MODES.includes(outfit?.mode) ? outfit.mode : MODES[0]);

const isPlacement = ({ itemId, x, y, width }) => typeof itemId === 'string' && [x, y, width].every(Number.isFinite);

export function validateOutfit(outfit) {
  if (outfit.placements.length === 0) throw new Error('An outfit needs at least one garment');
  if (!outfit.placements.every(isPlacement)) throw new Error('An outfit has an unreadable garment');
  if (!(outfit.image instanceof Blob)) throw new Error('An outfit needs an image');
  return Object.freeze({ ...outfit, name: outfit.name.trim().slice(0, MAX_NAME_LENGTH) });
}

export function createOutfit({ name, placements, image, mode = MODES[0] }) {
  return validateOutfit({
    id: crypto.randomUUID(),
    name,
    placements,
    image,
    mode,
    createdAt: new Date().toISOString(),
  });
}

export function updateOutfit(outfit, changes) {
  return validateOutfit({ ...outfit, ...changes });
}

export function newestFirst(outfits) {
  return outfits.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function outfitFileName({ name }) {
  const slug = name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'tinuta'}.jpg`;
}
