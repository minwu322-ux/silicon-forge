import { describe, expect, it } from 'vitest';
import { assembleRiscv, RISCV_PROGRAMS, simulateRiscvCycles } from '../src/core/vlsi/riscvPipeline';
describe('RISC-V pipeline', () => {
  it('assembles presets and rejects malformed operands', () => {
    for (const program of RISCV_PROGRAMS) expect(assembleRiscv(program.source).errors).toEqual([]);
    expect(assembleRiscv('add x32,x0,x0').errors.length).toBeGreaterThan(0);
  });
  it('simulates deterministic pipeline snapshots and bounded cycles', () => {
    const p = RISCV_PROGRAMS.find((x) => x.id === 'hazard-demo')!;
    const a = simulateRiscvCycles(p.source, 40, p.initMem, true);
    expect(a).toEqual(simulateRiscvCycles(p.source, 40, p.initMem, true));
    expect(a.length).toBeGreaterThan(0);
    expect(a.every((s) => s.regs[0] === 0)).toBe(true);
    expect(simulateRiscvCycles(p.source, 0)).toEqual([]);
  });
  it('handles empty and invalid source', () => {
    expect(assembleRiscv('').instructions).toEqual([]);
    expect(simulateRiscvCycles('bogus')).toEqual([]);
  });
});
