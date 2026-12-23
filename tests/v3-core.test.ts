import { describe, expect, it } from 'vitest';
import { parseVerilog } from '../src/core/verilog/parser';
import { routeMesh, simulateNoc } from '../src/core/vlsi/nocMesh';
import { simulateTomasulo } from '../src/core/vlsi/tomasulo';
describe('structural Verilog import', () => {
  it('maps ports and simple assignment into graph', () => {
    const result = parseVerilog('module demo(a,y); input a; output y; assign y = ~a; endmodule');
    expect(result.errors).toEqual([]);
    expect(result.netlist.nodes.map((n) => n.kind)).toEqual(['INPUT', 'OUTPUT', 'NOT']);
    expect(result.netlist.wires).toHaveLength(2);
  });
  it('rejects malformed modules safely', () =>
    expect(parseVerilog('module x(').errors.length).toBeGreaterThan(0));
});
describe('4x4 XY/YX NoC', () => {
  it('routes endpoints with deterministic shortest paths', () => {
    expect(routeMesh(0, 15, 'XY')).toEqual([0, 1, 2, 3, 7, 11, 15]);
    expect(routeMesh(0, 15, 'YX')).toEqual([0, 4, 8, 12, 13, 14, 15]);
    expect(() => routeMesh(16, 0, 'XY')).toThrow();
  });
  it('produces deterministic bounded snapshot stream', () =>
    expect(simulateNoc({ order: 'XY', injectionRate: 0.4, seed: 7 }, 20)).toEqual(
      simulateNoc({ order: 'XY', injectionRate: 0.4, seed: 7 }, 20),
    ));
});
describe('Tomasulo', () => {
  it('renames dependencies, broadcasts and retires in order', () => {
    const result = simulateTomasulo([
      { op: 'LOAD', destination: 'a', left: 5 },
      { op: 'MUL', destination: 'b', left: 'a', right: 3 },
      { op: 'ADD', destination: 'c', left: 'b', right: 1 },
    ]);
    const last = result.at(-1)!;
    expect(last.registers).toEqual({ a: 5, b: 15, c: 16 });
    expect(last.retired).toBe(3);
  });
  it('validates bounds', () => expect(() => simulateTomasulo([], -1)).toThrow());
});
