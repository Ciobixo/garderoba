// Below this alpha a pixel counts as background, which ignores faint cut-out halos.
const ALPHA_THRESHOLD = 16;
// Share of transparent pixels needed before a photo counts as cut out.
const MIN_TRANSPARENT_SHARE = 0.02;

/** Finds the garment inside the image and whether its background is transparent. */
export function analyzePixels({ data, width, height }) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let transparentCount = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < ALPHA_THRESHOLD) {
        transparentCount += 1;
        continue;
      }
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  }

  return {
    bounds: right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 },
    hasTransparency: transparentCount / (width * height) >= MIN_TRANSPARENT_SHARE,
  };
}

export function fitWithin(width, height, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
