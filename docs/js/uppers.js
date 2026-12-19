// Pairs the corners of a long-sleeved top or a jacket in its photo with the same corners
// on the pattern. Pattern values must match tools/blender/uppers.py, which prints them.
import { clamp, farthest, findCut, findSleeveCorners, mean, snapToEdge, topAt } from './outline.js';
import { centralRun, findSleeves, isSleevePixel } from './shape.js';

const HALF_WIDTH = 0.134;
const NECK_Y = 0.163;
// Sleeves have their own place on the pattern: across the sleeve, then along the arm.
const SLEEVE = Object.freeze({ center: 0.3, half: 0.05, top: 0.05, start: 0.0467, armpit: 0.14, end: 0.272 });
// Places along the arm where the outer and the inner edge of the sleeve are measured.
const OUTER_STEPS = [0.09, 0.14, 0.19, 0.235];
const INNER_STEPS = [0.17, 0.205, 0.24];
// Corners are read this far inside the fabric, as a share of the width, past the cut-out's halo.
const INSET = 0.01;
// Photographed sleeves reach this far on the arm for every body width.
const SLEEVE_LENGTH = 0.29;
const EDGE_REACH = 0.15;
const COLLAR = Object.freeze({ y: 0.172, x: 0.028, top: 0.1435, widen: 1.117, share: 0.03 });

const SWEATER = Object.freeze({
  width: 0.268, neck: [0.048, NECK_Y], hem: 0.53, shortestHem: 0.38, isFree: false,
  // Where the sleeve is sewn on: [on the body, on the sleeve].
  seam: [
    [[0.134, 0.192], [0.3507, 0.0963]], [[0.134, 0.2247], [0.3201, 0.1274]],
    [[0.1274, 0.2573], [0.3012, 0.1586]], [[0.1236, 0.29], [0.2876, 0.1899]],
  ],
  neckline: { half: 0.0225, top: 0.155, bottom: 0.206 },
});
const JACKET = Object.freeze({
  width: 0.3, neck: [0.0472, NECK_Y], hem: 0.645, shortestHem: 0.4, isFree: true,
  seam: [
    [[0.134, 0.192], [0.3455, 0.0967]], [[0.1339, 0.2247], [0.3242, 0.1283]],
    [[0.1266, 0.2573], [0.3106, 0.1599]], [[0.124, 0.29], [0.2989, 0.1915]],
  ],
  neckline: { half: 0.0225, top: 0.155, bottom: 0.188 },
});

const between = ([ax, ay], [bx, by], share) => [ax + (bx - ax) * share, ay + (by - ay) * share];

/** Pairs for one sleeve, which may be bent: both edges are followed down to the cuff. */
function pairSleeve(rows, { side }, { shoulder, armpit, out, inner }, seam, end, width) {
  const length = Math.hypot(out[0] - shoulder[0], out[1] - shoulder[1]);
  const along = [(out[0] - shoulder[0]) / length, (out[1] - shoulder[1]) / length];
  const outwards = [side * along[1], -side * along[0]];
  const inwards = outwards.map((value) => -value);
  const place = (across, distance) => [side * (SLEEVE.center + SLEEVE.half * across), SLEEVE.top + distance];
  const follow = (steps, across, from, to, start, direction) => steps
    .filter((distance) => distance < end - 0.015)
    .map((distance) => {
      const point = between(from, to, (distance - start) / (end - start));
      const [x, y] = snapToEdge(rows, point, direction, width * EDGE_REACH);
      return [place(across, distance), [x - direction[0] * width * INSET, y - direction[1] * width * INSET]];
    });
  return [
    ...seam.map(([, [x, y]], index) => [[side * x, y], between(shoulder, armpit, index / (seam.length - 1))]),
    ...follow(OUTER_STEPS, 1, shoulder, out, SLEEVE.start, outwards),
    ...follow(INNER_STEPS, -1, armpit, inner, SLEEVE.armpit, inwards),
    [place(1, end), out],
    [place(-1, end), inner],
  ];
}

/** Middle of the collar; a garment photographed at an angle has it away from the body's middle. */
export function findNeckAxis(rows) {
  const top = rows.slice(0, Math.max(1, Math.round(rows.length * COLLAR.share))).filter((runs) => runs.length);
  const middles = top.map((runs) => mean(runs[0][0], runs.at(-1)[1]));
  return middles.reduce((sum, value) => sum + value, 0) / middles.length;
}

function measureSide(rows, sleeve, { axis, width, neckAxis }, design) {
  const { side, edge, armpit } = sleeve;
  const scale = width / design.width;
  const neckX = neckAxis + side * design.neck[0] * scale * COLLAR.widen;
  const neck = [neckX, topAt(rows, Math.round(neckX))];
  const shoulder = [edge, topAt(rows, Math.round(edge - side * 2))];
  const { out, inner } = findSleeveCorners(rows, sleeve, shoulder);
  const hem = farthest(rows, [side * 0.5, 1], (x, y) => y > armpit && !isSleevePixel(x, y, rows, sleeve));
  if (!out || !inner || !hem || neck[1] < 0 || shoulder[1] < neck[1]) return null;
  const inset = INSET * width;
  const run = centralRun(rows[armpit], axis);
  return { sleeve, neck, shoulder, out, inner, hem, armpit: [(run ? run[side < 0 ? 0 : 1] : edge) - side * inset, armpit - inset] };
}

function findUpper(rows, body, design) {
  const neckAxis = findNeckAxis(rows);
  const sides = findSleeves(rows, body).map((sleeve) => measureSide(rows, sleeve, { ...body, neckAxis }, design));
  if (sides.length !== 2 || sides.includes(null)) return null;
  const { axis, width } = body;
  const scale = design.width / width;
  const neckY = mean(sides[0].neck[1], sides[1].neck[1]);
  const length = (mean(sides[0].hem[1], sides[1].hem[1]) - neckY) * scale;
  // Jackets keep the length of the photo; a sweater almost as long as the shape gets all of it.
  const cut = design.isFree
    ? clamp(NECK_Y + length, design.shortestHem, design.hem)
    : findCut(NECK_Y, length, design.hem, design.shortestHem);
  const reach = mean(...sides.map(({ out, shoulder }) => Math.hypot(out[0] - shoulder[0], out[1] - shoulder[1])));
  const end = Math.min(SLEEVE.end, SLEEVE.start + (reach / width) * SLEEVE_LENGTH);

  const inset = INSET * width;
  const bottom = rows.findLastIndex((runs) => centralRun(runs, axis));
  const pairs = [[[0, cut + 0.0035], [axis, bottom - inset]], [[0, 0.21], [mean(neckAxis, axis), neckY + (0.21 - NECK_Y) / scale]]];
  for (const { sleeve: { side, edge }, neck, shoulder, armpit, hem } of sides) {
    const middleY = Math.round(mean(armpit[1], hem[1]));
    const run = centralRun(rows[middleY], axis);
    pairs.push(
      [[side * design.neck[0], NECK_Y], [neck[0], neck[1] + inset * 2.2]],
      // Above the shoulders the photo keeps its proportions, whatever collar it has.
      [[side * COLLAR.x, COLLAR.top], [neckAxis + (neck[0] - neckAxis) * (COLLAR.x / design.neck[0]), neckY - (NECK_Y - COLLAR.top) / scale]],
      ...design.seam.map(([[x, y]], index) => [[side * x, y], between(shoulder, armpit, index / (design.seam.length - 1))]),
      [[side * HALF_WIDTH, mean(0.31, cut)], [(run ? run[side < 0 ? 0 : 1] : edge) - side * inset, middleY]],
      [[side * HALF_WIDTH, cut - 0.0035], [hem[0], hem[1] - inset]],
    );
  }
  return {
    halves: [pairs, pairs],
    sleeves: sides.map((side) => pairSleeve(rows, side.sleeve, side, design.seam, end, width)),
    cut,
    sleeveCut: end < SLEEVE.end ? SLEEVE.top + end : Infinity,
    scale,
    collar: COLLAR.y,
    neckline: design.neckline,
  };
}

export const findSweater = (rows, body) => findUpper(rows, body, SWEATER);
export const findJacket = (rows, body) => findUpper(rows, body, JACKET);
