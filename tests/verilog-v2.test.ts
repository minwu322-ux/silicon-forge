import { describe, expect, it } from 'vitest';
import {
  generateCacheControllerVerilog,
  generateRiscvCoreVerilog,
} from '../src/core/verilog/codegenV2';
describe('v2 RTL generation', () => {
  it('emits balanced RISC-V core RTL and bench', () => {
    const bundle = generateRiscvCoreVerilog();
    expect(bundle.rtl).toContain('always @(posedge clk or negedge rst_n)');
    expect(bundle.rtl.match(/endmodule/g)).toHaveLength(1);
    expect(bundle.testbench).toContain('$dumpvars');
    expect(bundle.testbench).toContain('PASS');
  });
  it('emits cache tags and valid reset', () => {
    const bundle = generateCacheControllerVerilog();
    expect(bundle.rtl).toContain('tags [0:15]');
    expect(bundle.rtl).toContain('valid[i]<=0');
    expect(bundle.testbench).toContain('$fatal');
  });
});
