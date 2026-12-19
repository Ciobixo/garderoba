// Thin plate spline: the smoothest deformation that moves a set of points onto another set.

const bend = (squared) => (squared === 0 ? 0 : squared * Math.log(squared));

/** Solves matrix * x = values by elimination; every row of "values" has one entry per axis. */
function solve(matrix, values) {
  const rows = matrix.map((row, index) => [...row, ...values[index]]);
  const size = matrix.length;
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < 1e-12) throw new Error('The garment corners overlap');
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column] / rows[column][column];
      for (let k = column; k < rows[row].length; k += 1) rows[row][k] -= factor * rows[column][k];
    }
  }
  return rows.map((row, index) => row.slice(size).map((value) => value / row[index]));
}

/** "pairs" is [[from, to]]; returns (x, y, out) => void that writes the moved point to "out". */
export function createSpline(pairs) {
  const from = pairs.map(([point]) => point);
  const count = from.length;
  const matrix = [
    ...from.map(([x, y]) => [...from.map(([a, b]) => bend((x - a) ** 2 + (y - b) ** 2)), 1, x, y]),
    [...from.map(() => 1), 0, 0, 0],
    [...from.map(([x]) => x), 0, 0, 0],
    [...from.map(([, y]) => y), 0, 0, 0],
  ];
  const weights = solve(matrix, [...pairs.map(([, to]) => to), [0, 0], [0, 0], [0, 0]]);
  const knots = Float64Array.from(from.flat());
  const pull = Float64Array.from(weights.flat());
  const base = count * 2;
  return (x, y, out) => {
    let outX = pull[base] + pull[base + 2] * x + pull[base + 4] * y;
    let outY = pull[base + 1] + pull[base + 3] * x + pull[base + 5] * y;
    for (let i = 0; i < base; i += 2) {
      const dx = x - knots[i];
      const dy = y - knots[i + 1];
      const value = bend(dx * dx + dy * dy);
      outX += pull[i] * value;
      outY += pull[i + 1] * value;
    }
    out[0] = outX;
    out[1] = outY;
  };
}
