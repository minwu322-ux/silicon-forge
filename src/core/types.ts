export type WorkspaceMode =
  | 'schematic'
  | 'prefix-adder'
  | 'multiplier'
  | 'systolic'
  | 'riscv'
  | 'cache'
  | 'logic-fp'
  | 'verilog'
  | 'noc'
  | 'tomasulo'
  | 'dsp';
export type Locale = 'zh' | 'en';
export type Radix = 'hex' | 'dec' | 'signed' | 'bin';

export type GateKind =
  | 'INPUT'
  | 'OUTPUT'
  | 'CONST'
  | 'AND'
  | 'OR'
  | 'XOR'
  | 'NAND'
  | 'NOR'
  | 'NOT'
  | 'MUX2'
  | 'ADD'
  | 'SUB'
  | 'MUL'
  | 'ALU'
  | 'REG'
  | 'RAM'
  | 'SPLITTER'
  | 'PROBE';

export interface PortDef {
  id: string;
  label: string;
  dir: 'in' | 'out';
  width: number;
}

export interface CircuitNode {
  id: string;
  kind: GateKind;
  label: string;
  x: number;
  y: number;
  width: number;
  inputs: PortDef[];
  outputs: PortDef[];
  value?: string;
  op?: 'ADD' | 'SUB' | 'AND' | 'OR' | 'XOR';
  resetValue?: string;
}

export interface CircuitWire {
  id: string;
  fromNode: string;
  fromPort: string;
  toNode: string;
  toPort: string;
  width: number;
  label?: string;
}

export interface CircuitNetlist {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  descriptionZh: string;
  nodes: CircuitNode[];
  wires: CircuitWire[];
  watchedWires: string[];
}

export interface TimingNodeInfo {
  nodeId: string;
  arrivalPs: number;
  gateDelayPs: number;
  fanout: number;
}

export interface TimingReport {
  criticalPathNodeIds: string[];
  criticalPathWireIds: string[];
  maxDelayPs: number;
  gateCount: number;
  approxTransistors: number;
  dynamicToggleCount: number;
  nodeTiming: Record<string, TimingNodeInfo>;
}

export interface SimState {
  cycle: number;
  wireValues: Record<string, string>;
  nodeStates: Record<string, string>;
  timing: TimingReport;
  warnings: string[];
}

export interface WaveformSample {
  cycle: number;
  values: Record<string, { raw: string; width: number }>;
}

export type PrefixArch = 'ripple' | 'kogge-stone' | 'brent-kung' | 'sklansky' | 'han-carlson';

export interface PrefixCell {
  id: string;
  stage: number;
  bit: number;
  kind: 'pre' | 'black' | 'gray' | 'buffer' | 'sum';
  inputs: Array<{ stage: number; bit: number }>;
  p: number;
  g: number;
  onCriticalPath: boolean;
}

export interface PpaMetrics {
  label: string;
  arch: string;
  logicLevels: number;
  cellCount: number;
  maxFanout: number;
  totalWireLength: number;
  estDelayPs: number;
  estAreaNand2: number;
  estEnergyPj: number;
}

export interface PrefixGraph {
  arch: PrefixArch;
  width: number;
  stages: number;
  aHex: string;
  bHex: string;
  cin: number;
  sumHex: string;
  cout: number;
  cells: PrefixCell[];
  metrics: PpaMetrics;
}

export type MultiplierArch = 'array' | 'booth4-wallace' | 'booth4-dadda';

export interface BoothGroup {
  index: number;
  bits: string;
  factor: -2 | -1 | 0 | 1 | 2;
  shift: number;
  partialHex: string;
}

export interface DotStage {
  stage: number;
  label: string;
  heights: number[];
  maxHeight: number;
  faCount: number;
  haCount: number;
  totalDots: number;
}

export interface MultiplierAnalysis {
  arch: MultiplierArch;
  width: number;
  signed: boolean;
  aHex: string;
  bHex: string;
  productHex: string;
  boothGroups: BoothGroup[];
  stages: DotStage[];
  totalFA: number;
  totalHA: number;
  metrics: PpaMetrics;
}

export type SystolicDataflow = 'weight-stationary' | 'output-stationary';

export interface SystolicPEState {
  row: number;
  col: number;
  weight: number;
  aIn: number;
  bIn: number;
  acc: number;
  active: boolean;
}

export interface SystolicSnapshot {
  cycle: number;
  size: number;
  dataflow: SystolicDataflow;
  pes: SystolicPEState[][];
  leftFeed: number[];
  topFeed: number[];
  rightOut: number[];
  bottomOut: number[];
  outputMatrix: number[][];
  goldenMatrix: number[][];
  verified: boolean;
  utilizationPct: number;
  macOpsTotal: number;
}

export interface VerilogBundle {
  rtl: string;
  testbench: string;
  topModule: string;
  warnings: string[];
}

export type RiscvOpcode =
  | 'ADD'
  | 'SUB'
  | 'ADDI'
  | 'AND'
  | 'OR'
  | 'XOR'
  | 'SLT'
  | 'SLL'
  | 'SRL'
  | 'MUL'
  | 'LW'
  | 'SW'
  | 'BEQ'
  | 'BNE'
  | 'JAL'
  | 'NOP';

export interface RiscvInstruction {
  pc: number;
  text: string;
  op: RiscvOpcode;
  rd: number | null;
  rs1: number | null;
  rs2: number | null;
  imm: number;
  targetPc: number | null;
}

export interface RiscvStageSlot {
  inst: RiscvInstruction | null;
  bubble: boolean;
  flushed: boolean;
  aluResult: number;
  memData: number;
  label: string;
}

export interface RiscvForwardEvent {
  from: 'EX' | 'MEM';
  to: 'EX';
  port: 'rs1' | 'rs2';
  reg: number;
  value: number;
}

export interface RiscvSnapshot {
  cycle: number;
  pc: number;
  halted: boolean;
  regs: number[];
  memory: number[];
  stages: {
    IF: RiscvStageSlot;
    ID: RiscvStageSlot;
    EX: RiscvStageSlot;
    MEM: RiscvStageSlot;
    WB: RiscvStageSlot;
  };
  stalled: boolean;
  flushed: boolean;
  forwards: RiscvForwardEvent[];
  retired: number;
  stalls: number;
  flushes: number;
  forwardCount: number;
  cpi: number;
  ipc: number;
  gantt: Array<{ cycle: number; IF: string; ID: string; EX: string; MEM: string; WB: string }>;
}

export type CachePolicy = 'LRU' | 'FIFO' | 'RANDOM';
export type CacheWritePolicy = 'write-back' | 'write-through';

export interface CacheConfig {
  cacheBytes: number;
  blockBytes: number;
  associativity: number;
  policy: CachePolicy;
  writePolicy: CacheWritePolicy;
  hitCycles: number;
  missPenaltyCycles: number;
}

export interface CacheLineState {
  valid: boolean;
  dirty: boolean;
  tag: number;
  lruRank: number;
  insertedAt: number;
  lastAccessCycle: number;
}

export interface CacheAccessRecord {
  index: number;
  address: number;
  op: 'R' | 'W';
  setIndex: number;
  tag: number;
  way: number;
  hit: boolean;
  missKind: 'none' | 'compulsory' | 'capacity' | 'conflict';
  evicted: boolean;
  writeback: boolean;
}

export interface CacheSimSnapshot {
  step: number;
  totalSteps: number;
  sets: CacheLineState[][];
  lastAccess: CacheAccessRecord | null;
  history: CacheAccessRecord[];
  hits: number;
  misses: number;
  compulsoryMisses: number;
  capacityMisses: number;
  conflictMisses: number;
  writebacks: number;
  hitRate: number;
  amatCycles: number;
}

export interface KMapImplicant {
  bits: string;
  term: string;
  minterms: number[];
  essential: boolean;
}

export interface LogicSynthResult {
  truthTable: Array<0 | 1 | 'X'>;
  variables: [string, string, string, string];
  primeImplicants: KMapImplicant[];
  selectedImplicants: KMapImplicant[];
  canonicalSop: string;
  minimizedSop: string;
  canonicalLiterals: number;
  minimizedLiterals: number;
  canonicalNand2: number;
  minimizedNand2: number;
  savingsPct: number;
}

export interface Ieee754Breakdown {
  precision: 'fp32' | 'fp16';
  bits: string;
  hex: string;
  sign: 0 | 1;
  exponentBits: string;
  exponentRaw: number;
  exponentUnbiased: number;
  fractionBits: string;
  fractionRaw: number;
  value: number;
  classification: 'zero' | 'subnormal' | 'normal' | 'infinity' | 'nan';
  formula: string;
}

export interface FmaResult {
  a: number;
  b: number;
  c: number;
  separateFp32: number;
  fmaFp32: number;
  exactDouble: number;
  separateErr: number;
  fmaErr: number;
  ulpDiff: number;
}
