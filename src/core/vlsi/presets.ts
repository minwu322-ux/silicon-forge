import type { CircuitNetlist, CircuitNode, CircuitWire, GateKind, PortDef } from '../types';

function makeNode(
  id: string,
  kind: GateKind,
  label: string,
  x: number,
  y: number,
  width: number,
  inputs: Array<[string, string, number]> = [],
  outputs: Array<[string, string, number]> = [],
  value?: string,
  op?: CircuitNode['op'],
): CircuitNode {
  const makePorts = (ports: Array<[string, string, number]>, dir: 'in' | 'out'): PortDef[] =>
    ports.map(([portId, portLabel, portWidth]) => ({
      id: portId,
      label: portLabel,
      dir,
      width: portWidth,
    }));
  const node: CircuitNode = {
    id,
    kind,
    label,
    x,
    y,
    width,
    inputs: makePorts(inputs, 'in'),
    outputs: makePorts(outputs, 'out'),
  };
  if (value !== undefined) node.value = value;
  if (op !== undefined) node.op = op;
  if (kind === 'REG') node.resetValue = '0';
  return node;
}

function wire(
  id: string,
  fromNode: string,
  fromPort: string,
  toNode: string,
  toPort: string,
  width: number,
): CircuitWire {
  return { id, fromNode, fromPort, toNode, toPort, width };
}

const input = (
  id: string,
  label: string,
  x: number,
  y: number,
  width: number,
  value = '0',
): CircuitNode => makeNode(id, 'INPUT', label, x, y, width, [], [['out', 'out', width]], value);

const output = (id: string, label: string, x: number, y: number, width: number): CircuitNode =>
  makeNode(id, 'OUTPUT', label, x, y, width, [['in', 'in', width]], []);

const constant = (
  id: string,
  label: string,
  x: number,
  y: number,
  width: number,
  value: string,
): CircuitNode => makeNode(id, 'CONST', label, x, y, width, [], [['out', 'out', width]], value);

const binary = (
  id: string,
  kind: 'ADD' | 'MUL' | 'ALU',
  label: string,
  x: number,
  y: number,
  width: number,
  op?: CircuitNode['op'],
): CircuitNode =>
  makeNode(
    id,
    kind,
    label,
    x,
    y,
    width,
    [
      ['a', 'a', width],
      ['b', 'b', width],
    ],
    [['out', 'out', width]],
    undefined,
    op,
  );

const mux = (id: string, label: string, x: number, y: number, width: number): CircuitNode =>
  makeNode(
    id,
    'MUX2',
    label,
    x,
    y,
    width,
    [
      ['in0', 'in0', width],
      ['in1', 'in1', width],
      ['sel', 'sel', 1],
    ],
    [['out', 'out', width]],
  );

const reg = (id: string, label: string, x: number, y: number, width: number): CircuitNode =>
  makeNode(id, 'REG', label, x, y, width, [['d', 'd', width]], [['out', 'out', width]]);

function netlist(
  id: string,
  name: string,
  nameZh: string,
  description: string,
  descriptionZh: string,
  nodes: CircuitNode[],
  wires: CircuitWire[],
): CircuitNetlist {
  return {
    id,
    name,
    nameZh,
    description,
    descriptionZh,
    nodes,
    wires,
    watchedWires: wires.map((item) => item.id),
  };
}

const aluNodes = [
  input('a', 'A', 80, 120, 4, '5'),
  input('b', 'B', 80, 300, 4, '3'),
  input('sel', 'Sel', 260, 420, 1, '0'),
  mux('select', 'Operand Select', 300, 180, 4),
  binary('alu', 'ALU', 'ALU', 500, 200, 4, 'ADD'),
  reg('result', 'Result REG', 700, 200, 4),
  output('y', 'Y', 880, 200, 4),
];

const macNodes = [
  input('x', 'X', 80, 120, 8, '3'),
  input('w', 'W', 80, 300, 8, '4'),
  input('sel', 'Sel', 80, 440, 1, '0'),
  reg('xreg', 'X REG', 260, 120, 8),
  reg('wreg', 'W REG', 260, 300, 8),
  binary('mul', 'MUL', 'MUL', 440, 200, 8),
  mux('feedback', 'Feedback MUX', 620, 200, 8),
  reg('acc', 'ACC REG', 800, 200, 8),
  output('out', 'MAC OUT', 940, 200, 8),
];

const firNodes = [
  input('x', 'X', 80, 260, 8, '1'),
  reg('d0', 'Delay 0', 240, 100, 8),
  reg('d1', 'Delay 1', 240, 220, 8),
  reg('d2', 'Delay 2', 240, 340, 8),
  reg('d3', 'Delay 3', 240, 440, 8),
  constant('c0', 'C0', 400, 80, 8, '1'),
  constant('c1', 'C1', 400, 180, 8, '2'),
  constant('c2', 'C2', 400, 300, 8, '3'),
  constant('c3', 'C3', 400, 420, 8, '4'),
  binary('m0', 'MUL', 'Tap 0 MUL', 560, 80, 8),
  binary('m1', 'MUL', 'Tap 1 MUL', 560, 180, 8),
  binary('m2', 'MUL', 'Tap 2 MUL', 560, 300, 8),
  binary('m3', 'MUL', 'Tap 3 MUL', 560, 420, 8),
  binary('s0', 'ADD', 'Sum 0', 740, 140, 8),
  binary('s1', 'ADD', 'Sum 1', 740, 340, 8),
  binary('s2', 'ADD', 'Sum 2', 860, 240, 8),
  output('y', 'Y', 960, 240, 8),
];

const counterNodes = [
  input('reset', 'Reset', 80, 300, 1),
  reg('count', 'Counter REG', 260, 200, 8),
  constant('one', 'One', 260, 400, 8, '1'),
  binary('increment', 'ADD', 'Increment', 440, 200, 8),
  mux('resetmux', 'Reset MUX', 640, 200, 8),
  constant('zero', 'Zero', 440, 400, 8, '0'),
  output('countout', 'Count', 840, 200, 8),
];

const csaNodes = [
  input('a', 'A', 80, 120, 8),
  input('b', 'B', 80, 260, 8),
  input('cin', 'Cin', 80, 420, 1),
  constant('zero', 'Zero', 260, 100, 8, '0'),
  constant('one', 'One', 260, 380, 8, '1'),
  binary('add0', 'ADD', 'Adder Cin=0', 460, 120, 8, 'ADD'),
  binary('add1', 'ADD', 'Adder Cin=1', 460, 320, 8, 'ADD'),
  mux('select', 'Carry Select', 700, 220, 8),
  output('sum', 'Sum', 900, 220, 8),
];

export const SCHEMATIC_PRESETS: CircuitNetlist[] = [
  netlist(
    'alu4',
    '4-bit ALU Datapath',
    '4 位 ALU 数据通路',
    'Selectable operands feed a registered ALU result.',
    '可选操作数进入带寄存器的 ALU 结果通路。',
    aluNodes,
    [
      wire('alu-a', 'a', 'out', 'select', 'in0', 4),
      wire('alu-b', 'b', 'out', 'select', 'in1', 4),
      wire('alu-sel', 'sel', 'out', 'select', 'sel', 1),
      wire('alu-op', 'select', 'out', 'alu', 'a', 4),
      wire('alu-bypass', 'b', 'out', 'alu', 'b', 4),
      wire('alu-reg', 'alu', 'out', 'result', 'd', 4),
      wire('alu-out', 'result', 'out', 'y', 'in', 4),
    ],
  ),
  netlist(
    'mac-pipe',
    'Pipelined MAC Datapath',
    '流水线 MAC 数据通路',
    'Registered operands feed a multiplier and accumulator feedback mux.',
    '寄存器操作数进入乘法器和累加反馈多路选择器。',
    macNodes,
    [
      wire('mac-x', 'x', 'out', 'xreg', 'd', 8),
      wire('mac-w', 'w', 'out', 'wreg', 'd', 8),
      wire('mac-mul-a', 'xreg', 'out', 'mul', 'a', 8),
      wire('mac-mul-b', 'wreg', 'out', 'mul', 'b', 8),
      wire('mac-product', 'mul', 'out', 'feedback', 'in0', 8),
      wire('mac-acc-feedback', 'acc', 'out', 'feedback', 'in1', 8),
      wire('mac-select', 'sel', 'out', 'feedback', 'sel', 1),
      wire('mac-acc-d', 'feedback', 'out', 'acc', 'd', 8),
      wire('mac-out', 'acc', 'out', 'out', 'in', 8),
    ],
  ),
  netlist(
    'fir4',
    '4-Tap Pipelined FIR Filter',
    '4 抽头流水线 FIR 滤波器',
    'Four delayed samples are multiplied by coefficients and reduced by an add tree.',
    '四个延迟样本乘以系数后通过加法树求和。',
    firNodes,
    [
      wire('fir-in', 'x', 'out', 'd0', 'd', 8),
      wire('fir-d0', 'd0', 'out', 'd1', 'd', 8),
      wire('fir-d1', 'd1', 'out', 'd2', 'd', 8),
      wire('fir-d2', 'd2', 'out', 'd3', 'd', 8),
      wire('fir-x0', 'x', 'out', 'm0', 'a', 8),
      wire('fir-x1', 'd0', 'out', 'm1', 'a', 8),
      wire('fir-x2', 'd1', 'out', 'm2', 'a', 8),
      wire('fir-x3', 'd2', 'out', 'm3', 'a', 8),
      wire('fir-c0', 'c0', 'out', 'm0', 'b', 8),
      wire('fir-c1', 'c1', 'out', 'm1', 'b', 8),
      wire('fir-c2', 'c2', 'out', 'm2', 'b', 8),
      wire('fir-c3', 'c3', 'out', 'm3', 'b', 8),
      wire('fir-s0a', 'm0', 'out', 's0', 'a', 8),
      wire('fir-s0b', 'm1', 'out', 's0', 'b', 8),
      wire('fir-s1a', 'm2', 'out', 's1', 'a', 8),
      wire('fir-s1b', 'm3', 'out', 's1', 'b', 8),
      wire('fir-s2a', 's0', 'out', 's2', 'a', 8),
      wire('fir-s2b', 's1', 'out', 's2', 'b', 8),
      wire('fir-out', 's2', 'out', 'y', 'in', 8),
    ],
  ),
  netlist(
    'counter8',
    '8-bit Counter & Reset FSM',
    '8 位计数器与复位状态机',
    'A registered counter increments or synchronously resets to zero.',
    '带寄存器的计数器可递增或同步清零。',
    counterNodes,
    [
      wire('counter-q', 'count', 'out', 'increment', 'a', 8),
      wire('counter-one', 'one', 'out', 'increment', 'b', 8),
      wire('counter-inc', 'increment', 'out', 'resetmux', 'in0', 8),
      wire('counter-zero', 'zero', 'out', 'resetmux', 'in1', 8),
      wire('counter-reset', 'reset', 'out', 'resetmux', 'sel', 1),
      wire('counter-d', 'resetmux', 'out', 'count', 'd', 8),
      wire('counter-out', 'count', 'out', 'countout', 'in', 8),
    ],
  ),
  netlist(
    'csa8',
    '8-bit Carry-Select Adder Block',
    '8 位进位选择加法器模块',
    'Parallel candidate sums are selected by the carry-in.',
    '并行计算的候选和由输入进位选择。',
    csaNodes,
    [
      wire('csa-a0', 'a', 'out', 'add0', 'a', 8),
      wire('csa-b0', 'b', 'out', 'add0', 'b', 8),
      wire('csa-a1', 'a', 'out', 'add1', 'a', 8),
      wire('csa-b1', 'b', 'out', 'add1', 'b', 8),
      wire('csa-sum0', 'add0', 'out', 'select', 'in0', 8),
      wire('csa-sum1', 'add1', 'out', 'select', 'in1', 8),
      wire('csa-cin', 'cin', 'out', 'select', 'sel', 1),
      wire('csa-out', 'select', 'out', 'sum', 'in', 8),
    ],
  ),
];
