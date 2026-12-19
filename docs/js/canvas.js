// Small helpers for working with pictures off screen.

export function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true }) };
}

export function copyArea(source, { x, y, width, height }) {
  const { canvas, context } = createCanvas(width, height);
  context.drawImage(source, x, y, width, height, 0, 0, width, height);
  return canvas;
}

export const readPixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);

export function toCanvas({ data, width, height }) {
  const { canvas, context } = createCanvas(width, height);
  context.putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}
