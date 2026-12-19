const IMAGE_HEIGHT = 1440;
// Half of the image width in canvas units; wider outfits get a wider image.
const MIN_HALF_WIDTH = 0.375;
const MAX_HALF_WIDTH = 0.6;
const JPEG_QUALITY = 0.9;

/** Draws the outfit as one picture. "garments" maps item id -> { picture, aspect }. */
export async function renderOutfitImage(placements, garments, mannequin) {
  const reach = Math.max(...placements.map(({ x, width }) => Math.abs(x) + width / 2));
  const halfWidth = Math.min(MAX_HALF_WIDTH, Math.max(MIN_HALF_WIDTH, reach + 0.02));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(halfWidth * 2 * IMAGE_HEIGHT);
  canvas.height = IMAGE_HEIGHT;
  const context = canvas.getContext('2d');
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';

  if (mannequin) {
    await mannequin.decode();
    const width = IMAGE_HEIGHT * (mannequin.naturalWidth / mannequin.naturalHeight);
    context.drawImage(mannequin, (canvas.width - width) / 2, 0, width, IMAGE_HEIGHT);
  }

  context.shadowColor = 'rgba(59, 42, 46, .18)';
  context.shadowBlur = 14;
  context.shadowOffsetY = 8;
  for (const { itemId, x, y, width } of placements) {
    const { picture, aspect } = garments.get(itemId);
    const pixelWidth = width * IMAGE_HEIGHT;
    const pixelHeight = pixelWidth / aspect;
    context.drawImage(
      picture,
      canvas.width / 2 + x * IMAGE_HEIGHT - pixelWidth / 2,
      y * IMAGE_HEIGHT - pixelHeight / 2,
      pixelWidth,
      pixelHeight,
    );
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The outfit image could not be encoded'))),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}
