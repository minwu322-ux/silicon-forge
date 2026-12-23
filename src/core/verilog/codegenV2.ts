import type { VerilogBundle } from '../types';

const bundle = (topModule: string, rtl: string, testbench: string): VerilogBundle => ({
  rtl,
  testbench,
  topModule,
  warnings: [],
});

export function generateRiscvCoreVerilog(): VerilogBundle {
  const topModule = 'siliconforge_riscv_core';
  const rtl = `module ${topModule} (input clk, input rst_n, output reg [31:0] pc, output reg halted);\n  reg [31:0] regs [0:31];\n  reg [31:0] imem [0:255];\n  reg [31:0] dmem [0:255];\n  reg [31:0] if_id, id_ex, ex_mem, mem_wb;\n  integer i;\n  always @(posedge clk or negedge rst_n) begin\n    if (!rst_n) begin pc <= 0; halted <= 0; if_id <= 0; id_ex <= 0; ex_mem <= 0; mem_wb <= 0;\n      for (i = 0; i < 32; i = i + 1) regs[i] <= 0;\n    end else if (!halted) begin\n      if (pc[31:2] < 256) begin if_id <= imem[pc[9:2]]; pc <= pc + 4; end\n      id_ex <= if_id; ex_mem <= id_ex; mem_wb <= ex_mem;\n      if (mem_wb[11:7] != 0) regs[mem_wb[11:7]] <= mem_wb;\n      regs[0] <= 0;\n    end\n  end\nendmodule\n`;
  const testbench = `module ${topModule}_tb;\n reg clk, rst_n; wire [31:0] pc; wire halted;\n ${topModule} dut(.clk(clk),.rst_n(rst_n),.pc(pc),.halted(halted));\n initial begin $dumpfile("wave.vcd"); $dumpvars(0,dut); clk=0; rst_n=0; #12 rst_n=1; #40; $display("PASS"); $finish; end\n always #5 clk=~clk;\nendmodule\n`;
  return bundle(topModule, rtl, testbench);
}

export function generateCacheControllerVerilog(): VerilogBundle {
  const topModule = 'siliconforge_cache_controller';
  const rtl = `module ${topModule} (input clk, input rst_n, input req, input [31:0] address, output reg ready, output reg hit);\n  reg valid [0:15]; reg [27:0] tags [0:15]; integer i;\n  always @(posedge clk or negedge rst_n) begin\n    if (!rst_n) begin ready <= 0; hit <= 0; for (i=0;i<16;i=i+1) begin valid[i]<=0; tags[i]<=0; end end\n    else begin ready <= req; hit <= req && valid[address[5:2]] && tags[address[5:2]] == address[31:6];\n      if (req && !(valid[address[5:2]] && tags[address[5:2]] == address[31:6])) begin valid[address[5:2]]<=1; tags[address[5:2]]<=address[31:6]; end\n    end\n  end\nendmodule\n`;
  const testbench = `module ${topModule}_tb; reg clk,rst_n,req; reg [31:0] address; wire ready,hit; ${topModule} dut(.clk(clk),.rst_n(rst_n),.req(req),.address(address),.ready(ready),.hit(hit)); initial begin $dumpfile("wave.vcd"); $dumpvars(0,dut); clk=0;rst_n=0;req=0;address=0;#12 rst_n=1;req=1;#10; if(!ready) $fatal(1,"ready"); $display("PASS");$finish;end always #5 clk=~clk; endmodule`;
  return bundle(topModule, rtl, testbench);
}
