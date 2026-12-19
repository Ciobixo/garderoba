const MASK_SIDE = 64;
const VISIBLE_ALPHA = 40;

/** Small alpha map of a garment, used to tell its fabric from its transparent corners. */
export function createMask(image) {
  const canvas = document.createElement('canvas');
  canvas.width = MASK_SIDE;
  canvas.height = MASK_SIDE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, MASK_SIDE, MASK_SIDE);
  const { data } = context.getImageData(0, 0, MASK_SIDE, MASK_SIDE);
  const cell = (share) => Math.min(MASK_SIDE - 1, Math.floor(share * MASK_SIDE));
  return (u, v) => data[(cell(v) * MASK_SIDE + cell(u)) * 4 + 3] >= VISIBLE_ALPHA;
}
