import { create } from 'zustand';
import type {
  CacheConfig,
  CircuitNetlist,
  CircuitNode,
  Locale,
  PrefixArch,
  Radix,
  SimState,
  SystolicDataflow,
  WaveformSample,
  WorkspaceMode,
} from '../core/types';
import { createInitialSimState, createSample, resetSim, stepClock } from '../core/sim/engine';
import { SCHEMATIC_PRESETS } from '../core/vlsi/presets';

export type IdeMode = WorkspaceMode;
export type IdeTheme = 'dark' | 'light';

export interface RiscvUiConfig {
  programId: string;
  forwarding: boolean;
  cycle: number;
}

export interface CacheUiConfig {
  traceId: string;
  config: CacheConfig;
  step: number;
}

export interface PrefixConfig {
  arch: PrefixArch;
  width: number;
  aHex: string;
  bHex: string;
  cin: number;
}

export interface MultConfig {
  arch: 'array' | 'booth4-wallace' | 'booth4-dadda';
  width: number;
  aHex: string;
  bHex: string;
  signed: boolean;
}

export interface SystolicConfig {
  workloadId: string;
  dataflow: SystolicDataflow;
  cycle: number;
  running: boolean;
}

export interface WireEndpoint {
  nodeId: string;
  portId: string;
}

interface IdeState {
  mode: IdeMode;
  locale: Locale;
  theme: IdeTheme;
  netlist: CircuitNetlist;
  undoStack: CircuitNetlist[];
  redoStack: CircuitNetlist[];
  simState: SimState;
  samples: WaveformSample[];
  isRunning: boolean;
  clockHz: number;
  showCriticalPath: boolean;
  selectedNodeId: string | null;
  selectedWireId: string | null;
  radix: Radix;
  wiringFrom: WireEndpoint | null;
  prefixConfig: PrefixConfig;
  multConfig: MultConfig;
  systolicConfig: SystolicConfig;
  riscvConfig: RiscvUiConfig;
  cacheConfig: CacheUiConfig;
  logicFpTab: 'kmap' | 'ieee754';
  logicFpValue: number;
  setMode: (mode: IdeMode) => void;
  toggleLocale: () => void;
  toggleTheme: () => void;
  loadPreset: (preset: CircuitNetlist | string) => void;
  updateNodePos: (nodeId: string, x: number, y: number) => void;
  addNode: (node: CircuitNode) => void;
  deleteSelected: () => void;
  updateNodeValue: (nodeId: string, value: string) => void;
  updateNodeOp: (nodeId: string, op: NonNullable<CircuitNode['op']>) => void;
  startWire: (nodeId: string, portId: string) => void;
  completeWire: (nodeId: string, portId: string) => void;
  cancelWire: () => void;
  selectNode: (nodeId: string | null) => void;
  selectWire: (wireId: string | null) => void;
  toggleWatchWire: (wireId: string) => void;
  undo: () => void;
  redo: () => void;
  step: () => void;
  reset: () => void;
  setRunning: (running: boolean) => void;
  setClockHz: (clockHz: number) => void;
  setShowCriticalPath: (show: boolean) => void;
  setRadix: (radix: Radix) => void;
  importNetlistJson: (json: string) => void;
  setPrefixConfig: (config: Partial<PrefixConfig>) => void;
  setMultConfig: (config: Partial<MultConfig>) => void;
  setSystolicConfig: (config: Partial<SystolicConfig>) => void;
  setRiscvConfig: (config: Partial<RiscvUiConfig>) => void;
  setCacheConfig: (config: Partial<CacheUiConfig>) => void;
  setLogicFpTab: (tab: 'kmap' | 'ieee754') => void;
  setLogicFpValue: (value: number) => void;
}

function cloneNetlist(netlist: CircuitNetlist): CircuitNetlist {
  return structuredClone(netlist);
}

function remember(
  state: IdeState,
  next: CircuitNetlist,
): Pick<IdeState, 'netlist' | 'undoStack' | 'redoStack' | 'simState'> {
  return {
    netlist: next,
    undoStack: [...state.undoStack, cloneNetlist(state.netlist)].slice(-64),
    redoStack: [],
    simState: createInitialSimState(next),
  };
}

function validNetlist(value: unknown): value is CircuitNetlist {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<CircuitNetlist>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    Array.isArray(candidate.nodes) &&
    Array.isArray(candidate.wires) &&
    Array.isArray(candidate.watchedWires)
  );
}

export const useIdeStore = create<IdeState>((set) => {
  const initialNetlist = cloneNetlist(SCHEMATIC_PRESETS[1] ?? SCHEMATIC_PRESETS[0]!);
  return {
    mode: 'schematic',
    locale: 'zh',
    theme: 'dark',
    netlist: initialNetlist,
    undoStack: [],
    redoStack: [],
    simState: createInitialSimState(initialNetlist),
    samples: [],
    isRunning: false,
    clockHz: 1,
    showCriticalPath: true,
    selectedNodeId: null,
    selectedWireId: null,
    radix: 'hex',
    wiringFrom: null,
    prefixConfig: { arch: 'kogge-stone', width: 8, aHex: '5a', bHex: '3c', cin: 0 },
    multConfig: { arch: 'booth4-dadda', width: 8, aHex: '1d', bHex: '27', signed: true },
    systolicConfig: {
      workloadId: 'gemm4',
      dataflow: 'output-stationary',
      cycle: 0,
      running: false,
    },
    riscvConfig: { programId: 'hazard-demo', forwarding: true, cycle: 0 },
    cacheConfig: {
      traceId: 'stride-thrash',
      config: {
        cacheBytes: 256,
        blockBytes: 16,
        associativity: 1,
        policy: 'LRU',
        writePolicy: 'write-back',
        hitCycles: 1,
        missPenaltyCycles: 20,
      },
      step: 0,
    },
    logicFpTab: 'kmap',
    logicFpValue: 3.14,
    setMode: (mode) => set({ mode }),
    toggleLocale: () => set((state) => ({ locale: state.locale === 'zh' ? 'en' : 'zh' })),
    toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
    loadPreset: (preset) => {
      const selected =
        typeof preset === 'string' ? SCHEMATIC_PRESETS.find((item) => item.id === preset) : preset;
      if (selected === undefined) return;
      const netlist = cloneNetlist(selected);
      set((state) => ({
        ...remember(state, netlist),
        selectedNodeId: null,
        selectedWireId: null,
        wiringFrom: null,
        samples: [],
      }));
    },
    updateNodePos: (nodeId, x, y) =>
      set((state) => {
        const next = cloneNetlist(state.netlist);
        const node = next.nodes.find((item) => item.id === nodeId);
        if (node === undefined) return state;
        node.x = x;
        node.y = y;
        return remember(state, next);
      }),
    addNode: (node) =>
      set((state) =>
        remember(state, {
          ...cloneNetlist(state.netlist),
          nodes: [...state.netlist.nodes, structuredClone(node)],
        }),
      ),
    deleteSelected: () =>
      set((state) => {
        const nodeId = state.selectedNodeId;
        const wireId = state.selectedWireId;
        if (nodeId === null && wireId === null) return state;
        const next = cloneNetlist(state.netlist);
        next.nodes = next.nodes.filter((node) => node.id !== nodeId);
        next.wires = next.wires.filter(
          (wire) => wire.id !== wireId && wire.fromNode !== nodeId && wire.toNode !== nodeId,
        );
        next.watchedWires = next.watchedWires.filter((id) =>
          next.wires.some((wire) => wire.id === id),
        );
        return {
          ...remember(state, next),
          selectedNodeId: null,
          selectedWireId: null,
        };
      }),
    updateNodeValue: (nodeId, value) =>
      set((state) => {
        const next = cloneNetlist(state.netlist);
        const node = next.nodes.find((item) => item.id === nodeId);
        if (node === undefined) return state;
        node.value = value;
        return remember(state, next);
      }),
    updateNodeOp: (nodeId, op) =>
      set((state) => {
        const next = cloneNetlist(state.netlist);
        const node = next.nodes.find((item) => item.id === nodeId);
        if (node === undefined) return state;
        node.op = op;
        return remember(state, next);
      }),
    startWire: (nodeId, portId) => set({ wiringFrom: { nodeId, portId } }),
    completeWire: (nodeId, portId) =>
      set((state) => {
        const source = state.wiringFrom;
        if (source === null || (source.nodeId === nodeId && source.portId === portId)) {
          return { wiringFrom: null };
        }
        const from = state.netlist.nodes.find((item) => item.id === source.nodeId);
        const to = state.netlist.nodes.find((item) => item.id === nodeId);
        const output = from?.outputs.find((port) => port.id === source.portId);
        const input = to?.inputs.find((port) => port.id === portId);
        if (output === undefined || input === undefined) return { wiringFrom: null };
        const id = `wire-${Date.now()}-${state.netlist.wires.length}`;
        const next = cloneNetlist(state.netlist);
        next.wires.push({
          id,
          fromNode: source.nodeId,
          fromPort: source.portId,
          toNode: nodeId,
          toPort: portId,
          width: Math.min(output.width, input.width),
        });
        return { ...remember(state, next), wiringFrom: null };
      }),
    cancelWire: () => set({ wiringFrom: null }),
    selectNode: (nodeId) => set({ selectedNodeId: nodeId, selectedWireId: null }),
    selectWire: (wireId) => set({ selectedWireId: wireId, selectedNodeId: null }),
    toggleWatchWire: (wireId) =>
      set((state) => {
        const watched = state.netlist.watchedWires.includes(wireId);
        const next = cloneNetlist(state.netlist);
        next.watchedWires = watched
          ? next.watchedWires.filter((id) => id !== wireId)
          : [...next.watchedWires, wireId];
        return remember(state, next);
      }),
    undo: () =>
      set((state) => {
        const prior = state.undoStack[state.undoStack.length - 1];
        if (prior === undefined) return state;
        return {
          netlist: cloneNetlist(prior),
          undoStack: state.undoStack.slice(0, -1),
          redoStack: [...state.redoStack, cloneNetlist(state.netlist)],
          simState: createInitialSimState(prior),
        };
      }),
    redo: () =>
      set((state) => {
        const next = state.redoStack[state.redoStack.length - 1];
        if (next === undefined) return state;
        return {
          netlist: cloneNetlist(next),
          undoStack: [...state.undoStack, cloneNetlist(state.netlist)],
          redoStack: state.redoStack.slice(0, -1),
          simState: createInitialSimState(next),
        };
      }),
    step: () =>
      set((state) => {
        const simState = stepClock(state.netlist, state.simState);
        return {
          simState,
          samples: [...state.samples, createSample(state.netlist, simState)].slice(-64),
        };
      }),
    reset: () =>
      set((state) => ({
        simState: resetSim(state.netlist),
        samples: [],
        isRunning: false,
      })),
    setRunning: (isRunning) => set({ isRunning }),
    setClockHz: (clockHz) => set({ clockHz: Math.max(1, Math.min(10, Math.round(clockHz))) }),
    setShowCriticalPath: (showCriticalPath) => set({ showCriticalPath }),
    setRadix: (radix) => set({ radix }),
    importNetlistJson: (json) => {
      try {
        const parsed: unknown = JSON.parse(json);
        if (!validNetlist(parsed)) return;
        const netlist = cloneNetlist(parsed);
        set((state) => ({
          ...remember(state, netlist),
          selectedNodeId: null,
          selectedWireId: null,
          wiringFrom: null,
          samples: [],
        }));
      } catch {
        return;
      }
    },
    setPrefixConfig: (config) =>
      set((state) => ({
        prefixConfig: { ...state.prefixConfig, ...config },
      })),
    setMultConfig: (config) =>
      set((state) => ({
        multConfig: { ...state.multConfig, ...config },
      })),
    setSystolicConfig: (config) =>
      set((state) => ({
        systolicConfig: { ...state.systolicConfig, ...config },
      })),
    setRiscvConfig: (config) =>
      set((state) => ({
        riscvConfig: { ...state.riscvConfig, ...config },
      })),
    setCacheConfig: (config) =>
      set((state) => ({
        cacheConfig: { ...state.cacheConfig, ...config },
      })),
    setLogicFpTab: (logicFpTab) => set({ logicFpTab }),
    setLogicFpValue: (logicFpValue) =>
      set({ logicFpValue: Number.isFinite(logicFpValue) ? logicFpValue : 0 }),
  };
});
