import type { CircuitNetlist, CircuitNode, CircuitWire } from '../types';

export interface VerilogParseResult {
  netlist: CircuitNetlist;
  errors: string[];
}
const sanitize = (value: string): string =>
  value.replace(/[^A-Za-z0-9_$]/g, '_').replace(/^[^A-Za-z_$]/, '_$&');

/** Parse a useful, deliberately structural Verilog-2001 subset (ports, continuous assignments and primitive gates). */
export function parseVerilog(source: string): VerilogParseResult {
  const errors: string[] = [];
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const moduleMatch = /module\s+([A-Za-z_$][\w$]*)\s*\(([\s\S]*?)\)\s*;([\s\S]*?)endmodule/i.exec(
    clean,
  );
  if (!moduleMatch)
    return { netlist: emptyNetlist(), errors: ['Expected one complete module declaration.'] };
  const [, moduleName, portsText, body] = moduleMatch;
  const nodes: CircuitNode[] = [];
  const wires: CircuitWire[] = [];
  const inputs = new Map<string, CircuitNode>();
  const outputs = new Map<string, CircuitNode>();
  const declarations = new Map<string, number>();
  const width = (range: string): number => {
    const found = /\[(\d+)\s*:\s*(\d+)\]/.exec(range);
    return found ? Math.abs(Number(found[1]) - Number(found[2])) + 1 : 1;
  };
  const addPort = (direction: 'input' | 'output' | 'inout', name: string, bits: number): void => {
    if (direction === 'inout') {
      errors.push(`Unsupported inout port: ${name}`);
      return;
    }
    const id = `port_${sanitize(name)}`;
    const node: CircuitNode =
      direction === 'input'
        ? {
            id,
            kind: 'INPUT',
            label: name,
            x: 30,
            y: nodes.length * 90,
            width: bits,
            inputs: [],
            outputs: [{ id: 'out', label: name, dir: 'out', width: bits }],
          }
        : {
            id,
            kind: 'OUTPUT',
            label: name,
            x: 480,
            y: nodes.length * 90,
            width: bits,
            inputs: [{ id: 'in', label: name, dir: 'in', width: bits }],
            outputs: [],
          };
    nodes.push(node);
    (direction === 'input' ? inputs : outputs).set(name, node);
    declarations.set(name, bits);
  };
  const headerPorts = portsText
    .split(',')
    .map((port) => port.trim())
    .filter(Boolean);
  for (const decl of body.matchAll(/\b(input|output|inout)\s*(\[[^\]]+\])?\s*([^;]+);/gi)) {
    for (const name of decl[3]!
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean))
      addPort(decl[1]!.toLowerCase() as 'input' | 'output' | 'inout', name, width(decl[2] ?? ''));
  }
  if (inputs.size + outputs.size === 0 && headerPorts.length > 0)
    errors.push('ANSI-style port list requires direction declarations in module body.');
  for (const decl of body.matchAll(/\b(?:wire|reg|logic)\s*(\[[^\]]+\])?\s*([^;]+);/gi))
    for (const name of decl[2]!
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean))
      declarations.set(name, width(decl[1] ?? ''));
  const signalNode = new Map<string, CircuitNode>();
  for (const [name, node] of inputs) signalNode.set(name, node);
  for (const assign of body.matchAll(/assign\s+([A-Za-z_$][\w$]*)\s*=\s*([^;]+);/g)) {
    const target = assign[1]!;
    const expression = assign[2]!.trim();
    const match =
      /^(?:~\s*)?([A-Za-z_$][\w$]*|\d+'[bhd][\da-fA-F]+)\s*(?:(\&|\||\^|\+|-)\s*([A-Za-z_$][\w$]*|\d+'[bhd][\da-fA-F]+))?$/.exec(
        expression,
      );
    if (!match) {
      errors.push(`Unsupported assignment expression for ${target}: ${expression}`);
      continue;
    }
    const operator = match[2];
    const kind: CircuitNode['kind'] = expression.startsWith('~')
      ? 'NOT'
      : operator === '&'
        ? 'AND'
        : operator === '|'
          ? 'OR'
          : operator === '^'
            ? 'XOR'
            : operator === '+'
              ? 'ADD'
              : operator === '-'
                ? 'SUB'
                : 'SPLITTER';
    const node: CircuitNode = {
      id: `logic_${sanitize(target)}`,
      kind,
      label: target,
      x: 240,
      y: nodes.length * 80,
      width: declarations.get(target) ?? 1,
      inputs: (kind === 'NOT' || kind === 'SPLITTER' ? ['a'] : ['a', 'b']).map((id) => ({
        id,
        label: id,
        dir: 'in',
        width: declarations.get(match[1]!) ?? 1,
      })),
      outputs: [{ id: 'out', label: target, dir: 'out', width: declarations.get(target) ?? 1 }],
    };
    nodes.push(node);
    signalNode.set(target, node);
    for (const [portIndex, signal] of [match[1], ...(match[3] ? [match[3]] : [])].entries()) {
      if (/\d+'/.test(signal!)) continue;
      const from = signalNode.get(signal!);
      if (!from) {
        errors.push(`Undeclared or forward-referenced signal: ${signal}`);
        continue;
      }
      const sourcePort = from.outputs[0];
      if (!sourcePort) continue;
      wires.push({
        id: `wire_${wires.length}`,
        fromNode: from.id,
        fromPort: sourcePort.id,
        toNode: node.id,
        toPort: portIndex === 0 ? 'a' : 'b',
        width: Math.min(sourcePort.width, node.width),
      });
    }
  }
  for (const [name, output] of outputs) {
    const from = signalNode.get(name);
    if (!from) {
      errors.push(`Output ${name} has no supported driver.`);
      continue;
    }
    const sourcePort = from.outputs[0];
    if (sourcePort)
      wires.push({
        id: `wire_${wires.length}`,
        fromNode: from.id,
        fromPort: sourcePort.id,
        toNode: output.id,
        toPort: 'in',
        width: Math.min(sourcePort.width, output.width),
      });
  }
  return {
    netlist: {
      id: `import_${sanitize(moduleName!)}`,
      name: sanitize(moduleName!),
      nameZh: moduleName!,
      description: 'Imported structural Verilog',
      descriptionZh: '导入的结构化 Verilog',
      nodes,
      wires,
      watchedWires: [],
    },
    errors,
  };
}
function emptyNetlist(): CircuitNetlist {
  return {
    id: 'invalid_import',
    name: 'invalid_import',
    nameZh: 'invalid_import',
    description: '',
    descriptionZh: '',
    nodes: [],
    wires: [],
    watchedWires: [],
  };
}
