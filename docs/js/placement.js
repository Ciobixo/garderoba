// Canvas units: 1 = canvas height, x = 0 is the vertical center line.
// This keeps an outfit identical on any screen size.

// Starting box and layer per category. A higher layer is drawn closer to the viewer.
const DEFAULTS = Object.freeze({
  incaltaminte: { layer: 0, x: 0, y: 0.92, maxWidth: 0.26, maxHeight: 0.13 },
  pantaloni: { layer: 1, x: 0, y: 0.66, maxWidth: 0.38, maxHeight: 0.52 },
  rochii: { layer: 2, x: 0, y: 0.47, maxWidth: 0.44, maxHeight: 0.6 },
  topuri: { layer: 3, x: 0, y: 0.31, maxWidth: 0.42, maxHeight: 0.34 },
  geci: { layer: 4, x: 0, y: 0.35, maxWidth: 0.46, maxHeight: 0.42 },
  accesorii: { layer: 5, x: 0.23, y: 0.45, maxWidth: 0.18, maxHeight: 0.18 },
});
// Raise when the mannequin or the fitting changes, so saved garments move to their new place.
export const FIT_VERSION = 5;
const MIN_WIDTH = 0.05;
const MAX_WIDTH = 2;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * "aspect" is the image width divided by its height. "home" is the garment's measured
 * place on the mannequin; without it the garment fills a default box.
 */
export function createPlacement({ id, category }, aspect, home = null) {
  const { layer, x, y, maxWidth, maxHeight } = DEFAULTS[category];
  return { itemId: id, layer, fit: FIT_VERSION, ...(home ?? { x, y, width: Math.min(maxWidth, maxHeight * aspect) }) };
}

/** Brings placements saved with an older fitting to the garment's current place. */
export function refreshPlacements(placements, homeOf) {
  return placements.map((placement) => (
    placement.fit === FIT_VERSION ? placement : { ...placement, ...homeOf(placement.itemId), fit: FIT_VERSION }
  ));
}

/** The arms hang in front of trousers and shoes, but inside tops, dresses and jackets. */
export function countBehindArms(placements) {
  const firstOver = placements.findIndex(({ layer }) => layer >= DEFAULTS.rochii.layer);
  return firstOver < 0 ? placements.length : firstOver;
}

/** The array order is the drawing order: the last garment is in front. */
export function addPlacement(placements, placement) {
  const behind = placements.findLastIndex(({ layer }) => layer <= placement.layer);
  return placements.toSpliced(behind + 1, 0, placement);
}

export function moveLayer(placements, itemId, step) {
  const from = placements.findIndex((placement) => placement.itemId === itemId);
  const to = clamp(from + step, 0, placements.length - 1);
  return placements.toSpliced(from, 1).toSpliced(to, 0, placements[from]);
}

/** Moves and scales so the garment follows the fingers; "from" and "to" are finger positions. */
export function transformPlacement(start, from, to, halfCanvasWidth) {
  const width = clamp(start.width * (to.distance / from.distance), MIN_WIDTH, MAX_WIDTH);
  const scale = width / start.width;
  return {
    ...start,
    width,
    x: clamp(to.x + (start.x - from.x) * scale, -halfCanvasWidth, halfCanvasWidth),
    y: clamp(to.y + (start.y - from.y) * scale, 0, 1),
  };
}

/** Finds the garment under a finger, preferring visible pixels over transparent corners. */
export function pickPlacement(placements, point, aspectOf, isOpaqueAt) {
  const hits = placements.toReversed().map(({ itemId, x, y, width }) => ({
    itemId,
    u: (point.x - x) / width + 0.5,
    v: (point.y - y) / (width / aspectOf(itemId)) + 0.5,
  })).filter(({ u, v }) => u >= 0 && u <= 1 && v >= 0 && v <= 1);
  const hit = hits.find(({ itemId, u, v }) => isOpaqueAt(itemId, u, v)) ?? hits[0];
  return hit?.itemId ?? null;
}

export function parseDraft(text, itemExists) {
  try {
    const draft = JSON.parse(text);
    if (!Array.isArray(draft)) return [];
    return draft.filter((placement) =>
      [placement?.x, placement?.y, placement?.width].every(Number.isFinite) && itemExists(placement.itemId));
  } catch (error) {
    console.error('The outfit draft is unreadable and was ignored', error);
    return [];
  }
}
