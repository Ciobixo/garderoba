// Finds the corners of a garment in its photo and pairs them with the same corners on the
// flat pattern shaped in Blender. Pattern values must match garments.py and trousers.py there.
import { centralRun, findLegShifts, findSleeves, isSleevePixel } from './shape.js';

const SHIRT = Object.freeze({
  neck: [0.043, 0.16], shoulder: [0.108, 0.183], sleeveOut: [0.196, 0.262], sleeveIn: [0.14, 0.322],
  armpit: [0.133, 0.29], hem: [0.134, 0.53], collar: 0.195, width: 0.268,
  shortestHem: 0.36, neckShare: 0.185, collarShare: 0.165, sleeveReach: [0.2, 0.75],
});
const JEANS = Object.freeze({
  waist: [0.088, 0.372], waistMiddle: 0.372, crotch: 0.597, hem: 0.905, width: 0.27,
  // [height, distance from the middle] down the outer seam.
  side: [[0.372, 0.088], [0.42, 0.115], [0.48, 0.135], [0.585, 0.148], [0.72, 0.126], [0.905, 0.112]],
  inner: [[0.597, 0], [0.62, 0.005], [0.75, 0.009], [0.905, 0.014]],
  // Photos show the inside of the back above the front edge; skip this share of the height.
  waistDip: 0.042, cornerInset: 0.01, shortestHem: 0.66,
});
// A garment this close to the full length is meant to have it.
const FULL_LENGTH = 0.85;
// Where the edges of trousers are measured, from the waist to the crotch and on to the hem.
const HIP_STEPS = [0.35, 0.7, 1];
const LEG_STEPS = [0.2, 0.4, 0.6, 0.8];
// Edges are read this far inside the fabric, as a share of the hips, to leave the cut-out's halo behind.
const EDGE_INSET = 0.008;
const QUARTER_TURN = Math.SQRT1_2;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mean = (a, b) => (a + b) / 2;

function interpolate(points, at) {
  const next = Math.max(1, points.findIndex(([position]) => position >= at));
  const [[y0, v0], [y1, v1]] = [points[next - 1], points[next]];
  return v0 + ((v1 - v0) * (at - y0)) / (y1 - y0);
}

/** The outline point that lies farthest in a direction. */
function farthest(rows, [dx, dy], accepts) {
  let best = null;
  let bestReach = -Infinity;
  rows.forEach((runs, y) => {
    for (const x of runs.flatMap(([start, end]) => [start, end - 1])) {
      const reach = x * dx + y * dy;
      if (reach <= bestReach || !accepts(x, y)) continue;
      bestReach = reach;
      best = [x, y];
    }
  });
  return best;
}

const topAt = (rows, x) => rows.findIndex((runs) => runs.some(([start, end]) => start <= x && end > x));

/** Ends a short garment earlier on the pattern instead of stretching it. */
function findCut(top, length, full, shortest) {
  return length >= (full - top) * FULL_LENGTH ? full : clamp(top + length, shortest, full);
}

function findSleeveCorners(rows, sleeve, shoulder) {
  const isSleeve = (x, y) => isSleevePixel(x, y, rows, sleeve);
  const along = [sleeve.center.x - shoulder[0], sleeve.center.y - shoulder[1]];
  const length = Math.hypot(...along);
  const [ax, ay] = along.map((value) => value / length);
  const [nx, ny] = [sleeve.side * ay, -sleeve.side * ax];
  return {
    out: farthest(rows, [ax + nx, ay + ny], isSleeve),
    // Mostly along the sleeve, so the armpit does not win over the hem.
    inner: farthest(rows, [ax - 0.5 * nx, ay - 0.5 * ny], isSleeve),
  };
}

/**
 * Returns { halves: [left, right], cut, scale } or null when it is not a T-shirt.
 * A half is a list of [pattern point, photo point] that moves its side of the garment.
 */
export function findShirt(rows, body) {
  const sleeves = findSleeves(rows, body);
  if (sleeves.length !== 2) return null;
  const { axis, width } = body;
  const pairs = [];
  const necks = [];
  const hems = [];
  for (const sleeve of sleeves) {
    const { side, edge, armpit } = sleeve;
    const add = ([x, y], photo) => pairs.push([[side * x, y], photo]);
    const shoulder = [edge, topAt(rows, Math.round(edge - side * 2))];
    const neckX = axis + side * SHIRT.neckShare * width;
    const neck = [neckX, topAt(rows, Math.round(neckX))];
    const { out, inner } = findSleeveCorners(rows, sleeve, shoulder);
    const isBody = (x, y) => y > armpit && !isSleevePixel(x, y, rows, sleeve);
    const hem = farthest(rows, [side * 0.5, 1], isBody);
    if (!out || !inner || !hem) return null;
    const reach = Math.hypot(out[0] - shoulder[0], out[1] - shoulder[1]) / width;
    const [shortest, longest] = SHIRT.sleeveReach;
    if (reach < shortest || reach > longest || shoulder[1] < neck[1]) return null;
    add(SHIRT.neck, neck);
    add(SHIRT.shoulder, shoulder);
    add(SHIRT.sleeveOut, out);
    add(SHIRT.sleeveIn, inner);
    const bodyRun = centralRun(rows[armpit], axis);
    add(SHIRT.armpit, [bodyRun ? bodyRun[side < 0 ? 0 : 1] : edge, armpit]);
    necks.push(neck);
    hems.push(hem);
  }

  const neckY = mean(necks[0][1], necks[1][1]);
  const length = (mean(hems[0][1], hems[1][1]) - neckY) * (SHIRT.width / width);
  const cut = findCut(SHIRT.neck[1], length, SHIRT.hem[1], SHIRT.shortestHem);
  const collarDepth = SHIRT.collarShare * width;
  const collarRise = 1 - QUARTER_TURN;
  sleeves.forEach(({ side, armpit, edge }, index) => {
    const middleY = Math.round(mean(armpit, hems[index][1]));
    const run = centralRun(rows[middleY], axis);
    const middleX = run ? run[side < 0 ? 0 : 1] : edge;
    pairs.push(
      [[side * SHIRT.hem[0], cut], hems[index]],
      [[side * SHIRT.hem[0], mean(SHIRT.armpit[1], cut)], [middleX, middleY]],
      [
        [side * SHIRT.neck[0] * QUARTER_TURN, SHIRT.collar - (SHIRT.collar - SHIRT.neck[1]) * collarRise],
        [axis + (necks[index][0] - axis) * QUARTER_TURN, neckY + collarDepth * QUARTER_TURN],
      ],
    );
  });
  const bottom = rows.findLastIndex((runs) => centralRun(runs, axis));
  pairs.push([[0, SHIRT.collar], [axis, neckY + collarDepth]], [[0, cut], [axis, bottom]]);
  return { halves: [pairs, pairs], cut, scale: SHIRT.width / width };
}

/**
 * Same as findShirt, or null when the photo does not show two separate legs.
 * Each leg moves on its own: one smooth movement cannot pull spread legs together.
 */
export function findTrousers(rows) {
  const legs = findLegShifts(rows);
  if (!legs) return null;
  const height = rows.length;
  const crotchY = legs.start;
  const splitAt = (y) => legs.shifts[clamp(y - crotchY, 0, legs.shifts.length - 1)].split;
  const sideAt = (y, side) => (side < 0 ? rows[y][0][0] : rows[y].at(-1)[1]);
  const corners = [-1, 1].map((side) => farthest(rows, [side, -1], (_, y) => y < height * 0.12));
  if (corners.some((corner) => !corner)) return null;
  const waistY = mean(corners[0][1], corners[1][1]);
  const hipY = Math.round(mean(waistY, crotchY));
  const hipWidth = sideAt(hipY, 1) - sideAt(hipY, -1);
  const scale = JEANS.width / hipWidth;
  const inset = hipWidth * EDGE_INSET;

  const hems = [-1, 1].map((side) => {
    const isLeg = (x, y) => y > crotchY && (x - splitAt(y)) * side > 0;
    return {
      outer: farthest(rows, [side * 0.6, 1], isLeg),
      inner: farthest(rows, [-side * 0.6, 1], isLeg),
    };
  });
  if (hems.some(({ outer, inner }) => !outer || !inner)) return null;
  const hemY = mean(mean(hems[0].outer[1], hems[0].inner[1]), mean(hems[1].outer[1], hems[1].inner[1]));
  const cut = findCut(JEANS.crotch, (hemY - crotchY) * scale, JEANS.hem, JEANS.shortestHem);

  const middle = mean(corners[0][0], corners[1][0]);
  const dip = JEANS.waistDip * height;
  // Shared by both halves, so they meet along the fly.
  const center = [0, ...HIP_STEPS].map((share) => [
    [0, JEANS.waistMiddle + (JEANS.crotch - JEANS.waistMiddle) * share],
    [middle + (legs.shifts[0].split - middle) * share, waistY + dip + (crotchY - waistY - dip) * share],
  ]);
  const halves = [-1, 1].map((side, index) => {
    const pairs = [...center];
    const [cornerX, cornerY] = corners[index];
    const { outer, inner } = hems[index];
    const add = (x, y, photo) => pairs.push([[side * x, y], photo]);
    add(...JEANS.waist, [cornerX, cornerY + JEANS.cornerInset * height]);
    add(JEANS.waist[0] * QUARTER_TURN, mean(JEANS.waist[1], JEANS.waistMiddle), [
      middle + (cornerX - middle) * QUARTER_TURN, mean(cornerY, waistY) + dip * 0.8,
    ]);
    for (const share of HIP_STEPS) {
      const y = Math.round(cornerY + (crotchY - cornerY) * share);
      const patternY = JEANS.waist[1] + (JEANS.crotch - JEANS.waist[1]) * share;
      add(interpolate(JEANS.side, patternY), patternY, [sideAt(y, side) - side * inset, y]);
    }
    for (const share of LEG_STEPS) {
      const patternY = JEANS.crotch + (cut - JEANS.crotch) * share;
      // Spread legs end in slanted hems, so each edge has its own heights.
      const outerY = Math.round(crotchY + (outer[1] - crotchY) * share);
      const innerY = Math.round(crotchY + (inner[1] - crotchY) * share);
      const split = splitAt(innerY);
      const leg = rows[innerY].filter(([start, end]) => (mean(start, end) - split) * side > 0);
      add(interpolate(JEANS.side, patternY), patternY, [sideAt(outerY, side) - side * inset, outerY]);
      if (leg.length) {
        const edge = side < 0 ? leg.at(-1)[1] : leg[0][0];
        add(interpolate(JEANS.inner, patternY), patternY, [edge + side * inset, innerY]);
      }
    }
    add(interpolate(JEANS.side, cut), cut, outer);
    add(interpolate(JEANS.inner, cut), cut, inner);
    return pairs;
  });
  return { halves, cut, scale };
}
