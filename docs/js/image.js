import { analyzePixels, fitWithin } from './pixels.js';

const WORK_SIDE = 1600;
const SAVED_SIDE = 1000;
const JPEG_QUALITY = 0.88;

function drawToCanvas(source, area, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, area.x, area.y, area.width, area.height, 0, 0, size.width, size.height);
  return canvas;
}

async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function toBlob(canvas, type) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The image could not be encoded'))),
      type,
      JPEG_QUALITY,
    );
  });
}

/** Trims empty borders and shrinks the photo, so it loads fast and takes little space. */
export async function prepareImage(file) {
  const source = await loadImage(file);
  const full = { x: 0, y: 0, width: source.naturalWidth, height: source.naturalHeight };
  const work = drawToCanvas(source, full, fitWithin(full.width, full.height, WORK_SIDE));
  const pixels = work.getContext('2d').getImageData(0, 0, work.width, work.height);
  const { bounds, hasTransparency } = analyzePixels(pixels);
  if (!bounds) throw new Error('The image is completely transparent');

  const saved = drawToCanvas(work, bounds, fitWithin(bounds.width, bounds.height, SAVED_SIDE));
  const image = await toBlob(saved, hasTransparency ? 'image/png' : 'image/jpeg');
  return { image, hasTransparency };
}
