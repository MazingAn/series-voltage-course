// Linear resistive circuit, driven by one Thévenin source. Use the source's
// negative terminal as the reference. Other disconnected islands float.
export function dcReachable(edges, start) {
  const reached = new Set([start]);
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const edge of edges) {
      const next = edge.a === queue[cursor] ? edge.b : edge.b === queue[cursor] ? edge.a : -1;
      if (next >= 0 && !reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  return reached;
}

function solveLinear(matrix, rhs) {
  const size = matrix.length;
  const rows = matrix.map((row, index) => [...row, rhs[index]]);
  for (let column = 0; column < size; column++) {
    let pivot = column;
    for (let row = column + 1; row < size; row++) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    const divisor = rows[pivot][column];
    if (divisor === 0 || !Number.isFinite(divisor)) throw Error('Singular active network');
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    for (let j = column; j <= size; j++) rows[column][j] /= divisor;
    for (let row = 0; row < size; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let j = column; j <= size; j++) rows[row][j] -= factor * rows[column][j];
    }
  }
  return rows.map(row => row[size]);
}

export function solveDc(nodeCount, source, branches) {
  const validNode = id => Number.isInteger(id) && id >= 0 && id < nodeCount;
  const validResistance = ohms => Number.isFinite(ohms) && ohms > 0;
  if (!Number.isInteger(nodeCount) || nodeCount < 2 ||
      !validNode(source.minus) || !validNode(source.plus) || source.minus === source.plus ||
      !Number.isFinite(source.emf) || !validResistance(source.resistance)) throw Error('Invalid DC source');
  const branchIds = new Set(['__sourceInternal']);
  for (const branch of branches) {
    if (!validNode(branch.a) || !validNode(branch.b) || branch.a === branch.b || !validResistance(branch.resistance)) {
      throw Error('Invalid DC branch');
    }
    if (!branch.id || branchIds.has(branch.id)) throw Error('Invalid branch IDs');
    branchIds.add(branch.id);
  }

  const internal = { a: source.minus, b: source.plus, resistance: source.resistance };
  const edges = [internal, ...branches];
  const reached = dcReachable(edges, source.minus);
  const nodes = [...reached].filter(node => node !== source.minus);
  const indices = new Map(nodes.map((node, i) => [node, i]));
  const matrix = nodes.map(() => nodes.map(() => 0));
  const rhs = nodes.map(node => node === source.plus ? source.emf / source.resistance : 0);
  for (const edge of edges) {
    const conductance = 1 / edge.resistance;
    const i = indices.get(edge.a), j = indices.get(edge.b);
    if (i !== undefined) matrix[i][i] += conductance;
    if (j !== undefined) matrix[j][j] += conductance;
    if (i !== undefined && j !== undefined) {
      matrix[i][j] -= conductance;
      matrix[j][i] -= conductance;
    }
  }
  const solution = solveLinear(matrix, rhs);
  const voltage = Array(nodeCount).fill(null);
  voltage[source.minus] = 0;
  nodes.forEach((node, index) => { voltage[node] = solution[index]; });
  const measured = branches.map(branch => {
    const a = voltage[branch.a], b = voltage[branch.b];
    return { ...branch, current: a === null || b === null ? 0 : (a - b) / branch.resistance };
  });
  const sourceCurrent = (source.emf - voltage[source.plus]) / source.resistance;
  const sourcePower = source.emf * sourceCurrent;
  const internalPower = sourceCurrent ** 2 * source.resistance;
  const externalPower = measured.reduce((power, branch) => power + branch.current ** 2 * branch.resistance, 0);
  return { voltage, branches: measured, sourceCurrent, sourcePower, internalPower, externalPower,
    powerResidual: sourcePower - internalPower - externalPower };
}
