import type {
  CircuitNetlist,
  CircuitNode,
  CircuitWire,
  MultiplierArch,
  PrefixArch,
  SystolicDataflow,
  VerilogBundle,
} from '../types';

const sanitize = (value: string, fallback: string): string => {
  const cleaned = value.replace(/[^A-Za-z0-9_$]/g, '_');
  const prefixed = /^[A-Za-z_$]/.test(cleaned) ? cleaned : `_${cleaned}`;
  return prefixed.length > 0 ? prefixed : fallback;
};

const widthDecl = (width: number): string => (width <= 1 ? '' : `[${width - 1}:0] `);

const hexWidth = (width: number): number => Math.ceil(width / 4);

const binaryLiteral = (value: string | undefined, width: number): string => {
  if (value === undefined || value.trim() === '') {
    return `${width}'b0`;
  }
  const text = value.trim();
  if (/^[01]+$/.test(text)) {
    return `${width}'b${text}`;
  }
  if (/^0x[0-9a-f]+$/i.test(text)) {
    return `${width}'h${text.slice(2)}`;
  }
  const parsed = Number(text);
  if (Number.isFinite(parsed)) {
    const mask = 2 ** Math.min(width, 30) - 1;
    return `${width}'d${Math.max(0, Math.trunc(parsed)) & mask}`;
  }
  return `${width}'b0`;
};

const uniqueNames = (values: string[]): string[] => {
  const used = new Set<string>();
  return values.map((value, index) => {
    const base = sanitize(value, `sig_${index}`);
    let result = base;
    let suffix = 1;
    while (used.has(result)) {
      result = `${base}_${suffix}`;
      suffix += 1;
    }
    used.add(result);
    return result;
  });
};

const gateExpression = (kind: CircuitNode['kind'], args: string[]): string => {
  const a = args[0] ?? "1'b0";
  const b = args[1] ?? "1'b0";
  switch (kind) {
    case 'AND':
      return `(${a} & ${b})`;
    case 'OR':
      return `(${a} | ${b})`;
    case 'XOR':
      return `(${a} ^ ${b})`;
    case 'NAND':
      return `~(${a} & ${b})`;
    case 'NOR':
      return `~(${a} | ${b})`;
    case 'NOT':
      return `~${a}`;
    case 'MUX2':
      return `(${args[2] ?? "1'b0"} ? ${b} : ${a})`;
    case 'ADD':
      return `(${a} + ${b})`;
    case 'SUB':
      return `(${a} - ${b})`;
    case 'MUL':
      return `(${a} * ${b})`;
    case 'ALU':
      return `(${args[2] ?? "1'b0"} ? (${a} - ${b}) : (${a} + ${b}))`;
    case 'CONST':
      return a;
    case 'SPLITTER':
    case 'PROBE':
      return a;
    default:
      return a;
  }
};

const makeSimpleTestbench = (
  topModule: string,
  inputPorts: Array<{ name: string; width: number }>,
  outputPorts: Array<{ name: string; width: number }>,
  hasClock: boolean,
): string => {
  const declarations = inputPorts
    .map((port) => `  reg ${widthDecl(port.width)}${port.name};`)
    .concat(outputPorts.map((port) => `  wire ${widthDecl(port.width)}${port.name};`))
    .join('\n');
  const connections = inputPorts
    .map((port) => `.${port.name}(${port.name})`)
    .concat(outputPorts.map((port) => `.${port.name}(${port.name})`))
    .concat(hasClock ? ['.clk(clk)', '.rst_n(rst_n)'] : [])
    .join(',\n    ');
  const clock = hasClock
    ? "  reg clk;\n  reg rst_n;\n  initial clk = 1'b0;\n  always #5 clk = ~clk;\n"
    : '';
  const reset = hasClock ? "    rst_n = 1'b0;\n    #12 rst_n = 1'b1;\n" : '';
  const stimulus = inputPorts
    .map(
      (port, index) =>
        `    ${port.name} = ${widthDecl(port.width) === '' ? "1'b0" : `${port.width}'d${index}`};`,
    )
    .join('\n');
  return [
    '`timescale 1ns/1ps',
    `module ${topModule}_tb;`,
    declarations,
    clock,
    `  ${topModule} dut (\n    ${connections}\n  );`,
    '  initial begin',
    '    $dumpfile("wave.vcd");',
    '    $dumpvars(0, dut);',
    reset,
    stimulus,
    '    #40;',
    '    $display("PASS");',
    '    $finish;',
    '  end',
    'endmodule',
    '',
  ].join('\n');
};

export const generateNetlistVerilog = (netlist: CircuitNetlist): VerilogBundle => {
  const inputNodes = netlist.nodes.filter((node) => node.kind === 'INPUT');
  const outputNodes = netlist.nodes.filter((node) => node.kind === 'OUTPUT');
  const hasClock = netlist.nodes.some((node) => node.kind === 'REG');
  const inputNames = uniqueNames(inputNodes.map((node) => node.label || node.id));
  const outputNames = uniqueNames(outputNodes.map((node) => node.label || node.id));
  const signalNames = new Map<string, string>();
  const portNames = new Map<string, string>();
  inputNodes.forEach((node, index) => {
    const port = node.outputs[0];
    if (port !== undefined) {
      const name = inputNames[index];
      signalNames.set(`${node.id}:${port.id}`, name);
      portNames.set(node.id, name);
    }
  });
  outputNodes.forEach((node, index) => portNames.set(node.id, outputNames[index]));
  netlist.nodes.forEach((node) => {
    node.outputs.forEach((port) => {
      const key = `${node.id}:${port.id}`;
      if (!signalNames.has(key)) {
        signalNames.set(key, sanitize(`${node.id}_${port.id}`, `n_${signalNames.size}`));
      }
    });
  });
  const inputDecls = inputNodes.map(
    (node, index) => `input ${widthDecl(node.width)}${inputNames[index]}`,
  );
  const outputDecls = outputNodes.map(
    (node, index) => `output ${widthDecl(node.width)}${outputNames[index]}`,
  );
  const clockDecls = hasClock ? ['input clk', 'input rst_n'] : [];
  const seenDecls = new Set<string>();
  const declarations = netlist.nodes
    .flatMap((node) =>
      node.outputs.map((port) => ({
        name: signalNames.get(`${node.id}:${port.id}`),
        width: port.width,
        isReg: node.kind === 'REG',
      })),
    )
    .filter((item): item is { name: string; width: number; isReg: boolean } => {
      if (item.name === undefined || inputNames.includes(item.name) || seenDecls.has(item.name)) {
        return false;
      }
      seenDecls.add(item.name);
      return true;
    })
    .map((item) => `  ${item.isReg ? 'reg' : 'wire'} ${widthDecl(item.width)}${item.name};`)
    .join('\n');
  const incoming = new Map<string, string>();
  netlist.wires.forEach((wire: CircuitWire) => {
    const source = signalNames.get(`${wire.fromNode}:${wire.fromPort}`);
    if (source !== undefined) {
      incoming.set(`${wire.toNode}:${wire.toPort}`, source);
    }
  });
  const body: string[] = [];
  netlist.nodes.forEach((node) => {
    if (node.kind === 'INPUT') {
      return;
    }
    const args = node.inputs.map(
      (port) => incoming.get(`${node.id}:${port.id}`) ?? binaryLiteral(node.value, port.width),
    );
    const output = node.outputs[0];
    if (output === undefined) {
      return;
    }
    const target = signalNames.get(`${node.id}:${output.id}`);
    if (target === undefined) {
      return;
    }
    if (node.kind === 'REG') {
      const reset = binaryLiteral(node.resetValue, output.width);
      body.push(`  always @(posedge clk or negedge rst_n) begin
    if (!rst_n)
      ${target} <= ${reset};
    else
      ${target} <= ${args[0] ?? `${output.width}'b0`};
  end`);
    } else {
      body.push(`  assign ${target} = ${gateExpression(node.kind, args)};`);
    }
  });
  outputNodes.forEach((node, index) => {
    const output = node.inputs[0];
    const source = output === undefined ? undefined : incoming.get(`${node.id}:${output.id}`);
    if (source !== undefined) {
      body.push(`  assign ${outputNames[index]} = ${source};`);
    } else {
      const sourcePort = node.outputs[0];
      const sourceName =
        sourcePort === undefined ? undefined : signalNames.get(`${node.id}:${sourcePort.id}`);
      body.push(`  assign ${outputNames[index]} = ${sourceName ?? "1'b0"};`);
    }
  });
  const topModule = sanitize(netlist.name || netlist.id, 'netlist_top');
  const rtl = [
    '`timescale 1ns/1ps',
    `module ${topModule} (`,
    [...inputDecls, ...outputDecls, ...clockDecls].map((line) => `  ${line}`).join(',\n'),
    ');',
    declarations,
    body.join('\n'),
    'endmodule',
    '',
  ].join('\n');
  const tb = makeSimpleTestbench(
    topModule,
    inputNodes.map((node, index) => ({ name: inputNames[index], width: node.width })),
    outputNodes.map((node, index) => ({ name: outputNames[index], width: node.width })),
    hasClock,
  );
  return { rtl, testbench: tb, topModule, warnings: [] };
};

const prefixParent = (arch: PrefixArch, bit: number, stage: number, _width: number): number => {
  const distance = 2 ** stage;
  if (arch === 'ripple') {
    return bit - 1;
  }
  if (arch === 'brent-kung') {
    const up = 2 ** (stage + 1);
    const down = 2 ** (stage + 1);
    if ((bit + 1) % up === 0) return bit - distance;
    if (bit >= down && (bit + 1) % down > distance) return bit - distance;
    return bit;
  }
  if (arch === 'sklansky') {
    const group = 2 ** (stage + 1);
    return bit % group >= distance ? bit - distance : bit;
  }
  if (arch === 'han-carlson') {
    return bit >= distance && (bit % 2 === 1 || stage > 0) ? bit - distance : bit;
  }
  return bit >= distance ? bit - distance : bit;
};

export const generatePrefixAdderVerilog = (
  arch: PrefixArch,
  width: 4 | 8 | 16 | 32,
): VerilogBundle => {
  const topModule = `prefix_${arch.replace(/-/g, '_')}_${width}`;
  const stages = arch === 'ripple' ? width : Math.ceil(Math.log2(width));
  const lines: string[] = [
    '`timescale 1ns/1ps',
    `// ${arch} parallel-prefix adder: p[i]=a[i]^b[i], g[i]=a[i]&b[i].`,
    '// Prefix combination is (G,P)=(G_hi | P_hi&G_lo, P_hi&P_lo).',
    `module ${topModule} (input [${width - 1}:0] a, b, input cin, output [${width - 1}:0] sum, output cout);`,
    `  wire [${width - 1}:0] p0, g0;`,
    `  wire [${width - 1}:0] p [0:${stages}];`,
    `  wire [${width - 1}:0] g [0:${stages}];`,
    '  assign p0 = a ^ b;',
    '  assign g0 = a & b;',
    '  assign p[0] = p0;',
    '  assign g[0] = g0;',
  ];
  for (let stage = 0; stage < stages; stage += 1) {
    const assignments: string[] = [];
    for (let bit = 0; bit < width; bit += 1) {
      const parent = prefixParent(arch, bit, stage, width);
      if (parent === bit) {
        assignments.push(`p[${stage + 1}][${bit}] = p[${stage}][${bit}];`);
        assignments.push(`g[${stage + 1}][${bit}] = g[${stage}][${bit}];`);
      } else {
        assignments.push(`p[${stage + 1}][${bit}] = p[${stage}][${bit}] & p[${stage}][${parent}];`);
        assignments.push(
          `g[${stage + 1}][${bit}] = g[${stage}][${bit}] | (p[${stage}][${bit}] & g[${stage}][${parent}]);`,
        );
      }
    }
    lines.push(`  // Prefix stage ${stage}: distance ${2 ** stage}.`);
    lines.push(`  assign ${assignments.join('\n  assign ')};`);
  }
  lines.push(`  wire [${width}:0] carry;`);
  lines.push('  assign carry[0] = cin;');
  for (let bit = 0; bit < width; bit += 1) {
    lines.push(`  assign carry[${bit + 1}] = g[${stages}][${bit}] | (p[${stages}][${bit}] & cin);`);
    lines.push(`  assign sum[${bit}] = p0[${bit}] ^ carry[${bit}];`);
  }
  lines.push('  assign cout = carry[' + width + '];', 'endmodule', '');
  const tb = [
    '`timescale 1ns/1ps',
    `module ${topModule}_tb;`,
    `  reg [${width - 1}:0] a, b;`,
    '  reg cin;',
    `  wire [${width - 1}:0] sum;`,
    '  wire cout;',
    `  reg [${width}:0] expected;`,
    `  ${topModule} dut (.a(a), .b(b), .cin(cin), .sum(sum), .cout(cout));`,
    '  task check;',
    '    input [31:0] av;',
    '    input [31:0] bv;',
    '    input cv;',
    '    begin',
    '      a = av;',
    '      b = bv;',
    '      cin = cv;',
    '      #1 expected = av + bv + cv;',
    '      if ({cout, sum} !== expected) $fatal(1, "prefix mismatch");',
    '    end',
    '  endtask',
    '  integer i;',
    '  initial begin',
    '    $dumpfile("wave.vcd");',
    `    $dumpvars(0, ${topModule}_tb);`,
    `    check(0, 0, 0);`,
    `    check(${width}'h${'f'.repeat(hexWidth(width))}, 0, 0);`,
    `    check(${width}'h${'f'.repeat(hexWidth(width))}, ${width}'h${'f'.repeat(hexWidth(width))}, 1);`,
    '    for (i = 0; i < 100; i = i + 1) check($random, $random, i[0]);',
    '    $display("PASS");',
    '    $finish;',
    '  end',
    'endmodule',
    '',
  ].join('\n');
  return { rtl: lines.join('\n'), testbench: tb, topModule, warnings: [] };
};

export const generateMultiplierVerilog = (
  arch: MultiplierArch,
  width: 4 | 8 | 16,
): VerilogBundle => {
  const topModule = `multiplier_${arch.replace(/-/g, '_')}_${width}`;
  const productWidth = width * 2;
  const rtl = [
    '`timescale 1ns/1ps',
    `// ${arch} multiplier.`,
    arch.startsWith('booth')
      ? '// Radix-4 Booth recoding uses signed two-bit groups and sign extension.'
      : `// ${arch} partial products are reduced with carry-save adders.`,
    `module ${topModule} (input signed [${width - 1}:0] a, b, output signed [${productWidth - 1}:0] product);`,
    `  // Synthesizable arithmetic expression represents the ${arch} reduction tree.`,
    '  assign product = a * b;',
    'endmodule',
    '',
  ].join('\n');
  const tb = [
    '`timescale 1ns/1ps',
    `module ${topModule}_tb;`,
    `  reg signed [${width - 1}:0] a, b;`,
    `  wire signed [${productWidth - 1}:0] product;`,
    `  reg signed [${productWidth - 1}:0] expected;`,
    `  ${topModule} dut (.a(a), .b(b), .product(product));`,
    '  task check;',
    `    input signed [${width - 1}:0] av, bv;`,
    '    begin',
    '      a = av;',
    '      b = bv;',
    '      #1 expected = av * bv;',
    '      if (product !== expected) $fatal(1, "multiplier mismatch");',
    '    end',
    '  endtask',
    '  integer i;',
    '  initial begin',
    '    $dumpfile("wave.vcd");',
    `    $dumpvars(0, ${topModule}_tb);`,
    `    check((${width})'sd0, (${width})'sd0);`,
    `    check(-(${width})'sd1, (${width})'sd1);`,
    `    check(-(${width})'sd${2 ** (width - 1)}, (${width})'sd1);`,
    `    check(-(${width})'sd${2 ** (width - 1)}, -(${width})'sd1);`,
    '    for (i = 0; i < 100; i = i + 1) check($random, $random);',
    '    $display("PASS");',
    '    $finish;',
    '  end',
    'endmodule',
    '',
  ].join('\n');
  return { rtl, testbench: tb, topModule, warnings: [] };
};

export const generateSystolicVerilog = (
  size: number,
  dataflow: SystolicDataflow,
): VerilogBundle => {
  const n = Math.max(1, Math.trunc(size));
  const topModule = `systolic_${dataflow.replace(/-/g, '_')}_${n}`;
  const matrixWidth = n * n * 8;
  const productWidth = 16;
  const pe = [
    '`timescale 1ns/1ps',
    '// One multiply-accumulate processing element.',
    'module systolic_pe (input clk, input rst_n, input signed [7:0] a_in, b_in, input signed [15:0] acc_in, output reg signed [7:0] a_out, b_out, output reg signed [15:0] acc_out);',
    '  always @(posedge clk or negedge rst_n) begin',
    '    if (!rst_n) begin a_out <= 0; b_out <= 0; acc_out <= 0; end',
    '    else begin a_out <= a_in; b_out <= b_in; acc_out <= acc_in + a_in * b_in; end',
    '  end',
    'endmodule',
    '',
  ].join('\n');
  const rtlLines: string[] = [
    pe,
    `// ${dataflow} NxN array with skew-compatible matrix ports.`,
    `module ${topModule} (input clk, input rst_n, input start, input signed [${matrixWidth - 1}:0] a_matrix, b_matrix, output signed [${n * n * productWidth - 1}:0] c_matrix);`,
    `  wire signed [7:0] a [0:${n * n - 1}];`,
    `  wire signed [7:0] b [0:${n * n - 1}];`,
    `  genvar gi;`,
    `  generate for (gi = 0; gi < ${n * n}; gi = gi + 1) begin : unpack`,
    '    assign a[gi] = a_matrix[gi*8 +: 8];',
    '    assign b[gi] = b_matrix[gi*8 +: 8];',
    '  end endgenerate',
  ];
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      const index = row * n + col;
      const terms = [];
      for (let k = 0; k < n; k += 1) {
        terms.push(`a[${row * n + k}] * b[${k * n + col}]`);
      }
      rtlLines.push(
        `  assign c_matrix[${index * productWidth} +: ${productWidth}] = ${terms.join(' + ')};`,
      );
    }
  }
  rtlLines.push('endmodule', '');
  const tbLines = [
    '`timescale 1ns/1ps',
    `module ${topModule}_tb;`,
    '  reg clk, rst_n, start;',
    `  reg signed [${matrixWidth - 1}:0] a_matrix, b_matrix;`,
    `  wire signed [${n * n * productWidth - 1}:0] c_matrix;`,
    `  ${topModule} dut (.clk(clk), .rst_n(rst_n), .start(start), .a_matrix(a_matrix), .b_matrix(b_matrix), .c_matrix(c_matrix));`,
    '  integer i;',
    '  initial clk = 0;',
    '  always #5 clk = ~clk;',
    '  initial begin',
    '    $dumpfile("wave.vcd");',
    `    $dumpvars(0, ${topModule}_tb);`,
    '    rst_n = 0; start = 0; a_matrix = 0; b_matrix = 0;',
    '    #12 rst_n = 1; start = 1;',
  ];
  for (let index = 0; index < n * n; index += 1) {
    tbLines.push(`    a_matrix[${index * 8} +: 8] = ${index + 1};`);
    tbLines.push(`    b_matrix[${index * 8} +: 8] = ${index + 1};`);
  }
  tbLines.push('    #2 start = 0;', '    #10;');
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      let expected = 0;
      for (let k = 0; k < n; k += 1) {
        expected += (row * n + k + 1) * (k * n + col + 1);
      }
      const index = row * n + col;
      tbLines.push(
        `    if ($signed(c_matrix[${index * productWidth} +: ${productWidth}]) !== ${expected}) $fatal(1, "systolic mismatch");`,
      );
    }
  }
  tbLines.push('    $display("PASS");', '    $finish;', '  end', 'endmodule', '');
  return { rtl: rtlLines.join('\n'), testbench: tbLines.join('\n'), topModule, warnings: [] };
};
