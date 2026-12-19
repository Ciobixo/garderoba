// Reads a garment's outline to find where it sits on the body. Works on image rows:
// every row is a list of opaque [start, end) runs in pixels.

const OPAQUE_ALPHA = 128;
// Where to measure each category, as a share of its height, and how wide the hook may be.
const MEASURE_AT = Object.freeze({ topuri: 0.75, geci: 0.75, rochii: 0.3, pantaloni: 0.05 });
const HANGING_CATEGORIES = ['topuri', 'geci', 'rochii'];
const MAX_HOOK_SHARE = 0.3;
const MAX_HOOK_HEIGHT = 0.3;
const LEG_START_RANGE = [0.15, 0.75];
const MIN_LEG_SHARE = 0.12;
const SMOOTHING_SHARE = 0.03;
// Space left between straightened legs at the hem, as a share of the garment width.
const HEM_GAP = 0.1;

export function getRows({ data, width, height }) {
  return Array.from({ length: height }, (_, y) => {
    const runs = [];
    let start = -1;
    for (let x = 0; x <= width; x += 1) {
      const isOpaque = x < width && data[(y * width + x) * 4 + 3] >= OPAQUE_ALPHA;
      if (isOpaque && start < 0) start = x;
      if (!isOpaque && start >= 0) {
        runs.push([start, x]);
        start = -1;
      }
    }
    return runs;
  });
}

const widest = (runs) => runs.reduce((best, run) => (run[1] - run[0] > best[1] - best[0] ? run : best), [0, 0]);
const extent = (runs) => (runs.length ? [runs[0][0], runs.at(-1)[1]] : [0, 0]);
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

/** Median of the body run around one height, so a single odd row does not matter. */
function measureAt(rows, share) {
  const center = Math.round(rows.length * share);
  const reach = Math.max(1, Math.round(rows.length * 0.03));
  const runs = rows.slice(Math.max(0, center - reach), center + reach + 1).map(widest);
  return { axis: median(runs.map(([a, b]) => (a + b) / 2)), width: median(runs.map(([a, b]) => b - a)) };
}

/** First row of fabric: skips the thin hook of a hanger above tops, jackets and dresses. */
export function findFabricTop(rows, category) {
  if (!HANGING_CATEGORIES.includes(category)) return 0;
  const limit = measureAt(rows, MEASURE_AT[category]).width * MAX_HOOK_SHARE;
  const top = rows.findIndex((runs) => {
    const [start, end] = extent(runs);
    return end - start > limit;
  });
  return top > 0 && top <= rows.length * MAX_HOOK_HEIGHT ? top : 0;
}

export function smooth(values, reach) {
  return values.map((_, index) => {
    const near = values.slice(Math.max(0, index - reach), index + reach + 1);
    return near.reduce((sum, value) => sum + value, 0) / near.length;
  });
}

function findLegGap(runs, minLegWidth) {
  const legs = runs.filter(([start, end]) => end - start >= minLegWidth);
  return legs.length === 2 ? [legs[0][1], legs[1][0]] : null;
}

/**
 * For trousers photographed with spread legs: how far to move each leg, row by row,
 * so they hang straight. Returns null when there are no two separate legs.
 */
export function findLegShifts(rows) {
  const [left, right] = rows.reduce(([a, b], runs) => {
    const [start, end] = extent(runs);
    return runs.length ? [Math.min(a, start), Math.max(b, end)] : [a, b];
  }, [Infinity, 0]);
  const garmentWidth = right - left;
  const gaps = rows.map((runs) => findLegGap(runs, garmentWidth * MIN_LEG_SHARE));

  const lastLegRow = gaps.findLastIndex(Boolean);
  let start = lastLegRow;
  while (start > 0 && gaps[start - 1]) start -= 1;
  const [minStart, maxStart] = LEG_START_RANGE.map((share) => share * rows.length);
  if (lastLegRow < rows.length * 0.85 || start < minStart || start > maxStart) return null;

  // Near an angled hem one leg ends first; keep using the last complete row there.
  const legGaps = gaps.slice(start).map((gap) => gap ?? gaps[lastLegRow]);
  const reach = Math.max(1, Math.round(rows.length * SMOOTHING_SHARE));
  const inner = [0, 1].map((side) => smooth(legGaps.map((gap) => gap[side]), reach));
  const axis = (inner[0][0] + inner[1][0]) / 2;
  const shifts = legGaps.map(([gapStart, gapEnd], index) => {
    const progress = index / legGaps.length;
    const target = Math.min(inner[1][index] - inner[0][index], garmentWidth * HEM_GAP * progress) / 2;
    const ease = Math.min(1, index / (reach * 3));
    return {
      split: (gapStart + gapEnd) / 2,
      left: (axis - target - inner[0][index]) * ease,
      right: (axis + target - inner[1][index]) * ease,
    };
  });
  return { start, axis, shifts };
}

export function centralRun(runs, axis) {
  return runs.find(([start, end]) => start <= axis && end > axis) ?? null;
}

// A sleeve starts where the fabric reaches this much past the side of the body.
const SLEEVE_REACH = 1.12;
const MIN_SLEEVE_AREA = 0.02;
// Share of the height that is the collar, or the upper edge of a strapless garment.
const TOP_SHARE = 0.03;
// A garment about as wide at its top as its body has no shoulders, and so no sleeves.
// Collars are narrower; sleeves laid straight out to the sides make the top much wider.
const STRAPLESS_RANGE = [0.9, 1.4];

/** Average start and end of the fabric at the very top. */
export function measureTop(rows) {
  const top = rows.slice(0, Math.max(1, Math.round(rows.length * TOP_SHARE))).filter((runs) => runs.length).map(extent);
  return [0, 1].map((side) => top.reduce((sum, ends) => sum + ends[side], 0) / top.length);
}

/** Tells whether a pixel belongs to the sleeve on one side (-1 left, 1 right). */
export function isSleevePixel(x, y, rows, { side, armpit, edge, axis, end = Infinity }) {
  if (y >= end) return false;
  const isPastEdge = (x + 0.5 - edge) * side > 0;
  if (y < armpit) return isPastEdge;
  const body = centralRun(rows[y], axis);
  const bodyEnd = body && (side < 0 ? body[0] : body[1]);
  // Where the sleeve touches the body again, fall back to the usual body width.
  const isMerged = !body || Math.abs(bodyEnd - axis) > Math.abs(edge - axis) * SLEEVE_REACH;
  if (isMerged) return isPastEdge;
  return side < 0 ? x < bodyEnd : x >= bodyEnd;
}

/** First row below the sleeve; a wavy hem has loose fabric beside the body too, further down. */
function findSleeveEnd(rows, sleeve) {
  const end = rows.findIndex((runs, y) => y > sleeve.armpit && !runs.some(([start, stop]) => (
    isSleevePixel(start, y, rows, sleeve) || isSleevePixel(stop - 1, y, rows, sleeve)
  )));
  return end < 0 ? rows.length : end;
}

/** Finds sleeves: fabric beside the body, down to the armpit or hanging apart from it. */
export function findSleeves(rows, { axis, width }) {
  const [topStart, topEnd] = measureTop(rows);
  const topShare = (topEnd - topStart) / width;
  if (topShare > STRAPLESS_RANGE[0] && topShare < STRAPLESS_RANGE[1]) return [];
  const half = width / 2;
  return [-1, 1].flatMap((side) => {
    const reachAt = (runs) => {
      const run = centralRun(runs, axis);
      if (!run) return 0;
      return side < 0 ? axis - run[0] : run[1] - axis;
    };
    const first = rows.findIndex((runs) => reachAt(runs) > half * SLEEVE_REACH);
    const below = rows.slice(first).findIndex((runs) => reachAt(runs) <= half * SLEEVE_REACH);
    if (first < 0 || below < 0) return [];
    const start = { side, armpit: first + below, edge: axis + side * half, axis };
    const sleeve = { ...start, end: findSleeveEnd(rows, start) };

    const sum = { x: 0, y: 0, area: 0 };
    rows.forEach((runs, y) => {
      for (const [start, end] of runs) {
        for (let x = start; x < end; x += 1) {
          if (!isSleevePixel(x, y, rows, sleeve)) continue;
          sum.x += x;
          sum.y += y;
          sum.area += 1;
        }
      }
    });
    if (sum.area < width * rows.length * MIN_SLEEVE_AREA) return [];
    const pivotY = rows.findIndex((runs) => runs.some(([start, end]) => start <= sleeve.edge && end >= sleeve.edge));
    return [{
      ...sleeve,
      pivot: { x: sleeve.edge, y: Math.max(0, pivotY) },
      center: { x: sum.x / sum.area, y: sum.y / sum.area },
    }];
  });
}

/** Center line and body width in pixels, or null when the outline says nothing useful. */
export function measureGarment(rows, category) {
  const share = MEASURE_AT[category];
  const [firstStart, firstEnd] = extent(rows[0]);
  const isPhoto = rows.every((runs) => runs.length === 1 && runs[0][0] === firstStart && runs[0][1] === firstEnd);
  if (!share || isPhoto) return null;
  const { axis, width } = measureAt(rows, share);
  return width > 0 ? { axis, width } : null;
}
