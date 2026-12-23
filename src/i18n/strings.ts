import type { Locale } from '../core/types';

export const LOCALES: Record<
  Locale,
  {
    brand: string;
    modes: {
      schematic: string;
      prefixAdder: string;
      multiplier: string;
      systolic: string;
      riscv: string;
      cache: string;
      logicFp: string;
      verilog: string;
      noc: string;
      tomasulo: string;
      dsp: string;
    };
    controls: {
      play: string;
      pause: string;
      step: string;
      reset: string;
      criticalPath: string;
      exportJson: string;
      vcd: string;
      copy: string;
      download: string;
    };
    palette: {
      title: string;
      search: string;
      inputs: string;
      logic: string;
      arithmetic: string;
      sequential: string;
      output: string;
    };
    inspector: {
      title: string;
      properties: string;
      node: string;
      wire: string;
      label: string;
      width: string;
      value: string;
      operation: string;
      watch: string;
      noSelection: string;
    };
    metrics: {
      title: string;
      delay: string;
      area: string;
      gates: string;
      fanout: string;
      energy: string;
      cycles: string;
      utilization: string;
      verified: string;
    };
    topBar: {
      project: string;
      clock: string;
      export: string;
      theme: string;
      language: string;
    };
  }
> = {
  en: {
    brand: 'SiliconForge',
    modes: {
      schematic: 'Schematic',
      prefixAdder: 'Prefix Adder',
      multiplier: 'Multiplier',
      systolic: 'Systolic',
      riscv: 'RISC-V',
      cache: 'Cache',
      logicFp: 'Logic & FP',
      verilog: 'Verilog',
      noc: 'NoC Mesh',
      tomasulo: 'Tomasulo',
      dsp: 'DSP · CORDIC/FFT',
    },
    controls: {
      play: 'Play',
      pause: 'Pause',
      step: 'Step',
      reset: 'Reset',
      criticalPath: 'Critical path',
      exportJson: 'Export JSON',
      vcd: 'VCD',
      copy: 'Copy',
      download: 'Download',
    },
    palette: {
      title: 'Palette',
      search: 'Search components…',
      inputs: 'Inputs',
      logic: 'Logic',
      arithmetic: 'Arithmetic',
      sequential: 'Sequential',
      output: 'Output',
    },
    inspector: {
      title: 'Inspector',
      properties: 'Properties',
      node: 'Node',
      wire: 'Wire',
      label: 'Label',
      width: 'Width',
      value: 'Value',
      operation: 'Operation',
      watch: 'Watch signal',
      noSelection: 'Select a node or wire to inspect.',
    },
    metrics: {
      title: 'Metrics',
      delay: 'Delay',
      area: 'Area',
      gates: 'Gates',
      fanout: 'Max fanout',
      energy: 'Energy',
      cycles: 'Cycles',
      utilization: 'Utilization',
      verified: 'Verified',
    },
    topBar: {
      project: 'Untitled design',
      clock: 'Clock',
      export: 'Export',
      theme: 'Toggle theme',
      language: 'Switch language',
    },
  },
  zh: {
    brand: 'SiliconForge',
    modes: {
      schematic: '原理图',
      prefixAdder: '前缀加法器',
      multiplier: '乘法器',
      systolic: '脉动阵列',
      riscv: 'RISC-V',
      cache: 'Cache',
      logicFp: '逻辑/浮点',
      verilog: 'Verilog',
      noc: '片上网络',
      tomasulo: 'Tomasulo',
      dsp: 'DSP · CORDIC/FFT',
    },
    controls: {
      play: '运行',
      pause: '暂停',
      step: '单步',
      reset: '复位',
      criticalPath: '关键路径',
      exportJson: '导出 JSON',
      vcd: 'VCD',
      copy: '复制',
      download: '下载',
    },
    palette: {
      title: '元件库',
      search: '搜索元件…',
      inputs: '输入',
      logic: '逻辑',
      arithmetic: '算术',
      sequential: '时序',
      output: '输出',
    },
    inspector: {
      title: '检查器',
      properties: '属性',
      node: '节点',
      wire: '连线',
      label: '标签',
      width: '位宽',
      value: '数值',
      operation: '运算',
      watch: '监视信号',
      noSelection: '选择节点或连线以查看属性。',
    },
    metrics: {
      title: '指标',
      delay: '延迟',
      area: '面积',
      gates: '门数量',
      fanout: '最大扇出',
      energy: '能耗',
      cycles: '周期',
      utilization: '利用率',
      verified: '验证通过',
    },
    topBar: {
      project: '未命名设计',
      clock: '时钟',
      export: '导出',
      theme: '切换主题',
      language: '切换语言',
    },
  },
};
