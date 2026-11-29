import { solveDc } from '../components/dc-network/index.js';

const nodes = new Set(['A', 'B', 'C']);

export function meterVoltage({ r1, r2, closed, red, black, supply = 3, openPart = null }) {
  if (![r1, r2, supply].every(Number.isFinite) || r1 <= 0 || r2 <= 0 || supply <= 0) {
    throw new RangeError('电阻和稳压源电压须为有限正数');
  }
  if (!nodes.has(red) || !nodes.has(black)) return null;
  if (red === black) return 0;
  if (openPart) {
    if (openPart!=='甲' && openPart!=='乙') throw new RangeError('断路元件须为甲或乙');
    // No current through the intact resistor: its two ends are equipotential.
    const onPositiveSide = node => node==='A' || (node==='B' && openPart==='乙');
    const spansGap = Number(onPositiveSide(red)) - Number(onPositiveSide(black));
    if (!spansGap) return 0;
    return closed ? spansGap * supply : null;
  }
  if (!closed) return 0;
  // Looking into B/C, the ideal source in series with resistor 甲 is exactly
  // a Thévenin source with resistance r1. The battery itself has zero resistance.
  // The voltmeter uses the infinite input-resistance limit of a high-impedance probe.
  const { voltage } = solveDc(2, { minus: 0, plus: 1, emf: supply, resistance: r1 },
    [{ a: 1, b: 0, resistance: r2, id: 'resistorB' }]);
  const potential = { A: supply, B: voltage[1], C: 0 };
  return Number((potential[red] - potential[black]).toPrecision(15));
}
