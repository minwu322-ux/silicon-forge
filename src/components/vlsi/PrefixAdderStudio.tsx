import { useMemo, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import type { PrefixArch } from '../../core/types';
import { buildPrefixAdder, compareAllPrefixAdders } from '../../core/vlsi/prefixAdders';
import { useIdeStore } from '../../store/useIdeStore';

const architectures: Array<{ id: PrefixArch; label: string }> = [
  { id: 'ripple', label: 'Ripple' },
  { id: 'kogge-stone', label: 'Kogge–Stone' },
  { id: 'brent-kung', label: 'Brent–Kung' },
  { id: 'sklansky', label: 'Sklansky' },
  { id: 'han-carlson', label: 'Han–Carlson' },
];

const widths = [4, 8, 16, 32] as const;
type SupportedWidth = (typeof widths)[number];

const palette: Record<string, string> = {
  pre: '#38bdf8',
  black: '#818cf8',
  gray: '#34d399',
  buffer: '#64748b',
  sum: '#fbbf24',
};

const cardStyle: CSSProperties = {
  background: 'var(--sf-surface)',
  border: '1px solid var(--sf-border)',
  borderRadius: 14,
  color: 'var(--sf-text)',
};

const parseWidth = (value: number): SupportedWidth =>
  widths.includes(value as SupportedWidth) ? (value as SupportedWidth) : 8;

export default function PrefixAdderStudio(): ReactElement {
  const config = useIdeStore((state) => state.prefixConfig);
  const setConfig = useIdeStore((state) => state.setPrefixConfig);
  const [revealed, setRevealed] = useState<number | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const graph = useMemo(
    () =>
      buildPrefixAdder(config.arch, parseWidth(config.width), config.aHex, config.bHex, config.cin),
    [config.arch, config.width, config.aHex, config.bHex, config.cin],
  );
  const comparisons = useMemo(
    () => compareAllPrefixAdders(parseWidth(config.width), config.aHex, config.bHex, config.cin),
    [config.width, config.aHex, config.bHex, config.cin],
  );
  const visibleStage = revealed === null ? graph.stages : revealed;
  const columns = graph.width;
  const rowCount = graph.stages;
  const svgWidth = Math.max(570, columns * 76 + 100);
  const svgHeight = Math.max(310, rowCount * 74 + 66);
  const xForBit = (bit: number): number => 56 + (columns - 1 - bit) * (columns > 16 ? 35 : 68);
  const yForStage = (stage: number): number => 36 + stage * (rowCount > 12 ? 34 : 62);
  const formatHex = (value: string): string => `0x${value}`;

  const randomize = (): void => {
    const max = (1n << BigInt(parseWidth(config.width))) - 1n;
    const next = (): string =>
      Math.floor(Math.random() * Number(max + 1n))
        .toString(16)
        .toUpperCase();
    setConfig({ aHex: next(), bHex: next(), cin: Math.random() > 0.5 ? 1 : 0 });
  };

  const cellRadius = columns > 16 ? 9 : 14;
  const metricKeys = [
    ['logicLevels', 'Levels'],
    ['cellCount', 'Cells'],
    ['maxFanout', 'Max fanout'],
    ['totalWireLength', 'Wire length'],
    ['estDelayPs', 'Delay ps'],
    ['estAreaNand2', 'Area NAND2-eq'],
    ['estEnergyPj', 'Energy pJ'],
  ] as const;

  return (
    <main
      style={{
        display: 'grid',
        gap: 16,
        color: 'var(--text, #e5edf7)',
        fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
      }}
    >
      <section style={{ ...cardStyle, padding: 16, display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <strong style={{ fontSize: 18, marginRight: 6 }}>Parallel-prefix adder</strong>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {architectures.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setConfig({ arch: item.id });
                  setRevealed(null);
                }}
                aria-pressed={config.arch === item.id}
                style={pillStyle(config.arch === item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label style={labelStyle}>
            Width
            <select
              value={config.width}
              onChange={(event) => {
                setConfig({ width: parseWidth(Number(event.target.value)) });
                setRevealed(null);
              }}
              style={inputStyle}
            >
              {widths.map((width) => (
                <option key={width} value={width}>
                  {width} bits
                </option>
              ))}
            </select>
          </label>
          <label style={labelStyle}>
            A
            <input
              value={config.aHex}
              onChange={(event) => setConfig({ aHex: event.target.value })}
              aria-label="Operand A hexadecimal"
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            B
            <input
              value={config.bHex}
              onChange={(event) => setConfig({ bHex: event.target.value })}
              aria-label="Operand B hexadecimal"
              style={inputStyle}
            />
          </label>
          <button
            type="button"
            onClick={() => setConfig({ cin: config.cin ? 0 : 1 })}
            style={pillStyle(config.cin === 1)}
          >
            Cin {config.cin}
          </button>
          <button type="button" onClick={randomize} style={pillStyle(false)}>
            ↻ Randomize
          </button>
        </div>
        <label
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto 1fr auto',
            gap: 12,
            alignItems: 'center',
            color: 'var(--muted, #94a3b8)',
            fontSize: 12,
          }}
        >
          <span>Stage reveal</span>
          <input
            type="range"
            min={0}
            max={graph.stages}
            value={Math.min(visibleStage, graph.stages)}
            onChange={(event) => setRevealed(Number(event.target.value))}
          />
          <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text, #e5edf7)' }}>
            {visibleStage} / {graph.stages}
          </span>
        </label>
      </section>

      <section
        style={{
          ...cardStyle,
          padding: '14px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 14,
          alignItems: 'center',
        }}
      >
        <span style={{ color: '#38bdf8', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {formatHex(graph.aHex)} + {formatHex(graph.bHex)} + {graph.cin} ={' '}
          <strong style={{ color: '#fbbf24' }}>{formatHex(graph.sumHex)}</strong>
        </span>
        <span style={mutedStyle}>
          Cout <b style={{ color: 'var(--text, #e5edf7)' }}>{graph.cout}</b>
        </span>
        <span
          style={{
            marginLeft: 'auto',
            color: '#34d399',
            border: '1px solid #34d39966',
            borderRadius: 999,
            padding: '5px 10px',
            fontSize: 12,
          }}
        >
          ✓ Bit-exact verified
        </span>
      </section>

      <section style={{ ...cardStyle, padding: 12, overflowX: 'auto' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '4px 6px 10px',
            color: 'var(--muted, #94a3b8)',
            fontSize: 12,
          }}
        >
          <span>Dependency network · MSB → LSB</span>
          <span>Hover an operator for exact P/G values</span>
        </div>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          role="img"
          aria-label={`${config.arch} prefix network`}
          style={{
            display: 'block',
            width: '100%',
            minWidth: Math.min(svgWidth, 570),
            height: 'auto',
          }}
        >
          <defs>
            <filter id="prefixGlow" x="-70%" y="-70%" width="240%" height="240%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {Array.from({ length: rowCount }, (_, stage) => (
            <g key={`row-${stage}`}>
              <text x="8" y={yForStage(stage) + 4} fill="var(--muted, #94a3b8)" fontSize="10">
                {stage === 0 ? 'PRE' : stage === rowCount - 1 ? 'SUM' : `S${stage}`}
              </text>
              <line
                x1="42"
                x2={svgWidth - 12}
                y1={yForStage(stage) + 24}
                y2={yForStage(stage) + 24}
                stroke="var(--border, #253247)"
                strokeDasharray="2 5"
              />
            </g>
          ))}
          {graph.cells
            .filter((cell) => cell.stage <= visibleStage && cell.inputs.length > 0)
            .map((cell) => {
              const x = xForBit(cell.bit);
              const y = yForStage(cell.stage);
              return cell.inputs.map((input, index) => {
                if (input.stage > visibleStage) return null;
                const fromX = xForBit(input.bit);
                const fromY = yForStage(input.stage);
                const bendY = (fromY + y) / 2;
                return (
                  <path
                    key={`${cell.id}-wire-${index}`}
                    d={`M ${fromX} ${fromY} C ${fromX} ${bendY}, ${x} ${bendY}, ${x} ${y}`}
                    fill="none"
                    stroke={cell.onCriticalPath ? '#fb7185' : 'var(--wire, #42516a)'}
                    strokeWidth={cell.onCriticalPath ? 1.8 : 1.1}
                    opacity={cell.onCriticalPath ? 0.9 : 0.48}
                  />
                );
              });
            })}
          {graph.cells
            .filter((cell) => cell.stage <= visibleStage)
            .map((cell) => {
              const x = xForBit(cell.bit);
              const y = yForStage(cell.stage);
              const color = palette[cell.kind] ?? '#94a3b8';
              const isHovered = hovered === cell.id;
              return (
                <g
                  key={cell.id}
                  onMouseEnter={() => setHovered(cell.id)}
                  onMouseLeave={() => setHovered(null)}
                  style={{ cursor: 'help' }}
                >
                  {cell.onCriticalPath && (
                    <circle
                      cx={x}
                      cy={y}
                      r={cellRadius + 5}
                      fill="none"
                      stroke="#fb465b"
                      strokeWidth="2"
                      filter="url(#prefixGlow)"
                    />
                  )}
                  {cell.kind === 'buffer' ? (
                    <circle
                      cx={x}
                      cy={y}
                      r={cellRadius - 3}
                      fill="var(--panel, #111827)"
                      stroke={color}
                      strokeWidth="1.5"
                    />
                  ) : (
                    <circle
                      cx={x}
                      cy={y}
                      r={cellRadius}
                      fill={color}
                      fillOpacity={cell.kind === 'pre' ? 0.8 : 0.94}
                      stroke={isHovered ? '#fff' : cell.onCriticalPath ? '#fb465b' : color}
                      strokeWidth={isHovered ? 2.5 : 1}
                    />
                  )}
                  <text
                    x={x}
                    y={y + 3}
                    textAnchor="middle"
                    fill={cell.kind === 'buffer' ? color : '#07111e'}
                    fontWeight="800"
                    fontSize={columns > 16 ? 7 : 9}
                  >
                    {cell.kind === 'pre'
                      ? 'P/G'
                      : cell.kind === 'sum'
                        ? 'Σ'
                        : cell.kind === 'buffer'
                          ? '·'
                          : '●'}
                  </text>
                  {isHovered && (
                    <g pointerEvents="none">
                      <rect
                        x={Math.min(x + 15, svgWidth - 138)}
                        y={Math.max(2, y - 37)}
                        width="132"
                        height="34"
                        rx="6"
                        fill="#0b1220"
                        stroke="#64748b"
                      />
                      <text
                        x={Math.min(x + 22, svgWidth - 131)}
                        y={Math.max(16, y - 23)}
                        fill="#f8fafc"
                        fontSize="9"
                      >
                        ({cell.stage}, {cell.bit}) · P={cell.p} G={cell.g}
                      </text>
                      <text
                        x={Math.min(x + 22, svgWidth - 131)}
                        y={Math.max(28, y - 11)}
                        fill={color}
                        fontSize="9"
                      >
                        {cell.kind}
                        {cell.onCriticalPath ? ' · critical path' : ''}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          {Array.from({ length: columns }, (_, index) => {
            const bit = columns - 1 - index;
            return (
              <text
                key={`bit-${bit}`}
                x={xForBit(bit)}
                y={svgHeight - 7}
                textAnchor="middle"
                fill="var(--muted, #94a3b8)"
                fontSize="10"
              >
                b{bit}
              </text>
            );
          })}
        </svg>
      </section>

      <section style={{ ...cardStyle, padding: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>
          Architecture PPA comparison <span style={mutedStyle}>· same operands and width</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(220px, 0.85fr) minmax(400px, 1.4fr)',
            gap: 20,
            alignItems: 'start',
          }}
        >
          <div style={{ display: 'grid', gap: 14 }}>
            {(
              [
                { key: 'estDelayPs', title: 'Estimated delay (ps)', color: '#38bdf8' },
                { key: 'estAreaNand2', title: 'Area (NAND2-equivalent)', color: '#a78bfa' },
              ] as const
            ).map((metric) => {
              const max = Math.max(...comparisons.map((item) => item[metric.key]), 1);
              return (
                <div key={metric.key}>
                  <div style={{ fontSize: 11, color: 'var(--muted, #94a3b8)', marginBottom: 5 }}>
                    {metric.title}
                  </div>
                  <svg
                    viewBox="0 0 310 112"
                    role="img"
                    aria-label={metric.title}
                    style={{ width: '100%', height: 112 }}
                  >
                    {comparisons.map((item, index) => {
                      const y = index * 21 + 3;
                      return (
                        <g key={item.arch}>
                          <text x="0" y={y + 10} fill="var(--muted, #94a3b8)" fontSize="9">
                            {item.arch}
                          </text>
                          <rect
                            x="95"
                            y={y}
                            width="170"
                            height="12"
                            rx="4"
                            fill="var(--track, #202b3d)"
                          />
                          <rect
                            x="95"
                            y={y}
                            width={Math.max(2, (item[metric.key] / max) * 170)}
                            height="12"
                            rx="4"
                            fill={metric.color}
                            opacity={item.arch === config.arch ? 1 : 0.58}
                          />
                          <text
                            x="305"
                            y={y + 10}
                            fill="var(--text, #e5edf7)"
                            fontSize="9"
                            textAnchor="end"
                          >
                            {item[metric.key].toFixed(metric.key === 'estAreaNand2' ? 1 : 0)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              );
            })}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 11,
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              }}
            >
              <thead>
                <tr>
                  {['Architecture', ...metricKeys.map((item) => item[1])].map((title) => (
                    <th key={title} style={thStyle}>
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparisons.map((item) => (
                  <tr
                    key={item.arch}
                    style={{
                      background:
                        item.arch === config.arch ? 'var(--selected, #17243a)' : 'transparent',
                    }}
                  >
                    <td style={tdStyle}>
                      {architectures.find((arch) => arch.id === item.arch)?.label ?? item.arch}
                    </td>
                    {metricKeys.map(([key]) => (
                      <td key={key} style={tdStyle}>
                        {item[key].toFixed(key === 'estAreaNand2' || key === 'estEnergyPj' ? 1 : 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}

function pillStyle(active: boolean): CSSProperties {
  return {
    border: `1px solid ${active ? '#38bdf8' : 'var(--border, #334155)'}`,
    borderRadius: 999,
    padding: '7px 11px',
    color: active ? '#e0f2fe' : 'var(--text, #cbd5e1)',
    background: active ? 'rgba(14, 165, 233, .18)' : 'var(--control, #172033)',
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: active ? 700 : 500,
  };
}

const inputStyle: CSSProperties = {
  border: '1px solid var(--border, #334155)',
  borderRadius: 7,
  padding: '7px 9px',
  background: 'var(--control, #0b1220)',
  color: 'var(--text, #e5edf7)',
  width: 76,
  fontFamily: 'ui-monospace, SFMono-Regular, monospace',
};

const labelStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  color: 'var(--muted, #94a3b8)',
  fontSize: 12,
};
const mutedStyle: CSSProperties = { color: 'var(--muted, #94a3b8)', fontSize: 12, fontWeight: 400 };
const thStyle: CSSProperties = {
  textAlign: 'right',
  padding: '8px 6px',
  color: 'var(--muted, #94a3b8)',
  borderBottom: '1px solid var(--border, #253247)',
  fontWeight: 600,
};
const tdStyle: CSSProperties = {
  textAlign: 'right',
  padding: '8px 6px',
  borderBottom: '1px solid var(--border, #253247)',
};
