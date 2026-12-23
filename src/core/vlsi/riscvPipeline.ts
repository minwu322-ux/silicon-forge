import type { RiscvInstruction, RiscvOpcode, RiscvSnapshot, RiscvStageSlot } from '../types';

export interface RiscvProgramPreset {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  descriptionZh: string;
  source: string;
  initMem?: Record<number, number>;
}

export const RISCV_PROGRAMS: RiscvProgramPreset[] = [
  {
    id: 'fibonacci',
    name: 'Fibonacci',
    nameZh: '斐波那契数列',
    description: 'Compute the first eight Fibonacci numbers.',
    descriptionZh: '计算前八个斐波那契数。',
    source: `addi x1, x0, 0
addi x2, x0, 1
addi x3, x0, 8
loop:
add x4, x1, x2
addi x1, x2, 0
addi x2, x4, 0
addi x3, x3, -1
bne x3, x0, loop
nop`,
  },
  {
    id: 'array-sum',
    name: 'Array sum',
    nameZh: '数组求和',
    description: 'Sum four words stored at addresses 0 through 12.',
    descriptionZh: '对地址 0 到 12 的四个字求和。',
    source: `addi x1, x0, 0
addi x2, x0, 4
addi x3, x0, 0
loop:
lw x4, 0(x1)
add x3, x3, x4
addi x1, x1, 4
addi x2, x2, -1
bne x2, x0, loop
sw x3, 16(x0)
nop`,
    initMem: { 0: 3, 4: 5, 8: 7, 12: 9 },
  },
  {
    id: 'hazard-demo',
    name: 'Hazard demo',
    nameZh: '冒险示例',
    description: 'Show load-use and dependent arithmetic hazards.',
    descriptionZh: '演示加载使用冒险及相关算术指令。',
    source: `lw x1, 0(x0)
add x2, x1, x1
add x3, x2, x1
sw x3, 4(x0)
nop`,
    initMem: { 0: 21 },
  },
  {
    id: 'dot-product',
    name: 'Dot product',
    nameZh: '点积',
    description: 'Compute a two-element dot product.',
    descriptionZh: '计算两个元素的点积。',
    source: `lw x1, 0(x0)
lw x2, 8(x0)
mul x3, x1, x2
lw x4, 4(x0)
lw x5, 12(x0)
mul x6, x4, x5
add x7, x3, x6
sw x7, 16(x0)
nop`,
    initMem: { 0: 2, 4: 3, 8: 5, 12: 7 },
  },
];

const ABI_REGISTERS: Readonly<Record<string, number>> = {
  zero: 0,
  ra: 1,
  sp: 2,
  gp: 3,
  tp: 4,
  t0: 5,
  t1: 6,
  t2: 7,
  s0: 8,
  fp: 8,
  s1: 9,
  a0: 10,
  a1: 11,
  a2: 12,
  a3: 13,
  a4: 14,
  a5: 15,
  a6: 16,
  a7: 17,
  s2: 18,
  s3: 19,
  s4: 20,
  s5: 21,
  s6: 22,
  s7: 23,
  s8: 24,
  s9: 25,
  s10: 26,
  s11: 27,
  t3: 28,
  t4: 29,
  t5: 30,
  t6: 31,
};

const SUPPORTED_OPS = new Set<RiscvOpcode>([
  'ADD',
  'SUB',
  'ADDI',
  'AND',
  'OR',
  'XOR',
  'SLT',
  'SLL',
  'SRL',
  'MUL',
  'LW',
  'SW',
  'BEQ',
  'BNE',
  'JAL',
  'NOP',
]);

interface SourceLine {
  text: string;
  line: number;
}

function parseRegister(token: string): number | null {
  const normalized = token.trim().toLowerCase();
  const numbered = /^x(\d+)$/.exec(normalized);
  if (numbered !== null) {
    const value = Number(numbered[1]);
    return Number.isInteger(value) && value >= 0 && value <= 31 ? value : null;
  }
  return ABI_REGISTERS[normalized] ?? null;
}

function parseInteger(token: string): number | null {
  const value = Number(token);
  return Number.isFinite(value) && Number.isInteger(value) ? value : null;
}

export function assembleRiscv(source: string): {
  instructions: RiscvInstruction[];
  errors: string[];
} {
  const errors: string[] = [];
  const lines: SourceLine[] = [];
  const labels = new Map<string, number>();
  let pc = 0;

  source.split(/\r?\n/).forEach((raw, index) => {
    const text = raw
      .replace(/#.*$/, '')
      .replace(/\/\/.*$/, '')
      .trim();
    if (text.length === 0) return;

    let remainder = text;
    const labelMatch = /^([A-Za-z_.$][\w.$]*):/.exec(remainder);
    if (labelMatch !== null) {
      const label = labelMatch[1];
      if (labels.has(label)) {
        errors.push(`Line ${index + 1}: duplicate label "${label}".`);
      } else {
        labels.set(label, pc);
      }
      remainder = remainder.slice(labelMatch[0].length).trim();
    }
    if (remainder.length > 0) {
      lines.push({ text: remainder, line: index + 1 });
      pc += 4;
    }
  });

  const instructions: RiscvInstruction[] = [];
  lines.forEach(({ text, line }, index) => {
    const normalized = text.replace(/,/g, ' ').trim();
    const parts = normalized.split(/\s+/);
    const mnemonic = parts[0].toUpperCase();
    if (!SUPPORTED_OPS.has(mnemonic as RiscvOpcode)) {
      errors.push(`Line ${line}: unsupported instruction "${parts[0]}".`);
      return;
    }

    const op = mnemonic as RiscvOpcode;
    const args = parts.slice(1);
    const pcValue = index * 4;
    let rd: number | null = null;
    let rs1: number | null = null;
    let rs2: number | null = null;
    let imm = 0;
    let targetPc: number | null = null;
    let valid = true;

    const reg = (position: number): number | null => {
      const result = parseRegister(args[position] ?? '');
      if (result === null) {
        errors.push(`Line ${line}: invalid register "${args[position] ?? ''}".`);
        valid = false;
      }
      return result;
    };
    const integer = (token: string | undefined): number | null => {
      if (token === undefined) return null;
      const result = parseInteger(token);
      if (result === null) {
        errors.push(`Line ${line}: invalid immediate "${token}".`);
        valid = false;
      }
      return result;
    };
    const target = (token: string | undefined): void => {
      if (token === undefined) {
        errors.push(`Line ${line}: missing branch target.`);
        valid = false;
        return;
      }
      const labelAddress = labels.get(token);
      if (labelAddress !== undefined) {
        targetPc = labelAddress;
        imm = labelAddress - pcValue;
      } else {
        const offset = integer(token);
        if (offset !== null) {
          imm = offset;
          targetPc = pcValue + offset;
        }
      }
    };

    if (op === 'NOP') {
      if (args.length !== 0) {
        errors.push(`Line ${line}: NOP takes no operands.`);
        valid = false;
      }
    } else if (op === 'LW' || op === 'SW') {
      if (args.length !== 2) {
        errors.push(`Line ${line}: ${op} expects a register and offset(base).`);
        valid = false;
      } else {
        const dataReg = reg(0);
        const address = /^([+-]?(?:0x[\da-f]+|\d+))\(([^()]+)\)$/i.exec(args[1]);
        if (address === null) {
          errors.push(`Line ${line}: expected offset(base) address.`);
          valid = false;
        } else {
          const offset = integer(address[1]);
          const base = parseRegister(address[2]);
          if (base === null) {
            errors.push(`Line ${line}: invalid base register "${address[2]}".`);
            valid = false;
          }
          if (offset !== null) imm = offset;
          rs1 = base;
        }
        if (op === 'LW') rd = dataReg;
        else rs2 = dataReg;
      }
    } else if (op === 'BEQ' || op === 'BNE') {
      if (args.length !== 3) {
        errors.push(`Line ${line}: ${op} expects two registers and a target.`);
        valid = false;
      } else {
        rs1 = reg(0);
        rs2 = reg(1);
        target(args[2]);
      }
    } else if (op === 'JAL') {
      if (args.length !== 2) {
        errors.push(`Line ${line}: JAL expects a destination register and target.`);
        valid = false;
      } else {
        rd = reg(0);
        target(args[1]);
      }
    } else if (op === 'ADDI') {
      if (args.length !== 3) {
        errors.push(`Line ${line}: ADDI expects a destination, source, and immediate.`);
        valid = false;
      } else {
        rd = reg(0);
        rs1 = reg(1);
        const value = integer(args[2]);
        if (value !== null) imm = value;
      }
    } else {
      if (args.length !== 3) {
        errors.push(`Line ${line}: ${op} expects three registers.`);
        valid = false;
      } else {
        rd = reg(0);
        rs1 = reg(1);
        rs2 = reg(2);
      }
    }

    if (valid) {
      instructions.push({
        pc: pcValue,
        text,
        op,
        rd,
        rs1,
        rs2,
        imm,
        targetPc,
      });
    }
  });

  return { instructions, errors };
}

interface PipelineEntry {
  inst: RiscvInstruction;
  aluResult: number;
  memData: number;
  storeValue: number;
}

function emptySlot(): RiscvStageSlot {
  return { inst: null, bubble: true, flushed: false, aluResult: 0, memData: 0, label: '' };
}

function slot(entry: PipelineEntry | null, flushed = false): RiscvStageSlot {
  if (entry === null) return { ...emptySlot(), flushed };
  return {
    inst: entry.inst,
    bubble: false,
    flushed,
    aluResult: entry.aluResult,
    memData: entry.memData,
    label: entry.inst.text,
  };
}

function destination(inst: RiscvInstruction): number | null {
  if (inst.op === 'SW' || inst.op === 'BEQ' || inst.op === 'BNE') return null;
  if (inst.op === 'JAL') return inst.rd;
  return inst.rd;
}

function writesRegister(inst: RiscvInstruction): boolean {
  const rd = destination(inst);
  return rd !== null && rd !== 0;
}

function sourceRegisters(inst: RiscvInstruction): number[] {
  switch (inst.op) {
    case 'NOP':
    case 'JAL':
      return [];
    case 'ADDI':
    case 'LW':
      return inst.rs1 === null ? [] : [inst.rs1];
    case 'SW':
      return [inst.rs1, inst.rs2].filter((value): value is number => value !== null);
    default:
      return [inst.rs1, inst.rs2].filter((value): value is number => value !== null);
  }
}

function resultValue(entry: PipelineEntry): number {
  return entry.inst.op === 'LW' ? entry.memData : entry.aluResult;
}

export function simulateRiscvCycles(
  source: string,
  maxCycles = 80,
  initMem?: Record<number, number>,
  enableForwarding = true,
): RiscvSnapshot[] {
  const assembled = assembleRiscv(source);
  if (assembled.errors.length > 0) return [];

  const instructions = assembled.instructions;
  if (instructions.length === 0) return [];

  const byPc = new Map(instructions.map((inst) => [inst.pc, inst]));
  const regs = Array<number>(32).fill(0);
  const memory = Array<number>(64).fill(0);
  for (const [addressText, value] of Object.entries(initMem ?? {})) {
    const address = Number(addressText);
    if (Number.isFinite(address)) memory[(address >>> 2) & 63] = value | 0;
  }

  let pc = instructions[0].pc;
  let ifEntry: PipelineEntry | null = null;
  let idEntry: PipelineEntry | null = null;
  let exEntry: PipelineEntry | null = null;
  let memEntry: PipelineEntry | null = null;
  let wbEntry: PipelineEntry | null = null;
  let retired = 0;
  let stalls = 0;
  let flushes = 0;
  let forwardCount = 0;
  const gantt: RiscvSnapshot['gantt'] = [];
  const snapshots: RiscvSnapshot[] = [];
  const limit = Math.max(0, Math.floor(maxCycles));

  for (let cycle = 1; cycle <= limit; cycle += 1) {
    if (
      ifEntry === null &&
      idEntry === null &&
      exEntry === null &&
      memEntry === null &&
      wbEntry === null &&
      !byPc.has(pc)
    ) {
      break;
    }

    if (wbEntry !== null && writesRegister(wbEntry.inst)) {
      const rd = destination(wbEntry.inst);
      if (rd !== null) regs[rd] = resultValue(wbEntry) | 0;
    }
    regs[0] = 0;
    if (wbEntry !== null) retired += 1;

    let currentMem = memEntry;
    if (currentMem !== null && currentMem.inst.op === 'LW') {
      currentMem = { ...currentMem, memData: memory[(currentMem.aluResult >>> 2) & 63] };
    } else if (currentMem !== null && currentMem.inst.op === 'SW') {
      memory[(currentMem.aluResult >>> 2) & 63] = currentMem.storeValue | 0;
    }

    const readRegister = (register: number): number => {
      if (register === 0) return 0;
      if (enableForwarding) {
        if (
          currentMem !== null &&
          destination(currentMem.inst) === register &&
          writesRegister(currentMem.inst)
        ) {
          return resultValue(currentMem) | 0;
        }
        if (
          wbEntry !== null &&
          destination(wbEntry.inst) === register &&
          writesRegister(wbEntry.inst)
        ) {
          return resultValue(wbEntry) | 0;
        }
      }
      return regs[register] | 0;
    };

    let exResult = 0;
    let exStoreValue = 0;
    let taken = false;
    let redirectPc = 0;
    if (exEntry !== null) {
      const inst = exEntry.inst;
      const left = inst.rs1 === null ? 0 : readRegister(inst.rs1);
      const right = inst.rs2 === null ? 0 : readRegister(inst.rs2);
      if (enableForwarding) {
        for (const sourceReg of sourceRegisters(inst)) {
          if (sourceReg === 0) continue;
          const producer =
            currentMem !== null &&
            writesRegister(currentMem.inst) &&
            destination(currentMem.inst) === sourceReg
              ? currentMem
              : wbEntry !== null &&
                  writesRegister(wbEntry.inst) &&
                  destination(wbEntry.inst) === sourceReg
                ? wbEntry
                : null;
          if (producer !== null) forwardCount += 1;
        }
      }

      switch (inst.op) {
        case 'ADD':
          exResult = (left + right) | 0;
          break;
        case 'SUB':
          exResult = (left - right) | 0;
          break;
        case 'ADDI':
          exResult = (left + inst.imm) | 0;
          break;
        case 'AND':
          exResult = left & right;
          break;
        case 'OR':
          exResult = left | right;
          break;
        case 'XOR':
          exResult = left ^ right;
          break;
        case 'SLT':
          exResult = left < right ? 1 : 0;
          break;
        case 'SLL':
          exResult = left << (right & 31);
          break;
        case 'SRL':
          exResult = left >>> (right & 31);
          break;
        case 'MUL':
          exResult = Math.imul(left, right);
          break;
        case 'LW':
        case 'SW':
          exResult = (left + inst.imm) | 0;
          exStoreValue = right;
          break;
        case 'BEQ':
          taken = left === right;
          redirectPc = inst.targetPc ?? inst.pc + inst.imm;
          break;
        case 'BNE':
          taken = left !== right;
          redirectPc = inst.targetPc ?? inst.pc + inst.imm;
          break;
        case 'JAL':
          taken = true;
          redirectPc = inst.targetPc ?? inst.pc + inst.imm;
          exResult = inst.pc + 4;
          break;
        case 'NOP':
          break;
      }
    }

    const loadUseStall =
      enableForwarding &&
      exEntry !== null &&
      exEntry.inst.op === 'LW' &&
      idEntry !== null &&
      sourceRegisters(idEntry.inst).some(
        (register) => register !== 0 && register === exEntry?.inst.rd,
      );

    const noForwardStall =
      !enableForwarding &&
      idEntry !== null &&
      sourceRegisters(idEntry.inst).some((register) =>
        [exEntry, currentMem].some(
          (producer) =>
            producer !== null &&
            writesRegister(producer.inst) &&
            destination(producer.inst) === register,
        ),
      );

    const shouldStall = loadUseStall || noForwardStall;
    const branchTaken = exEntry !== null && taken;
    const nextWb = currentMem;
    const nextMem =
      exEntry === null
        ? null
        : {
            inst: exEntry.inst,
            aluResult: exResult,
            memData: 0,
            storeValue: exStoreValue,
          };
    let nextEx: PipelineEntry | null;
    let nextId: PipelineEntry | null;
    let nextIf: PipelineEntry | null;
    let flushed = false;

    if (branchTaken) {
      flushes += 2;
      flushed = true;
      nextEx = null;
      nextId = null;
      nextIf = null;
      pc = redirectPc;
    } else if (shouldStall) {
      stalls += 1;
      nextEx = null;
      nextId = idEntry;
      nextIf = ifEntry;
    } else {
      nextEx = idEntry;
      nextId = ifEntry;
      const fetched = byPc.get(pc);
      nextIf =
        fetched === undefined ? null : { inst: fetched, aluResult: 0, memData: 0, storeValue: 0 };
      if (fetched !== undefined) pc += 4;
    }

    gantt.push({
      cycle,
      IF: ifEntry?.inst.text ?? '',
      ID: idEntry?.inst.text ?? '',
      EX: exEntry?.inst.text ?? '',
      MEM: memEntry?.inst.text ?? '',
      WB: wbEntry?.inst.text ?? '',
    });

    const stages = {
      IF: slot(ifEntry, flushed),
      ID: slot(idEntry, flushed && branchTaken),
      EX: slot(exEntry),
      MEM: slot(memEntry),
      WB: slot(wbEntry),
    };
    snapshots.push({
      cycle,
      pc,
      halted: false,
      regs: [...regs],
      memory: [...memory],
      stages,
      stalled: shouldStall && !branchTaken,
      flushed: branchTaken,
      forwards: [],
      retired,
      stalls,
      flushes,
      forwardCount,
      cpi: retired === 0 ? 0 : cycle / retired,
      ipc: retired / cycle,
      gantt: [...gantt],
    });

    if (branchTaken) {
      nextEx = null;
      nextId = null;
      nextIf = null;
    } else if (shouldStall) {
      nextEx = null;
    }
    if (nextWb !== null && nextWb.inst.op === 'LW') {
      const loaded = memory[(nextWb.aluResult >>> 2) & 63];
      snapshots[snapshots.length - 1].stages.MEM.memData = loaded;
    }

    if (nextMem !== null && nextMem.inst.op === 'JAL' && nextMem.inst.rd !== null) {
      nextMem.aluResult = exResult;
    }

    if (nextMem !== null && nextMem.inst.op === 'LW') {
      nextMem.memData = memory[(nextMem.aluResult >>> 2) & 63];
    }

    if (branchTaken) {
      if (nextEx === null && byPc.has(pc)) {
        nextIf = {
          inst: byPc.get(pc) as RiscvInstruction,
          aluResult: 0,
          memData: 0,
          storeValue: 0,
        };
        pc += 4;
      }
    }

    if (shouldStall && !branchTaken) {
      // Hold IF and ID; the bubble advances through EX.
    } else if (branchTaken) {
      // The redirected fetch is placed in IF for the following cycle.
    }

    if (branchTaken && nextIf === null) {
      const redirected = byPc.get(pc);
      if (redirected !== undefined) {
        nextIf = { inst: redirected, aluResult: 0, memData: 0, storeValue: 0 };
        pc += 4;
      }
    }

    if (nextWb !== null && nextWb.inst.op === 'LW') {
      nextWb.memData = memory[(nextWb.aluResult >>> 2) & 63];
    }
    if (nextWb !== null && nextWb.inst.op === 'SW') {
      nextWb.memData = 0;
    }

    if (nextMem !== null && nextMem.inst.op === 'LW') {
      nextMem.memData = memory[(nextMem.aluResult >>> 2) & 63];
    }

    if (shouldStall && !branchTaken) {
      nextId = idEntry;
      nextIf = ifEntry;
    }

    if (branchTaken) {
      const redirected = byPc.get(pc);
      nextIf =
        redirected === undefined
          ? null
          : { inst: redirected, aluResult: 0, memData: 0, storeValue: 0 };
      if (redirected !== undefined) pc += 4;
    }

    wbEntry = nextWb;
    memEntry = nextMem;
    exEntry = nextEx;
    idEntry = nextId;
    ifEntry = nextIf;
  }

  return snapshots;
}
