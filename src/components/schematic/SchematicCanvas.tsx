import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Circle,
  Crosshair,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  FileCode2,
} from 'lucide-react';
import { parseVerilog } from '../../core/verilog/parser';
import type { CircuitNode, GateKind } from '../../core/types';
import { SCHEMATIC_PRESETS } from '../../core/vlsi/presets';
import { useIdeStore } from '../../store/useIdeStore';

const PALETTE: GateKind[] = [
  'INPUT',
  'OUTPUT',
  'CONST',
  'AND',
  'OR',
  'XOR',
  'NOT',
  'MUX2',
  'ADD',
  'SUB',
  'MUL',
  'ALU',
  'REG',
  'PROBE',
];

const NODE_WIDTH = 154;
const NODE_HEIGHT = 72;

function displayValue(value: string | undefined, width: number): string {
  const digits = Math.max(1, Math.ceil(width / 4));
  const normalized = (value ?? '0').replace(/^0x/i, '').toLowerCase();
  return `0x${normalized.padStart(digits, '0').slice(-digits)}`;
}

function initialNode(kind: GateKind, index: number): CircuitNode {
  const id = `${kind.toLowerCase()}-${Date.now()}-${index}`;
  const width =
    kind === 'INPUT' || kind === 'OUTPUT' || kind === 'CONST' || kind === 'PROBE' ? 8 : 8;
  const inputs =
    kind === 'INPUT' || kind === 'CONST'
      ? []
      : kind === 'OUTPUT' || kind === 'PROBE'
        ? [{ id: 'in', label: 'in', dir: 'in' as const, width }]
        : kind === 'NOT'
          ? [{ id: 'a', label: 'A', dir: 'in' as const, width }]
          : kind === 'MUX2'
            ? [
                { id: 'in0', label: 'D0', dir: 'in' as const, width },
                { id: 'in1', label: 'D1', dir: 'in' as const, width },
                { id: 'sel', label: 'S', dir: 'in' as const, width: 1 },
              ]
            : [
                { id: 'a', label: 'A', dir: 'in' as const, width },
                { id: 'b', label: 'B', dir: 'in' as const, width },
              ];
  const outputs = kind === 'OUTPUT' ? [] : [{ id: 'out', label: 'Q', dir: 'out' as const, width }];
  const node: CircuitNode = {
    id,
    kind,
    label: kind === 'INPUT' ? 'Input' : kind === 'OUTPUT' ? 'Output' : kind,
    x: 120 + (index % 4) * 34,
    y: 100 + (index % 5) * 28,
    width,
    inputs,
    outputs,
  };
  if (kind === 'INPUT' || kind === 'CONST') node.value = '0';
  if (kind === 'ALU') node.op = 'ADD';
  if (kind === 'REG') node.resetValue = '0';
  return node;
}

function portPosition(
  node: CircuitNode,
  portId: string,
  direction: 'in' | 'out',
): { x: number; y: number } {
  const ports = direction === 'in' ? node.inputs : node.outputs;
  const index = Math.max(
    0,
    ports.findIndex((port) => port.id === portId),
  );
  const count = Math.max(1, ports.length);
  return {
    x: direction === 'in' ? node.x : node.x + NODE_WIDTH,
    y: node.y + 37 + ((index + 1) * 28) / (count + 1),
  };
}

function wirePath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const bend = Math.max(36, Math.abs(to.x - from.x) * 0.48);
  return `M ${from.x} ${from.y} C ${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`;
}

export default function SchematicCanvas() {
  const mode = useIdeStore((state) => state.mode);
  const locale = useIdeStore((state) => state.locale);
  const netlist = useIdeStore((state) => state.netlist);
  const simState = useIdeStore((state) => state.simState);
  const selectedNodeId = useIdeStore((state) => state.selectedNodeId);
  const selectedWireId = useIdeStore((state) => state.selectedWireId);
  const showCriticalPath = useIdeStore((state) => state.showCriticalPath);
  const wiringFrom = useIdeStore((state) => state.wiringFrom);
  const undo = useIdeStore((state) => state.undo);
  const redo = useIdeStore((state) => state.redo);
  const addNode = useIdeStore((state) => state.addNode);
  const loadPreset = useIdeStore((state) => state.loadPreset);
  const updateNodePos = useIdeStore((state) => state.updateNodePos);
  const updateNodeValue = useIdeStore((state) => state.updateNodeValue);
  const updateNodeOp = useIdeStore((state) => state.updateNodeOp);
  const deleteSelected = useIdeStore((state) => state.deleteSelected);
  const selectNode = useIdeStore((state) => state.selectNode);
  const selectWire = useIdeStore((state) => state.selectWire);
  const startWire = useIdeStore((state) => state.startWire);
  const completeWire = useIdeStore((state) => state.completeWire);
  const cancelWire = useIdeStore((state) => state.cancelWire);
  const toggleWatchWire = useIdeStore((state) => state.toggleWatchWire);
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(0.84);
  const [pan, setPan] = useState({ x: -16, y: 12 });
  const [dragging, setDragging] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [verilogText, setVerilogText] = useState(
    'module imported(a, y);\\ninput a;\\noutput y;\\nassign y = a;\\nendmodule',
  );
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const selectedNode = netlist.nodes.find((node) => node.id === selectedNodeId);
  const selectedWire = netlist.wires.find((wire) => wire.id === selectedWireId);
  const criticalNodes = new Set(simState.timing.criticalPathNodeIds);
  const criticalWires = new Set(simState.timing.criticalPathWireIds);

  const wires = useMemo(
    () =>
      netlist.wires.map((wire) => {
        const fromNode = netlist.nodes.find((node) => node.id === wire.fromNode);
        const toNode = netlist.nodes.find((node) => node.id === wire.toNode);
        if (fromNode === undefined || toNode === undefined) return null;
        const from = portPosition(fromNode, wire.fromPort, 'out');
        const to = portPosition(toNode, wire.toPort, 'in');
        const midpoint = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        return { wire, from, to, midpoint, path: wirePath(from, to) };
      }),
    [netlist.nodes, netlist.wires],
  );

  function canvasPoint(event: React.PointerEvent<SVGSVGElement>): { x: number; y: number } {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / zoom - pan.x,
      y: (event.clientY - rect.top) / zoom - pan.y,
    };
  }

  function startDrag(event: React.PointerEvent<SVGGElement>, node: CircuitNode): void {
    if ((event.target as Element).closest('circle, foreignObject, button, select, input') !== null)
      return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = canvasPoint(event as unknown as React.PointerEvent<SVGSVGElement>);
    setDragging({ id: node.id, dx: point.x - node.x, dy: point.y - node.y });
    selectNode(node.id);
  }

  function dragNode(event: React.PointerEvent<SVGGElement>): void {
    if (dragging === null) return;
    const point = canvasPoint(event as unknown as React.PointerEvent<SVGSVGElement>);
    updateNodePos(dragging.id, point.x - dragging.dx, point.y - dragging.dy);
  }

  function addPaletteNode(kind: GateKind): void {
    addNode(initialNode(kind, netlist.nodes.length));
  }

  function zoomToFit(): void {
    if (netlist.nodes.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const minX = Math.min(...netlist.nodes.map((node) => node.x));
    const minY = Math.min(...netlist.nodes.map((node) => node.y));
    const maxX = Math.max(...netlist.nodes.map((node) => node.x + NODE_WIDTH));
    const maxY = Math.max(...netlist.nodes.map((node) => node.y + NODE_HEIGHT));
    const fit = Math.min(
      1.5,
      Math.max(0.45, Math.min(900 / (maxX - minX + 100), 600 / (maxY - minY + 100))),
    );
    setZoom(fit);
    setPan({ x: 50 - minX, y: 50 - minY });
  }

  const english = locale === 'en';

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-slate-950 text-slate-200">
      <aside className="w-[210px] shrink-0 overflow-y-auto border-r border-slate-800 bg-slate-900/90 p-3">
        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
          {english ? 'Presets' : '预设设计'}
        </div>
        <div className="space-y-1.5">
          {SCHEMATIC_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => loadPreset(preset)}
              className={`w-full rounded-lg border px-2.5 py-2 text-left transition hover:border-cyan-500/50 hover:bg-slate-800 ${netlist.id === preset.id ? 'border-cyan-500/40 bg-cyan-500/10' : 'border-slate-800 bg-slate-950/40'}`}
            >
              <div className="truncate text-xs font-semibold text-slate-200">
                {english ? preset.name : preset.nameZh}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[10px] leading-4 text-slate-500">
                {english ? preset.description : preset.descriptionZh}
              </div>
            </button>
          ))}
        </div>
        <div className="mb-2 mt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
          {english ? 'Component palette' : '元件库'}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PALETTE.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => addPaletteNode(kind)}
              className="rounded-md border border-slate-800 bg-slate-950/60 px-2 py-1.5 text-left text-[10px] font-semibold text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
            >
              <Plus size={11} className="mr-1 inline" />
              {kind}
            </button>
          ))}
        </div>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/95 p-1 shadow-xl">
          <button
            type="button"
            title={english ? 'Zoom out' : '缩小'}
            onClick={() => setZoom((value) => Math.max(0.25, value - 0.1))}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ZoomOut size={15} />
          </button>
          <span className="w-10 text-center font-mono text-[10px] text-slate-400">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            title={english ? 'Zoom in' : '放大'}
            onClick={() => setZoom((value) => Math.min(2, value + 0.1))}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            title={english ? 'Fit canvas' : '适配画布'}
            onClick={zoomToFit}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Crosshair size={15} />
          </button>
          <span className="mx-1 h-4 w-px bg-slate-700" />
          <button
            type="button"
            onClick={() => {
              setImportOpen(true);
              setImportErrors([]);
            }}
            className="flex items-center gap-1 rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            title={english ? 'Import Verilog' : '导入 Verilog'}
          >
            <FileCode2 size={14} />
            {english ? 'Import Verilog' : '导入 Verilog'}
          </button>
          <span className="mx-1 h-4 w-px bg-slate-700" />
          <button
            type="button"
            title="Undo"
            onClick={undo}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            title="Redo"
            onClick={redo}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Redo2 size={15} />
          </button>
          <button
            type="button"
            title={english ? 'Delete selected' : '删除所选'}
            onClick={deleteSelected}
            className="rounded p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
          >
            <Trash2 size={15} />
          </button>
          <button
            type="button"
            title={english ? 'Cancel wire' : '取消连线'}
            onClick={cancelWire}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw size={14} />
          </button>
        </div>
        <div className="absolute right-3 top-3 z-10 rounded-md border border-slate-700 bg-slate-900/90 px-2 py-1 font-mono text-[10px] text-slate-500">
          {wiringFrom === null
            ? english
              ? 'SELECT · DRAG · CONNECT'
              : '选择 · 拖动 · 连线'
            : english
              ? 'Choose an input port'
              : '选择输入端口'}
        </div>
        <svg
          ref={svgRef}
          className="sf-grid-bg h-full w-full touch-none"
          onPointerMove={(event) => {
            if (dragging !== null) {
              const point = canvasPoint(event);
              updateNodePos(dragging.id, point.x - dragging.dx, point.y - dragging.dy);
            }
          }}
          onPointerUp={() => setDragging(null)}
          onPointerCancel={() => setDragging(null)}
          onClick={() => {
            if (wiringFrom !== null) cancelWire();
            else {
              selectNode(null);
              selectWire(null);
            }
          }}
        >
          <g transform={`scale(${zoom}) translate(${pan.x} ${pan.y})`}>
            {wires.map((entry) => {
              if (entry === null) return null;
              const { wire, path, midpoint } = entry;
              const value = simState.wireValues[wire.id] ?? '0';
              const critical = showCriticalPath && criticalWires.has(wire.id);
              const color = critical ? '#fb4055' : value !== '0' ? '#34d399' : '#64748b';
              return (
                <g
                  key={wire.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    selectWire(wire.id);
                  }}
                >
                  <path
                    d={path}
                    fill="none"
                    stroke={color}
                    strokeWidth={critical ? 5 : 4}
                    opacity="0.12"
                  />
                  <path
                    d={path}
                    fill="none"
                    stroke={color}
                    strokeWidth={selectedWireId === wire.id ? 2.5 : 1.5}
                    strokeDasharray={value !== '0' ? '7 5' : undefined}
                    className={value !== '0' ? 'sf-wire-active' : undefined}
                    style={critical ? { filter: 'drop-shadow(0 0 5px #fb4055)' } : undefined}
                  />
                  <rect
                    x={midpoint.x - 26}
                    y={midpoint.y - 10}
                    width="52"
                    height="18"
                    rx="5"
                    fill="#0f172a"
                    stroke={critical ? '#fb4055' : '#334155'}
                    strokeWidth="0.7"
                  />
                  <text
                    x={midpoint.x}
                    y={midpoint.y + 3}
                    textAnchor="middle"
                    fill={critical ? '#fda4af' : '#94a3b8'}
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {displayValue(value, wire.width)}
                  </text>
                </g>
              );
            })}
            {netlist.nodes.map((node) => {
              const critical = showCriticalPath && criticalNodes.has(node.id);
              const selected = selectedNodeId === node.id;
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x} ${node.y})`}
                  onPointerDown={(event) => startDrag(event, node)}
                  onPointerMove={dragNode}
                  onPointerUp={() => setDragging(null)}
                  onClick={(event) => {
                    event.stopPropagation();
                    selectNode(node.id);
                  }}
                  className="cursor-grab active:cursor-grabbing"
                >
                  <rect
                    width={NODE_WIDTH}
                    height={NODE_HEIGHT}
                    rx="9"
                    fill="#111c2d"
                    stroke={critical ? '#fb4055' : selected ? '#22d3ee' : '#334155'}
                    strokeWidth={critical || selected ? 1.8 : 1}
                    style={critical ? { filter: 'drop-shadow(0 0 7px #ef4444)' } : undefined}
                  />
                  <path d={`M 0 30 H ${NODE_WIDTH}`} stroke="#27364a" strokeWidth="1" />
                  <rect
                    x="0"
                    y="0"
                    width="4"
                    height={NODE_HEIGHT}
                    rx="2"
                    fill={
                      critical
                        ? '#fb4055'
                        : node.kind === 'REG'
                          ? '#a78bfa'
                          : node.kind === 'INPUT'
                            ? '#34d399'
                            : '#38bdf8'
                    }
                  />
                  <text x="13" y="20" fill="#e2e8f0" fontSize="11" fontWeight="700">
                    {node.label}
                  </text>
                  <text
                    x={NODE_WIDTH - 10}
                    y="19"
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    {node.kind}
                  </text>
                  <text x="13" y="50" fill="#64748b" fontSize="9" fontFamily="monospace">
                    {node.width}-bit
                  </text>
                  {node.kind === 'INPUT' || node.kind === 'CONST' ? (
                    <foreignObject x="50" y="37" width="90" height="25">
                      <input
                        aria-label={`${node.label} value`}
                        value={node.value ?? '0'}
                        onPointerDown={(event) => event.stopPropagation()}
                        onChange={(event) => updateNodeValue(node.id, event.target.value)}
                        className="h-5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 font-mono text-[10px] text-emerald-300 outline-none focus:border-cyan-500"
                      />
                    </foreignObject>
                  ) : node.kind === 'REG' ? (
                    <text x="50" y="51" fill="#c4b5fd" fontSize="10" fontFamily="monospace">
                      Q {displayValue(simState.nodeStates[node.id], node.width)}
                    </text>
                  ) : node.kind === 'ALU' ? (
                    <foreignObject x="50" y="36" width="78" height="26">
                      <select
                        aria-label="ALU operation"
                        value={node.op ?? 'ADD'}
                        onPointerDown={(event) => event.stopPropagation()}
                        onChange={(event) =>
                          updateNodeOp(
                            node.id,
                            event.target.value as NonNullable<CircuitNode['op']>,
                          )
                        }
                        className="h-5 rounded border border-slate-700 bg-slate-950 px-1 text-[9px] text-cyan-300"
                      >
                        {['ADD', 'SUB', 'AND', 'OR', 'XOR'].map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                    </foreignObject>
                  ) : (
                    <text x="50" y="51" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                      {displayValue(simState.nodeStates[node.id], node.width)}
                    </text>
                  )}
                  {node.inputs.map((port, index) => {
                    const y = 37 + ((index + 1) * 28) / (node.inputs.length + 1);
                    return (
                      <g
                        key={port.id}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (wiringFrom !== null) completeWire(node.id, port.id);
                        }}
                      >
                        <circle
                          cx="0"
                          cy={y}
                          r="5"
                          fill="#0f172a"
                          stroke="#38bdf8"
                          strokeWidth="1.5"
                          className="cursor-crosshair hover:fill-cyan-400"
                        />
                      </g>
                    );
                  })}
                  {node.outputs.map((port, index) => {
                    const y = 37 + ((index + 1) * 28) / (node.outputs.length + 1);
                    return (
                      <g
                        key={port.id}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          startWire(node.id, port.id);
                        }}
                      >
                        <circle
                          cx={NODE_WIDTH}
                          cy={y}
                          r="5"
                          fill="#0f172a"
                          stroke="#34d399"
                          strokeWidth="1.5"
                          className="cursor-crosshair hover:fill-emerald-400"
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        </svg>
      </main>

      <aside className="w-[240px] shrink-0 overflow-y-auto border-l border-slate-800 bg-slate-900/90 p-3">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-200">
          <Activity size={14} className="text-cyan-400" />
          {english ? 'Live STA summary' : '实时时序分析'}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            [english ? 'Max delay' : '最大延迟', `${simState.timing.maxDelayPs} ps`],
            [english ? 'Gates' : '门数量', `${simState.timing.gateCount}`],
            [english ? 'Transistors' : '晶体管', `${simState.timing.approxTransistors}`],
            [english ? 'Toggles' : '翻转', `${simState.timing.dynamicToggleCount}`],
            [english ? 'Cycle' : '周期', `${simState.cycle}`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border border-slate-800 bg-slate-950/60 p-2">
              <div className="text-[9px] text-slate-500">{label}</div>
              <div className="mt-1 truncate font-mono text-xs font-semibold text-cyan-300">
                {value}
              </div>
            </div>
          ))}
        </div>
        <div className="mb-2 mt-4 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          {english ? 'Critical path' : '关键路径'}
        </div>
        <div className="flex flex-wrap gap-1">
          {simState.timing.criticalPathNodeIds.length === 0 ? (
            <span className="text-[10px] text-slate-600">—</span>
          ) : (
            simState.timing.criticalPathNodeIds.map((id, index) => {
              const node = netlist.nodes.find((item) => item.id === id);
              return (
                <span
                  key={id}
                  className="rounded border border-red-500/25 bg-red-500/10 px-1.5 py-1 text-[9px] text-red-300"
                >
                  {index > 0 ? '› ' : ''}
                  {node?.label ?? id}
                </span>
              );
            })
          )}
        </div>
        <div className="mb-2 mt-5 border-t border-slate-800 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          {english ? 'Properties' : '属性'}
        </div>
        {selectedNode !== undefined ? (
          <div className="space-y-3">
            <div>
              <div className="text-[9px] text-slate-500">{english ? 'Node' : '节点'}</div>
              <div className="mt-1 text-xs font-semibold text-slate-200">
                {selectedNode.label}{' '}
                <span className="font-mono text-slate-500">{selectedNode.kind}</span>
              </div>
            </div>
            <label className="block text-[9px] text-slate-500">
              {english ? 'Label' : '标签'}
              <input
                value={selectedNode.label}
                onChange={(event) => {
                  const updated = { ...selectedNode, label: event.target.value };
                  useIdeStore.setState((state) => ({
                    netlist: {
                      ...state.netlist,
                      nodes: state.netlist.nodes.map((node) =>
                        node.id === updated.id ? updated : node,
                      ),
                    },
                  }));
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              />
            </label>
            <div className="text-[9px] text-slate-500">
              {english ? 'Width' : '位宽'}{' '}
              <span className="float-right font-mono text-slate-300">{selectedNode.width} bit</span>
            </div>
            {selectedNode.kind === 'INPUT' || selectedNode.kind === 'CONST' ? (
              <label className="block text-[9px] text-slate-500">
                {english ? 'Value' : '数值'}
                <input
                  value={selectedNode.value ?? '0'}
                  onChange={(event) => updateNodeValue(selectedNode.id, event.target.value)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-emerald-300"
                />
              </label>
            ) : null}
            {selectedNode.kind === 'ALU' ? (
              <label className="block text-[9px] text-slate-500">
                {english ? 'Operation' : '运算'}
                <select
                  value={selectedNode.op ?? 'ADD'}
                  onChange={(event) =>
                    updateNodeOp(
                      selectedNode.id,
                      event.target.value as NonNullable<CircuitNode['op']>,
                    )
                  }
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                >
                  {['ADD', 'SUB', 'AND', 'OR', 'XOR'].map((op) => (
                    <option key={op}>{op}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <button
              type="button"
              onClick={deleteSelected}
              className="flex w-full items-center justify-center gap-1 rounded border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-[10px] text-red-300 hover:bg-red-500/20"
            >
              <Trash2 size={12} />
              {english ? 'Delete node' : '删除节点'}
            </button>
          </div>
        ) : selectedWire !== undefined ? (
          <div className="space-y-3">
            <div>
              <div className="text-[9px] text-slate-500">{english ? 'Wire' : '连线'}</div>
              <div className="mt-1 break-all font-mono text-xs text-slate-200">
                {selectedWire.id}
              </div>
            </div>
            <div className="text-[10px] text-slate-400">
              {selectedWire.width}-bit ·{' '}
              {displayValue(simState.wireValues[selectedWire.id], selectedWire.width)}
            </div>
            <button
              type="button"
              onClick={() => toggleWatchWire(selectedWire.id)}
              className={`flex w-full items-center gap-2 rounded border px-2 py-1.5 text-left text-[10px] ${netlist.watchedWires.includes(selectedWire.id) ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300' : 'border-slate-700 text-slate-400'}`}
            >
              <Circle size={11} />
              {english ? 'Watch in waveform' : '在波形中监视'}
              <ChevronDown size={11} className="ml-auto" />
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              className="flex w-full items-center justify-center gap-1 rounded border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-[10px] text-red-300"
            >
              <Trash2 size={12} />
              {english ? 'Delete wire' : '删除连线'}
            </button>
          </div>
        ) : (
          <p className="text-[10px] leading-5 text-slate-500">
            {english
              ? 'Select a node or wire to inspect its properties.'
              : '选择节点或连线以查看属性。'}
          </p>
        )}
      </aside>
      {importOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="verilog-import-title"
        >
          <div className="w-full max-w-2xl rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 id="verilog-import-title" className="font-semibold">
                {english ? 'Import structural Verilog' : '导入结构化 Verilog'}
              </h2>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded px-2 py-1 text-sm text-[var(--sf-muted)]"
              >
                ×
              </button>
            </div>
            <p className="my-2 text-xs text-[var(--sf-muted)]">
              {english
                ? 'Supports module ports and simple continuous assignments / gates.'
                : '支持模块端口及简单连续赋值和逻辑门。'}
            </p>
            <textarea
              aria-label="Verilog source"
              value={verilogText}
              onChange={(event) => setVerilogText(event.target.value)}
              className="h-56 w-full rounded border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3 font-mono text-xs"
            />
            {importErrors.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-xs text-rose-400">
                {importErrors.map((error, index) => (
                  <li key={`${index}-${error}`}>{error}</li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded border border-[var(--sf-border)] px-3 py-2 text-xs"
              >
                {english ? 'Cancel' : '取消'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const result = parseVerilog(verilogText);
                  setImportErrors(result.errors);
                  if (result.netlist.nodes.length > 0) {
                    loadPreset(result.netlist);
                    if (result.errors.length === 0) setImportOpen(false);
                  }
                }}
                className="rounded bg-cyan-600 px-3 py-2 text-xs font-semibold text-white"
              >
                {english ? 'Import netlist' : '导入网表'}
              </button>
            </div>
          </div>
        </div>
      )}
      {mode !== 'schematic' ? null : null}
      <button
        type="button"
        aria-label="Decrease zoom"
        className="hidden"
        onClick={() => setZoom((value) => Math.max(0.25, value - 0.1))}
      >
        <Minus size={1} />
      </button>
    </div>
  );
}
