import { useMemo, useState, type ReactElement } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import type { MouseEvent } from 'react';
import type { Radix } from '../../core/types';
import { createSample, formatBusValue, parseHexOrDec } from '../../core/sim/engine';
import { exportVcd } from '../../core/sim/vcd';
import { useIdeStore } from '../../store/useIdeStore';

const radixOptions: Array<{ value: Radix; label: string }> = [
  { value: 'hex', label: 'HEX' },
  { value: 'dec', label: 'DEC' },
  { value: 'signed', label: 'SGN' },
  { value: 'bin', label: 'BIN' },
];

const signalColumnWidth = 188;
const rulerHeight = 28;
const rowHeight = 42;
const cellWidth = 76;

function isHigh(raw: string): boolean {
  return parseHexOrDec(raw, 1) !== 0n;
}

function waveformPath(
  values: string[],
  width: number,
  rowTop: number,
  cell: number,
): string {
  const highY = rowTop + 8;
  const lowY = rowTop + rowHeight - 8;
  if (values.length === 0) {
    return '';
  }

  if (width === 1) {
    let path = `M 0 ${isHigh(values[0] ?? '0') ? highY : lowY}`;
    for (let index = 0; index < values.length; index += 1) {
      const current = isHigh(values[index] ?? '0') ? highY : lowY;
      const next = isHigh(values[index + 1] ?? values[index] ?? '0') ? highY : lowY;
      const start = index * cell;
      const end = (index + 1) * cell;
      if (index === 0) {
        path += ` L ${start} ${current}`;
      }
      path += ` L ${end} ${current}`;
      if (next !== current && index < values.length - 1) {
        path += ` L ${end} ${next}`;
      }
    }
    return path;
  }

  const centerY = rowTop + rowHeight / 2;
  const topY = rowTop + 10;
  const bottomY = rowTop + rowHeight - 10;
  let path = '';

  values.forEach((value, index) => {
    const start = index * cell;
    const end = (index + 1) * cell;
    const previous = values[index - 1];
    const changed = previous !== undefined && previous !== value;
    const leftInset = changed ? 10 : 3;
    const rightInset = index < values.length - 1 && values[index + 1] !== value ? 10 : 3;

    if (index === 0) {
      path += `M ${start + leftInset} ${centerY} L ${start + 16} ${topY} `;
    } else {
      path += `M ${start} ${centerY} L ${start + leftInset} ${topY} `;
    }
    path += `L ${end - rightInset} ${topY} L ${end} ${centerY} `;
    path += `L ${end - rightInset} ${bottomY} L ${start + leftInset} ${bottomY} Z `;
  });

  return path;
}

export function WaveformDock(): ReactElement {
  const netlist = useIdeStore((state) => state.netlist);
  const simState = useIdeStore((state) => state.simState);
  const samples = useIdeStore((state) => state.samples);
  const radix = useIdeStore((state) => state.radix);
  const setRadix = useIdeStore((state) => state.setRadix);
  const toggleWatchWire = useIdeStore((state) => state.toggleWatchWire);

  const [collapsed, setCollapsed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const effectiveSamples = useMemo(
    () => (samples.length > 0 ? samples : [createSample(netlist, simState)]),
    [netlist, simState, samples],
  );

  const watchedSignals = useMemo(
    () => netlist.watchedWires
      .map((wireId) => netlist.wires.find((wire) => wire.id === wireId))
      .filter((wire): wire is NonNullable<typeof wire> => wire !== undefined),
    [netlist.watchedWires, netlist.wires],
  );

  const diagramWidth = Math.max(
    640,
    effectiveSamples.length * cellWidth * zoom,
  );
  const diagramHeight = rulerHeight + watchedSignals.length * rowHeight;
  const svgWidth = signalColumnWidth + diagramWidth;

  const hoveredSample = hoveredIndex === null
    ? undefined
    : effectiveSamples[hoveredIndex];

  const handleMouseMove = (event: MouseEvent<SVGSVGElement>): void => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = event.clientX - bounds.left - signalColumnWidth;
    const scaledCell = cellWidth * zoom;
    const index = Math.floor(relativeX / scaledCell);
    if (relativeX < 0 || index < 0 || index >= effectiveSamples.length) {
      setHoveredIndex(null);
      return;
    }
    setHoveredIndex(index);
  };

  const handleExport = (): void => {
    const signalMeta = watchedSignals.map((wire) => ({
      id: wire.id,
      name: wire.label ?? wire.id,
      width: wire.width,
    }));
    const content = exportVcd(effectiveSamples, signalMeta);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${netlist.name || 'waveform'}.vcd`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const hoverX = hoveredIndex === null
    ? undefined
    : signalColumnWidth + (hoveredIndex + 0.5) * cellWidth * zoom;

  return (
    <section
      className="border-t border-slate-700 bg-slate-950 text-slate-200 shadow-[0_-8px_30px_rgba(0,0,0,0.25)]"
      aria-label="Waveform viewer"
    >
      <div className="flex h-11 items-center justify-between gap-3 border-b border-slate-800 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className="rounded p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            title={collapsed ? 'Expand waveform dock' : 'Collapse waveform dock'}
            aria-label={collapsed ? 'Expand waveform dock' : 'Collapse waveform dock'}
          >
            {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
            Waveform
          </span>
          <span className="text-[11px] text-slate-500">
            {watchedSignals.length} signal{watchedSignals.length === 1 ? '' : 's'}
          </span>
          {hoveredSample !== undefined && (
            <span className="ml-2 truncate font-mono text-[11px] text-cyan-300">
              cycle {hoveredSample.cycle}
              {watchedSignals.length > 0 && ' · '}
              {watchedSignals.map((wire) => {
                const sample = hoveredSample.values[wire.id];
                return `${wire.label ?? wire.id}=${formatBusValue(
                  sample?.raw ?? '0',
                  sample?.width ?? wire.width,
                  radix,
                )}`;
              }).join('  ')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded border border-slate-700 bg-slate-900">
            {radixOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setRadix(option.value)}
                className={`px-2 py-1 text-[10px] font-semibold tracking-wide transition ${
                  radix === option.value
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
                aria-pressed={radix === option.value}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex items-center rounded border border-slate-700 bg-slate-900">
            <button
              type="button"
              onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))}
              className="p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus size={14} />
            </button>
            <span className="w-10 text-center text-[10px] font-mono text-slate-400">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((value) => Math.min(3, value + 0.25))}
              className="p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus size={14} />
            </button>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded bg-cyan-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-cyan-600"
          >
            <Download size={13} />
            Export .VCD
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="max-h-72 overflow-auto bg-slate-950">
          {watchedSignals.length === 0 ? (
            <div className="flex h-28 items-center justify-center text-xs text-slate-500">
              Add signals to the watch list to view waveforms.
            </div>
          ) : (
            <div className="relative" style={{ minWidth: `${svgWidth}px` }}>
              <svg
                width={svgWidth}
                height={diagramHeight}
                viewBox={`0 0 ${svgWidth} ${diagramHeight}`}
                className="block select-none"
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setHoveredIndex(null)}
                role="img"
                aria-label="Digital timing diagram"
              >
                <rect width={svgWidth} height={diagramHeight} fill="#020617" />
                <rect
                  width={signalColumnWidth}
                  height={diagramHeight}
                  fill="#0b1220"
                />
                <line
                  x1={signalColumnWidth}
                  y1="0"
                  x2={signalColumnWidth}
                  y2={diagramHeight}
                  stroke="#334155"
                />

                {Array.from({ length: effectiveSamples.length + 1 }, (_, index) => {
                  const x = signalColumnWidth + index * cellWidth * zoom;
                  return (
                    <line
                      key={`grid-${index}`}
                      x1={x}
                      y1={rulerHeight}
                      x2={x}
                      y2={diagramHeight}
                      stroke={index % 2 === 0 ? '#1e293b' : '#172033'}
                      strokeWidth="1"
                    />
                  );
                })}

                {Array.from({ length: effectiveSamples.length }, (_, index) => {
                  const x = signalColumnWidth + (index + 0.5) * cellWidth * zoom;
                  const cycle = effectiveSamples[index]?.cycle ?? index;
                  return (
                    <text
                      key={`cycle-${cycle}-${index}`}
                      x={x}
                      y="18"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      textAnchor="middle"
                    >
                      {cycle}
                    </text>
                  );
                })}

                <text
                  x="12"
                  y="18"
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  SIGNAL
                </text>

                {watchedSignals.map((wire, signalIndex) => {
                  const rowTop = rulerHeight + signalIndex * rowHeight;
                  const values = effectiveSamples.map(
                    (sample) => sample.values[wire.id]?.raw ?? '0',
                  );
                  const width = wire.width;
                  return (
                    <g key={wire.id}>
                      <rect
                        x="0"
                        y={rowTop}
                        width={signalColumnWidth}
                        height={rowHeight}
                        fill={signalIndex % 2 === 0 ? '#0b1220' : '#0a101c'}
                      />
                      <line
                        x1="0"
                        y1={rowTop + rowHeight}
                        x2={svgWidth}
                        y2={rowTop + rowHeight}
                        stroke="#1e293b"
                      />
                      <text
                        x="12"
                        y={rowTop + 18}
                        fill="#e2e8f0"
                        fontSize="11"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {(wire.label ?? wire.id).slice(0, 22)}
                      </text>
                      <text
                        x="12"
                        y={rowTop + 33}
                        fill="#64748b"
                        fontSize="9"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {width} bit
                      </text>
                      <path
                        d={waveformPath(values, width, rowTop, cellWidth * zoom)}
                        transform={`translate(${signalColumnWidth} 0)`}
                        fill={width > 1 ? '#164e63' : 'none'}
                        fillOpacity={width > 1 ? 0.55 : 0}
                        stroke="#22d3ee"
                        strokeWidth="1.5"
                        vectorEffect="non-scaling-stroke"
                      />
                      {width > 1 && values.map((raw, index) => {
                        const value = formatBusValue(raw, width, radix);
                        const x = signalColumnWidth + (index + 0.5) * cellWidth * zoom;
                        return (
                          <text
                            key={`value-${wire.id}-${index}`}
                            x={x}
                            y={rowTop + 25}
                            fill="#67e8f9"
                            fontSize="10"
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            textAnchor="middle"
                          >
                            {value}
                          </text>
                        );
                      })}
                    </g>
                  );
                })}

                {hoverX !== undefined && (
                  <line
                    x1={hoverX}
                    y1="0"
                    x2={hoverX}
                    y2={diagramHeight}
                    stroke="#facc15"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    pointerEvents="none"
                  />
                )}
              </svg>

              <div className="absolute left-2 top-2 flex max-w-[170px] flex-col gap-1">
                {watchedSignals.map((wire) => (
                  <button
                    key={`remove-${wire.id}`}
                    type="button"
                    onClick={() => toggleWatchWire(wire.id)}
                    className="pointer-events-auto flex items-center justify-between gap-2 rounded bg-slate-900/80 px-1.5 py-0.5 text-left text-[10px] text-slate-500 opacity-0 transition hover:text-slate-200 focus:opacity-100 focus:outline-none"
                    title={`Remove ${wire.label ?? wire.id} from watch list`}
                    aria-label={`Remove ${wire.label ?? wire.id} from watch list`}
                  >
                    <span>{wire.label ?? wire.id}</span>
                    <X size={11} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default WaveformDock;
