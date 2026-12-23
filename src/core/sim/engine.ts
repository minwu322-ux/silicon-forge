import {
  CircuitNetlist,
  CircuitNode,
  CircuitWire,
  Radix,
  SimState,
  TimingNodeInfo,
  TimingReport,
  WaveformSample,
} from '../types';

const nonGateKinds = new Set<CircuitNode['kind']>(['INPUT', 'OUTPUT', 'CONST']);
const gateDelays: Record<CircuitNode['kind'], number> = {
  INPUT: 0,
  OUTPUT: 1,
  CONST: 0,
  AND: 12,
  OR: 12,
  XOR: 18,
  NAND: 10,
  NOR: 10,
  NOT: 8,
  MUX2: 20,
  ADD: 24,
  SUB: 26,
  MUL: 45,
  ALU: 32,
  REG: 5,
  RAM: 35,
  SPLITTER: 2,
  PROBE: 1,
};

function widthMask(width: number): bigint {
  if (width <= 0) {
    return 0n;
  }
  return (1n << BigInt(width)) - 1n;
}

export function maskWidth(val: bigint, width: number): bigint {
  return val & widthMask(width);
}

export function parseHexOrDec(str: string, width: number): bigint {
  const text = str.trim().toLowerCase();
  if (text.length === 0) {
    return 0n;
  }
  let value = 0n;
  try {
    if (text.startsWith('0x')) {
      value = BigInt(text);
    } else if (/^[0-9a-f]+$/.test(text) && /[a-f]/.test(text)) {
      value = BigInt(`0x${text}`);
    } else {
      value = BigInt(text);
    }
  } catch {
    value = 0n;
  }
  return maskWidth(value, width);
}

export function toHex(val: bigint, width: number): string {
  const digits = Math.max(1, Math.ceil(Math.max(0, width) / 4));
  const value = maskWidth(val, width).toString(16);
  return value.padStart(digits, '0');
}

export function formatBusValue(hex: string, width: number, radix: Radix): string {
  const value = parseHexOrDec(hex, width);
  if (radix === 'hex') {
    return `0x${toHex(value, width)}`;
  }
  if (radix === 'dec') {
    return value.toString(10);
  }
  if (radix === 'signed') {
    const signBit = width > 0 ? 1n << BigInt(width - 1) : 0n;
    const signed = width > 0 && (value & signBit) !== 0n
      ? value - (1n << BigInt(width))
      : value;
    return signed.toString(10);
  }
  const bits = maskWidth(value, width).toString(2).padStart(Math.max(1, width), '0');
  const groups: string[] = [];
  for (let end = bits.length; end > 0; end -= 4) {
    groups.unshift(bits.slice(Math.max(0, end - 4), end));
  }
  return groups.join(' ');
}

function firstOutput(node: CircuitNode): string {
  return node.outputs.length > 0 ? node.outputs[0].id : 'out';
}

function portWidth(node: CircuitNode, portId: string, fallback: number): number {
  const input = node.inputs.find((port) => port.id === portId);
  if (input !== undefined) {
    return input.width;
  }
  const output = node.outputs.find((port) => port.id === portId);
  return output === undefined ? fallback : output.width;
}

function inputValue(
  node: CircuitNode,
  portId: string,
  incoming: Map<string, CircuitWire>,
  wireValues: Record<string, string>,
  fallbackWidth: number,
): bigint {
  const wire = incoming.get(`${node.id}:${portId}`);
  if (wire === undefined) {
    return 0n;
  }
  return parseHexOrDec(wireValues[wire.id] ?? '0', portWidth(node, portId, fallbackWidth));
}

function outputWidth(node: CircuitNode): number {
  return node.outputs.length > 0 ? node.outputs[0].width : node.width;
}

function nodeInputs(
  node: CircuitNode,
  incoming: Map<string, CircuitWire>,
  wireValues: Record<string, string>,
): bigint[] {
  return node.inputs.map((port) => inputValue(node, port.id, incoming, wireValues, node.width));
}

function evaluateNode(
  node: CircuitNode,
  values: bigint[],
  previous: SimState,
): bigint {
  const width = outputWidth(node);
  const mask = widthMask(width);
  const a = values[0] ?? 0n;
  const b = values[1] ?? 0n;
  let result = 0n;

  switch (node.kind) {
    case 'INPUT':
    case 'CONST':
      result = parseHexOrDec(node.value ?? '0', width);
      break;
    case 'REG':
      result = parseHexOrDec(
        previous.nodeStates[node.id] ?? node.resetValue ?? node.value ?? '0',
        width,
      );
      break;
    case 'OUTPUT':
    case 'PROBE':
    case 'SPLITTER':
      result = a;
      break;
    case 'AND':
      result = a & b;
      break;
    case 'OR':
      result = a | b;
      break;
    case 'XOR':
      result = a ^ b;
      break;
    case 'NAND':
      result = ~(a & b);
      break;
    case 'NOR':
      result = ~(a | b);
      break;
    case 'NOT':
      result = ~a;
      break;
    case 'MUX2': {
      const select = values[2] ?? values[0] ?? 0n;
      result = select !== 0n ? (values[1] ?? 0n) : (values[0] ?? 0n);
      break;
    }
    case 'ADD':
      result = a + b;
      break;
    case 'SUB':
      result = a - b;
      break;
    case 'MUL':
      result = a * b;
      break;
    case 'ALU': {
      switch (node.op ?? 'ADD') {
        case 'AND':
          result = a & b;
          break;
        case 'OR':
          result = a | b;
          break;
        case 'XOR':
          result = a ^ b;
          break;
        case 'SUB':
          result = a - b;
          break;
        default:
          result = a + b;
          break;
      }
      break;
    }
    case 'RAM': {
      const address = Number(a & 15n);
      const state = previous.nodeStates[node.id] ?? '0';
      const memory = state.split(',');
      result = parseHexOrDec(memory[address] ?? '0', width);
      break;
    }
    default:
      result = 0n;
      break;
  }
  return result & mask;
}

function makeTiming(
  netlist: CircuitNetlist,
  order: CircuitNode[],
  incoming: Map<string, CircuitWire>,
  wireValues: Record<string, string>,
  previous: SimState,
): TimingReport {
  const fanout = new Map<string, number>();
  for (const wire of netlist.wires) {
    fanout.set(wire.fromNode, (fanout.get(wire.fromNode) ?? 0) + 1);
  }

  const timing: Record<string, TimingNodeInfo> = {};
  const predecessor = new Map<string, { nodeId: string; wireId: string }>();
  for (const node of order) {
    let inputArrival = 0;
    for (const port of node.inputs) {
      const wire = incoming.get(`${node.id}:${port.id}`);
      if (wire !== undefined) {
        const source = timing[wire.fromNode];
        if (source !== undefined && source.arrivalPs > inputArrival) {
          inputArrival = source.arrivalPs;
          predecessor.set(node.id, { nodeId: wire.fromNode, wireId: wire.id });
        }
      }
    }
    const scale = Math.max(1, node.width) * Math.max(1, fanout.get(node.id) ?? 0);
    const delay = gateDelays[node.kind] * scale;
    timing[node.id] = {
      nodeId: node.id,
      arrivalPs: inputArrival + delay,
      gateDelayPs: delay,
      fanout: fanout.get(node.id) ?? 0,
    };
  }

  let endpoint = '';
  let maxDelayPs = 0;
  for (const node of order) {
    const entry = timing[node.id];
    if (entry !== undefined && entry.arrivalPs >= maxDelayPs) {
      maxDelayPs = entry.arrivalPs;
      endpoint = node.id;
    }
  }

  const criticalPathNodeIds: string[] = [];
  const criticalPathWireIds: string[] = [];
  const seen = new Set<string>();
  let current = endpoint;
  while (current !== '' && !seen.has(current)) {
    seen.add(current);
    criticalPathNodeIds.unshift(current);
    const prior = predecessor.get(current);
    if (prior === undefined) {
      break;
    }
    criticalPathWireIds.unshift(prior.wireId);
    current = prior.nodeId;
  }

  let dynamicToggleCount = 0;
  for (const wire of netlist.wires) {
    if ((previous.wireValues[wire.id] ?? '0') !== (wireValues[wire.id] ?? '0')) {
      dynamicToggleCount += 1;
    }
  }
  let gateCount = 0;
  let approxTransistors = 0;
  for (const node of netlist.nodes) {
    if (!nonGateKinds.has(node.kind)) {
      gateCount += 1;
      approxTransistors += Math.max(1, node.width) * (
        node.kind === 'NOT' ? 2 : node.kind === 'XOR' ? 12 : 6
      );
    }
  }
  return {
    criticalPathNodeIds,
    criticalPathWireIds,
    maxDelayPs,
    gateCount,
    approxTransistors,
    dynamicToggleCount,
    nodeTiming: timing,
  };
}

export function evaluateCombinational(netlist: CircuitNetlist, prev: SimState): SimState {
  const incoming = new Map<string, CircuitWire>();
  const dependencies = new Map<string, Set<string>>();
  const dependents = new Map<string, Set<string>>();
  for (const node of netlist.nodes) {
    dependencies.set(node.id, new Set<string>());
    dependents.set(node.id, new Set<string>());
  }
  const nodeById = new Map(netlist.nodes.map((n) => [n.id, n]));
  for (const wire of netlist.wires) {
    incoming.set(`${wire.toNode}:${wire.toPort}`, wire);
    const targetNode = nodeById.get(wire.toNode);
    if (targetNode?.kind !== 'REG') {
      dependencies.get(wire.toNode)?.add(wire.fromNode);
    }
    dependents.get(wire.fromNode)?.add(wire.toNode);
  }

  const ready: CircuitNode[] = netlist.nodes.filter(
    (node) => (dependencies.get(node.id)?.size ?? 0) === 0,
  );
  const processed = new Set<string>();
  const wireValues: Record<string, string> = {};
  const nodeStates: Record<string, string> = { ...prev.nodeStates };
  const outputs = new Map<string, bigint>();
  const order: CircuitNode[] = [];

  while (ready.length > 0) {
    const node = ready.shift();
    if (node === undefined) {
      break;
    }
    processed.add(node.id);
    order.push(node);
    const values = nodeInputs(node, incoming, wireValues);
    const value = evaluateNode(node, values, prev);
    outputs.set(`${node.id}:${firstOutput(node)}`, value);
    nodeStates[node.id] = toHex(value, outputWidth(node));
    for (const wire of netlist.wires.filter((item) => item.fromNode === node.id)) {
      const source = outputs.get(`${node.id}:${wire.fromPort}`) ?? value;
      wireValues[wire.id] = toHex(source, wire.width);
      const targetDeps = dependencies.get(wire.toNode);
      if (targetDeps !== undefined) {
        targetDeps.delete(node.id);
        if (targetDeps.size === 0 && !processed.has(wire.toNode)) {
          const target = netlist.nodes.find((item) => item.id === wire.toNode);
          if (target !== undefined && !ready.some((item) => item.id === target.id)) {
            ready.push(target);
          }
        }
      }
    }
  }

  const warnings = [...prev.warnings];
  if (processed.size !== netlist.nodes.length) {
    const cyclic = netlist.nodes
      .filter((node) => !processed.has(node.id))
      .map((node) => node.id)
      .join(', ');
    warnings.push(`Combinational loop detected involving nodes: ${cyclic}`);
    for (const node of netlist.nodes) {
      if (!processed.has(node.id)) {
        order.push(node);
        const value = evaluateNode(node, nodeInputs(node, incoming, wireValues), prev);
        nodeStates[node.id] = toHex(value, outputWidth(node));
        for (const wire of netlist.wires.filter((item) => item.fromNode === node.id)) {
          wireValues[wire.id] = toHex(value, wire.width);
        }
      }
    }
  }

  return {
    cycle: prev.cycle,
    wireValues,
    nodeStates,
    timing: makeTiming(netlist, order, incoming, wireValues, prev),
    warnings,
  };
}

export function createInitialSimState(netlist: CircuitNetlist): SimState {
  const state: SimState = {
    cycle: 0,
    wireValues: {},
    nodeStates: {},
    timing: {
      criticalPathNodeIds: [],
      criticalPathWireIds: [],
      maxDelayPs: 0,
      gateCount: 0,
      approxTransistors: 0,
      dynamicToggleCount: 0,
      nodeTiming: {},
    },
    warnings: [],
  };
  for (const node of netlist.nodes) {
    state.nodeStates[node.id] = node.resetValue ?? node.value ?? '0';
  }
  return evaluateCombinational(netlist, state);
}

export function resetSim(netlist: CircuitNetlist): SimState {
  return createInitialSimState(netlist);
}

export function stepClock(netlist: CircuitNetlist, prev: SimState): SimState {
  const incoming = new Map<string, CircuitWire>();
  for (const wire of netlist.wires) {
    incoming.set(`${wire.toNode}:${wire.toPort}`, wire);
  }
  const nextStates: Record<string, string> = { ...prev.nodeStates };
  for (const node of netlist.nodes) {
    if (node.kind !== 'REG') {
      continue;
    }
    const dPort = node.inputs.find((port) => /^(d|data|in)/i.test(port.id));
    const selected = dPort ?? node.inputs[0];
    if (selected !== undefined) {
      const wire = incoming.get(`${node.id}:${selected.id}`);
      if (wire !== undefined) {
        nextStates[node.id] = prev.wireValues[wire.id] ?? '0';
      }
    }
  }
  const next: SimState = {
    ...prev,
    cycle: prev.cycle + 1,
    nodeStates: nextStates,
    warnings: [...prev.warnings],
  };
  return evaluateCombinational(netlist, next);
}

export function createSample(netlist: CircuitNetlist, state: SimState): WaveformSample {
  const values: Record<string, { raw: string; width: number }> = {};
  for (const wire of netlist.wires) {
    values[wire.id] = {
      raw: state.wireValues[wire.id] ?? '0',
      width: wire.width,
    };
  }
  return { cycle: state.cycle, values };
}
