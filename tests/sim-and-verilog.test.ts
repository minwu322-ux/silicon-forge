import { describe, expect, it } from 'vitest';
import type { CircuitNetlist, CircuitNode, SimState } from '../src/core/types';
import {
  createInitialSimState,
  evaluateCombinational,
  formatBusValue,
  maskWidth,
  parseHexOrDec,
  resetSim,
  stepClock,
  toHex,
} from '../src/core/sim/engine';
import { exportVcd } from '../src/core/sim/vcd';
import { SCHEMATIC_PRESETS } from '../src/core/vlsi/presets';
import {
  generateMultiplierVerilog,
  generateNetlistVerilog,
  generatePrefixAdderVerilog,
  generateSystolicVerilog,
} from '../src/core/verilog/codegen';

function inputNode(id: string, value: string, width = 4): CircuitNode {
  return {
    id,
    kind: 'INPUT',
    label: id,
    x: 0,
    y: 0,
    width,
    inputs: [],
    outputs: [{ id: 'out', label: 'out', dir: 'out', width }],
    value,
  };
}

function outputNode(id: string, width = 4): CircuitNode {
  return {
    id,
    kind: 'OUTPUT',
    label: id,
    x: 0,
    y: 0,
    width,
    inputs: [{ id: 'in', label: 'in', dir: 'in', width }],
    outputs: [],
  };
}

function aluNetlist(op: NonNullable<CircuitNode['op']>): CircuitNetlist {
  const nodes: CircuitNode[] = [
    inputNode('a', '6'),
    inputNode('b', '3'),
    {
      id: 'alu',
      kind: 'ALU',
      label: 'ALU',
      x: 0,
      y: 0,
      width: 4,
      inputs: [
        { id: 'a', label: 'a', dir: 'in', width: 4 },
        { id: 'b', label: 'b', dir: 'in', width: 4 },
      ],
      outputs: [{ id: 'out', label: 'out', dir: 'out', width: 4 }],
      op,
    },
    outputNode('y'),
  ];
  return {
    id: `alu-${op.toLowerCase()}`,
    name: `ALU ${op}`,
    nameZh: '',
    description: '',
    descriptionZh: '',
    nodes,
    wires: [
      { id: 'a-alu', fromNode: 'a', fromPort: 'out', toNode: 'alu', toPort: 'a', width: 4 },
      { id: 'b-alu', fromNode: 'b', fromPort: 'out', toNode: 'alu', toPort: 'b', width: 4 },
      { id: 'alu-y', fromNode: 'alu', fromPort: 'out', toNode: 'y', toPort: 'in', width: 4 },
    ],
    watchedWires: [],
  };
}

function outputValue(state: SimState, nodeId: string): string {
  return state.nodeStates[nodeId] ?? '';
}

describe('simulation and Verilog', () => {
  describe('schematic presets', () => {
    it('has valid wire references and simulates every preset for six clean cycles', () => {
      for (const preset of SCHEMATIC_PRESETS) {
        const nodes = new Map(preset.nodes.map((node) => [node.id, node]));

        for (const wire of preset.wires) {
          const source = nodes.get(wire.fromNode);
          const target = nodes.get(wire.toNode);
          expect(source, `${preset.id}: missing source ${wire.fromNode}`).toBeDefined();
          expect(target, `${preset.id}: missing target ${wire.toNode}`).toBeDefined();
          expect(source?.outputs.some((port) => port.id === wire.fromPort)).toBe(true);
          expect(target?.inputs.some((port) => port.id === wire.toPort)).toBe(true);
        }

        let state = createInitialSimState(preset);
        expect(state.warnings.some((warning) => warning.includes('Combinational loop'))).toBe(
          false,
        );

        for (let cycle = 0; cycle < 6; cycle += 1) {
          state = stepClock(preset, state);
          expect(state.warnings.some((warning) => warning.includes('Combinational loop'))).toBe(
            false,
          );
        }

        expect(state.timing.criticalPathNodeIds.length).toBeGreaterThan(0);
        expect(state.timing.maxDelayPs).toBeGreaterThan(0);
        expect(state.timing.gateCount).toBeGreaterThan(0);
        expect(state.timing.approxTransistors).toBeGreaterThan(0);
      }
    });
  });

  describe('functional simulation', () => {
    it('evaluates ALU ADD, SUB, AND, OR, and XOR operations', () => {
      const expected: Record<NonNullable<CircuitNode['op']>, string> = {
        ADD: '9',
        SUB: '3',
        AND: '2',
        OR: '7',
        XOR: '5',
      };

      for (const op of ['ADD', 'SUB', 'AND', 'OR', 'XOR'] as const) {
        const state = createInitialSimState(aluNetlist(op));
        expect(outputValue(state, 'y')).toBe(expected[op]);
      }
    });

    it('increments the counter, wraps at its width, and synchronously resets', () => {
      const counter = SCHEMATIC_PRESETS.find((preset) => preset.id === 'counter8');
      expect(counter).toBeDefined();
      if (counter === undefined) return;

      let state = resetSim(counter);
      const countWire = 'counter-out';
      expect(state.wireValues[countWire]).toBe('00');

      for (let count = 1; count <= 3; count += 1) {
        state = stepClock(counter, state);
        expect(state.wireValues[countWire]).toBe(count.toString(16).padStart(2, '0'));
      }

      const countNode = counter.nodes.find((node) => node.id === 'count');
      expect(countNode).toBeDefined();
      if (countNode === undefined) return;
      state = evaluateCombinational(counter, {
        ...state,
        nodeStates: { ...state.nodeStates, count: 'ff' },
      });
      state = stepClock(counter, state);
      expect(state.wireValues[countWire]).toBe('00');

      const resetCounter = {
        ...counter,
        nodes: counter.nodes.map((node) => (node.id === 'reset' ? { ...node, value: '1' } : node)),
      };
      state = evaluateCombinational(resetCounter, state);
      state = stepClock(resetCounter, state);
      expect(state.wireValues[countWire]).toBe('00');
    });

    it('shows the FIR output changing as delayed samples shift through its pipeline', () => {
      const fir = SCHEMATIC_PRESETS.find((preset) => preset.id === 'fir4');
      expect(fir).toBeDefined();
      if (fir === undefined) return;

      let state = createInitialSimState(fir);
      const observed = [state.wireValues['fir-out']];

      for (let cycle = 0; cycle < 3; cycle += 1) {
        state = stepClock(fir, state);
        observed.push(state.wireValues['fir-out']);
      }

      expect(observed).toEqual(['01', '03', '06', '0a']);
    });
  });

  describe('bus formatting and numeric helpers', () => {
    it('formats values in each supported radix', () => {
      expect(formatBusValue('ff', 8, 'hex')).toBe('0xff');
      expect(formatBusValue('ff', 8, 'dec')).toBe('255');
      expect(formatBusValue('ff', 8, 'signed')).toBe('-1');
      expect(formatBusValue('a5', 8, 'bin')).toBe('1010 0101');
      expect(formatBusValue('0x1f', 5, 'bin')).toBe('1 1111');
    });

    it('parses, masks, and renders edge-case widths and values', () => {
      expect(maskWidth(0x1ffn, 8)).toBe(0xffn);
      expect(maskWidth(12n, 0)).toBe(0n);
      expect(parseHexOrDec('0Xff', 8)).toBe(255n);
      expect(parseHexOrDec('ff', 8)).toBe(255n);
      expect(parseHexOrDec('invalid', 8)).toBe(0n);
      expect(parseHexOrDec('  ', 8)).toBe(0n);
      expect(toHex(0x123n, 8)).toBe('23');
      expect(toHex(15n, 0)).toBe('0');
    });
  });

  describe('VCD export', () => {
    it('emits the required header, declarations, and cycle value transitions', () => {
      const vcd = exportVcd(
        [
          { cycle: 0, values: { bit: { raw: '0', width: 1 }, bus: { raw: '0', width: 4 } } },
          { cycle: 1, values: { bit: { raw: '1', width: 1 }, bus: { raw: 'a', width: 4 } } },
        ],
        [
          { id: 'bit', name: 'flag', width: 1 },
          { id: 'bus', name: 'data', width: 4 },
        ],
      );

      expect(vcd).toContain('$timescale 1ns $end');
      expect(vcd).toContain('$scope module top $end');
      expect(vcd).toContain('$var wire 1');
      expect(vcd).toContain('$var wire 4');
      expect(vcd).toContain('$enddefinitions $end');
      expect(vcd).toContain('$dumpvars');
      expect(vcd).toContain('#0');
      expect(vcd).toContain('#1');
      expect(vcd).toContain('1!');
      expect(vcd).toContain('b1010 "');
    });
  });

  describe('Verilog generation', () => {
    function expectValidBundle(bundle: { rtl: string; testbench: string }): void {
      const combined = `${bundle.rtl}\n${bundle.testbench}`;
      const moduleCount = combined.match(/\bmodule\b/g)?.length ?? 0;
      const endmoduleCount = combined.match(/\bendmodule\b/g)?.length ?? 0;

      expect(moduleCount).toBeGreaterThan(0);
      expect(endmoduleCount).toBe(moduleCount);
      expect(bundle.testbench).toContain('$dumpfile');
      expect(bundle.testbench).toContain('$display("PASS")');
      expect(combined).not.toMatch(/\b(?:undefined|NaN)\b/);
    }

    it('generates valid Verilog for all five schematic presets', () => {
      for (const preset of SCHEMATIC_PRESETS) {
        expectValidBundle(generateNetlistVerilog(preset));
      }
    });

    it('generates valid prefix-adder, multiplier, and systolic bundles', () => {
      for (const arch of [
        'ripple',
        'kogge-stone',
        'brent-kung',
        'sklansky',
        'han-carlson',
      ] as const) {
        expectValidBundle(generatePrefixAdderVerilog(arch, 8));
      }

      for (const arch of ['array', 'booth4-wallace', 'booth4-dadda'] as const) {
        expectValidBundle(generateMultiplierVerilog(arch, 8));
      }

      for (const dataflow of ['weight-stationary', 'output-stationary'] as const) {
        expectValidBundle(generateSystolicVerilog(2, dataflow));
      }
    });
  });
});
