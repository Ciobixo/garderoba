// Arranges an outfit like a flat lay: the clothes in the middle, shoes and accessories around them.
// Sizes and places are in canvas units (see placement.js).
import { FIT_VERSION } from './placement.js';

// A higher layer is drawn closer to the viewer.
const LAYERS = Object.freeze({ geci: 0, pantaloni: 1, rochii: 2, topuri: 3, incaltaminte: 4, accesorii: 5 });
const HALF_WIDTH = 0.35;
const COLUMN = Object.freeze({ height: 0.88, overlap: 0.045, shifted: -0.11 });
const SIDE = Object.freeze({ x: 0.19, scale: 0.85, overlap: 0.06 });
const GROUND = 0.94;
// Centers for shoes and accessories, best ones first; "beside" is used next to a jacket.
const SPOTS = Object.freeze({
  alone: {
    shoes: [[-0.235, 0.86], [0.235, 0.86]],
    large: [[0.24, 0.55], [-0.24, 0.52], [0.24, 0.8], [0.25, 0.22], [-0.25, 0.22]],
    wide: [[-0.25, 0.2], [0.25, 0.2], [-0.25, 0.4], [0.25, 0.38], [0.24, 0.72]],
  },
  beside: {
    shoes: [[0.19, 0.87], [-0.25, 0.88]],
    large: [[0.2, 0.64], [-0.26, 0.66], [0.06, 0.7], [0.28, 0.45]],
    wide: [[-0.26, 0.56], [0.24, 0.52], [-0.26, 0.7], [0.08, 0.8]],
  },
});
// Wider than this for their height are glasses and belts, rather than bags.
const WIDE_ASPECT = 1.6;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isClothing = ({ category }) => category !== 'incaltaminte' && category !== 'accesorii';

export const createCollagePlacement = ({ id, category }, { width }) => (
  { itemId: id, layer: LAYERS[category], fit: FIT_VERSION, x: 0, y: 0.5, width }
);

/** The clothes worn together go in the middle; a jacket or a second top goes beside them. */
function splitClothes(clothes) {
  const first = (category) => clothes.find((piece) => piece.category === category);
  const worn = first('rochii') ? [first('rochii')] : [first('topuri'), first('pantaloni')].filter(Boolean);
  const column = worn.length > 0 ? worn : clothes.slice(0, 1);
  return { column, side: clothes.filter((piece) => !column.includes(piece)) };
}

function stack(pieces, { x, top, scale, overlap }) {
  let y = top;
  return pieces.map(({ itemId, width, height }) => {
    const placed = { itemId, x, y: y + (height * scale) / 2, width: width * scale };
    y += height * scale - overlap;
    return placed;
  });
}

const totalHeight = (pieces, overlap) => pieces.reduce((sum, { height }) => sum + height, 0) - overlap * (pieces.length - 1);

function placeColumn(pieces, x) {
  const total = totalHeight(pieces, COLUMN.overlap);
  const scale = Math.min(1, COLUMN.height / total);
  const top = 0.5 - (total * scale) / 2;
  return { top, placed: stack(pieces, { x, top, scale, overlap: COLUMN.overlap * scale }) };
}

/** Beside the column, starting at its top; many pieces shrink to fit above the ground. */
function placeBeside(pieces, columnTop) {
  if (pieces.length === 0) return [];
  const top = clamp(columnTop, 0.06, 0.2);
  const scale = Math.min(SIDE.scale, (GROUND - top) / totalHeight(pieces, SIDE.overlap));
  return stack(pieces, { x: SIDE.x, top, scale, overlap: SIDE.overlap * scale })
    .map((piece) => ({ ...piece, x: Math.min(piece.x, HALF_WIDTH - piece.width / 2) }));
}

function placeSmall(pieces, spots) {
  const used = { shoes: 0, all: new Set() };
  return pieces.map(({ itemId, category, width, height }) => {
    const kind = category === 'incaltaminte' ? 'shoes' : (width / height > WIDE_ASPECT && 'wide') || 'large';
    const free = [...spots[kind], ...spots.large, ...spots.wide].filter((spot) => !used.all.has(spot));
    const [x, y] = free[0] ?? spots[kind][0];
    used.all.add(free[0]);
    return {
      itemId,
      width,
      x: clamp(x, width / 2 - HALF_WIDTH, HALF_WIDTH - width / 2),
      y: kind === 'shoes' ? GROUND - height / 2 : clamp(y, height / 2 + 0.04, GROUND - height / 2),
    };
  });
}

/** Finds a place for every piece { itemId, category, width, height }: a map of item id -> { x, y, width }. */
export function layOut(pieces) {
  const { column, side } = splitClothes(pieces.filter(isClothing));
  const { top, placed } = placeColumn(column, side.length > 0 ? COLUMN.shifted : 0);
  const beside = placeBeside(side, top);
  const small = placeSmall(pieces.filter((piece) => !isClothing(piece)), side.length > 0 ? SPOTS.beside : SPOTS.alone);
  return new Map([...placed, ...beside, ...small].map(({ itemId, ...place }) => [itemId, place]));
}

/** Rearranges a collage after a change; garments moved by hand ("isMoved") stay where they are. */
export function arrangeCollage(placements, pieceOf) {
  const places = layOut(placements.map(({ itemId }) => ({ itemId, ...pieceOf(itemId) })));
  return placements.map((placement) => (
    placement.isMoved ? placement : { ...placement, ...places.get(placement.itemId) }
  ));
}
