// Geometry of the mannequin in canvas units (1 = canvas height, x = 0 is its center line).
// Must match images/mannequin.svg and images/mannequin-arms.svg, drawn 1000 units tall.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// "body": garment body width on the mannequin. "top": where its upper edge goes.
// "ease": space between body and fabric. "hug": 0 keeps the photo, 1 follows the body.
// "sag": how much the hem curves around the body, as a share of the body width.
export const FITS = Object.freeze({
  topuri: { top: 0.163, body: 0.235, minHeight: 0.24, maxHeight: 0.42, ease: 0.024, hug: 0.7, sag: 0.05 },
  geci: { top: 0.158, body: 0.26, minHeight: 0.3, maxHeight: 0.62, ease: 0.036, hug: 0.45, sag: 0.04 },
  rochii: { top: 0.17, body: 0.185, minHeight: 0.4, maxHeight: 0.76, ease: 0.014, hug: 0.85, sag: 0.05 },
  pantaloni: { top: 0.4, body: 0.185, minHeight: 0.16, maxHeight: 0.53, ease: 0.014, hug: 0.8, sag: 0 },
});

// [height, half width] of the torso.
const CONTOUR = [[0.17, 0.07], [0.2, 0.1], [0.26, 0.084], [0.33, 0.076], [0.38, 0.066], [0.43, 0.079], [0.49, 0.092], [0.53, 0.09]];
// [height, center] of the arm, from shoulder to finger tips.
const ARM = [[0.22, 0.097], [0.358, 0.132], [0.483, 0.15], [0.565, 0.153]];
const CHEST = [0.24, 0.32];
const HIPS = [0.49, 0.58];
const MAX_SLEEVE_ROTATION = Math.PI / 3.6;
const SCALE_RANGE = [0.72, 1.08];

function interpolate(points, at) {
  const next = points.findIndex(([position]) => position >= at);
  if (next === 0) return points[0][1];
  if (next < 0) return points.at(-1)[1];
  const [[y0, v0], [y1, v1]] = [points[next - 1], points[next]];
  return v0 + ((v1 - v0) * (at - y0)) / (y1 - y0);
}

const ramp = ([from, to], at) => {
  const t = clamp((at - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

export const bodyHalfWidth = (y) => interpolate(CONTOUR, y);
export const armCenter = (y) => interpolate(ARM, y);

/** Canvas units per image pixel. */
export function fitScale(category, bodyWidth, height) {
  const { body, minHeight, maxHeight } = FITS[category];
  return clamp((body / bodyWidth) * height, minHeight, maxHeight) / height;
}

/**
 * How much to narrow or widen the fabric at one height so it follows the body.
 * Loose fabric below the hips (skirts, dresses) falls freely.
 */
export function hugScale(category, y, fabricHalfWidth) {
  const { ease, hug } = FITS[category];
  const fromChest = category === 'pantaloni' ? 1 : ramp(CHEST, y);
  const weight = hug * fromChest * (1 - ramp(HIPS, y));
  const ratio = clamp((bodyHalfWidth(y) + ease) / fabricHalfWidth, ...SCALE_RANGE);
  return 1 + (ratio - 1) * weight;
}

/** Angle in radians that brings a sleeve down onto the arm; positive lowers it. */
export function sleeveRotation(pivot, center) {
  const dx = center.x - pivot.x;
  const dy = center.y - pivot.y;
  const reach = Math.hypot(dx, dy);
  const current = Math.atan2(dx, dy);
  const target = Math.asin(clamp((armCenter(pivot.y + reach) - pivot.x) / reach, -0.2, 0.9));
  return clamp(current - target, 0, MAX_SLEEVE_ROTATION);
}
