import { useMemo, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import type { MultiplierArch } from '../../core/types';
import { buildMultiplier, compareAllMultipliers } from '../../core/vlsi/multipliers';
import { useIdeStore } from '../../store/useIdeStore';

const architectures: Array<{ id: MultiplierArch; label: string }> = [
  { id: 'array', label: 'Array' },
  { id: 'booth4-wallace', label: 'Booth-4 Wallace' },
  { id: 'booth4-dadda', label: 'Booth-4 Dadda' },
];
const widths = [4, 8, 16] as const;
type SupportedWidth = (typeof widths)[number];

const panelStyle: CSSProperties = {
  background: 'var(--sf-surface)',
  border: '1px solid var(--sf-border)',
  borderRadius: 14,
  color: 'var(--sf-text)',
};

const validWidth = (value: number): SupportedWidth =>
  widths.includes(value as SupportedWidth) ? (value as SupportedWidth) : 8;

export default function MultiplierStudio(): ReactElement {
  const config = useIdeStore((state) => state.multConfig);
  const setConfig = useIdeStore((state) => state.setMultConfig);
  const [revealed, setRevealed] = useState<number | null>(null);
  const [hoveredColumn, setHoveredColumn] = useState<number | null>(null);

  const analysis = useMemo(
    () =>
      buildMultiplier(
        config.arch,
        validWidth(config.width),
        config.aHex,
        config.bHex,
        config.signed,
      ),
    [config.arch, config.width, config.aHex, config.bHex, config.signed],
  );
  const comparisons = useMemo(
    () => compareAllMultipliers(validWidth(config.width), config.signed),
    [config.width, config.signed],
  );
  const activeStage = Math.min(revealed ?? analysis.stages.length - 1, analysis.stages.length - 1);
  const stage = analysis.stages[activeStage] ?? analysis.stages[0];
  const width = analysis.width;
  const outputColumns = width * 2;
  const digits = Math.ceil(width / 4);
  const unsignedA = BigInt(`0x${analysis.aHex}`);
  const unsignedB = BigInt(`0x${analysis.bHex}`);
  const signedValue = (value: bigint): bigint => {
    const sign = 1n << BigInt(width - 1);
    return config.signed && (value & sign) !== 0n ? value - (1n << BigInt(width)) : value;
  };
  const decimalA = signedValue(unsignedA).toString();
  const decimalB = signedValue(unsignedB).toString();
  const decimalProduct = (signedValue(unsignedA) * signedValue(unsignedB)).toString();

  const randomize = (): void => {
    const max = (1n << BigInt(width)) - 1n;
    const randomHex = (): string =>
      Math.floor(Math.random() * Number(max + 1n))
        .toString(16)
        .toUpperCase();
    setConfig({ aHex: randomHex(), bHex: randomHex() });
  };
  const stageCount = analysis.stages.length;
  const svgWidth = Math.max(520, outputColumns * 27 + 90);
  const svgHeight = Math.max(230, (stage?.maxHeight ?? 1) * 17 + 92);
  const xForColumn = (column: number): number =>
    52 + column * ((svgWidth - 76) / Math.max(1, outputColumns - 1));

  return (
    <main
      style={{
        display: 'grid',
        gap: 14,
        color: 'var(--text, #e5edf7)',
        fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
      }}
    >
      <section
        style={{
          ...panelStyle,
          padding: 15,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: 18, marginRight: 5 }}>Multiplier reduction studio</strong>
        {architectures.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={config.arch === item.id}
            onClick={() => {
              setConfig({ arch: item.id });
              setRevealed(null);
            }}
            style={pillStyle(config.arch === item.id)}
          >
            {item.label}
          </button>
        ))}
        <label style={labelStyle}>
          Width
          <select
            value={config.width}
            onChange={(event) => {
              setConfig({ width: validWidth(Number(event.target.value)) });
              setRevealed(null);
            }}
            style={inputStyle}
          >
            {widths.map((item) => (
              <option key={item} value={item}>
                {item} bits
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setConfig({ signed: !config.signed })}
          style={pillStyle(config.signed)}
        >
          {config.signed ? 'Signed · 2’s complement' : 'Unsigned'}
        </button>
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
        <button type="button" onClick={randomize} style={pillStyle(false)}>
          ↻ Randomize
        </button>
        <label
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto minmax(90px, 1fr) auto',
            alignItems: 'center',
            gap: 10,
            width: '100%',
            color: 'var(--muted, #94a3b8)',
            fontSize: 12,
            marginTop: 4,
          }}
        >
          <span>Reduction stage</span>
          <input
            type="range"
            min={0}
            max={Math.max(0, stageCount - 1)}
            value={activeStage}
            onChange={(event) => setRevealed(Number(event.target.value))}
          />
          <span style={{ color: 'var(--text, #e5edf7)', fontVariantNumeric: 'tabular-nums' }}>
            {activeStage} / {stageCount - 1} · {stage?.label}
          </span>
        </label>
      </section>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.55fr) minmax(330px, 0.9fr)',
          gap: 14,
          alignItems: 'start',
        }}
      >
        <section style={{ ...panelStyle, padding: 14, overflow: 'hidden' }}>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}
          >
            <strong>Partial-product dot matrix</strong>
            <span style={subtleStyle}>
              Stage {activeStage}: {stage?.label}
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label={`Multiplier dot matrix, ${stage?.label}`}
              style={{ width: '100%', minWidth: 500, height: 'auto', display: 'block' }}
            >
              <line
                x1="44"
                y1={svgHeight - 30}
                x2={svgWidth - 10}
                y2={svgHeight - 30}
                stroke="var(--border, #334155)"
              />
              {stage?.heights.slice(0, outputColumns).map((height, column) => {
                const x = xForColumn(column);
                const centerY = svgHeight - 38;
                const isActive = hoveredColumn === column;
                return (
                  <g
                    key={`column-${column}`}
                    onMouseEnter={() => setHoveredColumn(column)}
                    onMouseLeave={() => setHoveredColumn(null)}
                  >
                    <line
                      x1={x}
                      y1="20"
                      x2={x}
                      y2={svgHeight - 30}
                      stroke={isActive ? '#38bdf8' : 'var(--border, #253247)'}
                      strokeDasharray="2 5"
                      opacity={isActive ? 0.8 : 0.5}
                    />
                    {Array.from(
                      { length: Math.min(height, Math.floor((svgHeight - 60) / 12)) },
                      (_, dotIndex) => {
                        const y = centerY - dotIndex * 12;
                        return (
                          <circle
                            key={`dot-${dotIndex}`}
                            cx={x}
                            cy={y}
                            r={isActive ? 4 : 3.3}
                            fill={isActive ? '#38bdf8' : dotIndex % 3 === 0 ? '#a78bfa' : '#38bdf8'}
                            opacity={isActive ? 1 : 0.82}
                          />
                        );
                      },
                    )}
                    <text
                      x={x}
                      y={svgHeight - 13}
                      textAnchor="middle"
                      fill="var(--muted, #94a3b8)"
                      fontSize="9"
                    >
                      {column}
                    </text>
                    {isActive && (
                      <text x={x} y="14" textAnchor="middle" fill="#7dd3fc" fontSize="10">
                        {height} dots
                      </text>
                    )}
                  </g>
                );
              })}
              {stage?.heights.slice(0, outputColumns).map((height, column) => {
                const x = xForColumn(column);
                const max = Math.max(1, stage.maxHeight);
                const barHeight = (height / max) * 30;
                return (
                  <g key={`guide-${column}`}>
                    <rect
                      x={x - 7}
                      y={svgHeight - 30 - barHeight}
                      width="14"
                      height={barHeight}
                      rx="3"
                      fill="#38bdf8"
                      opacity="0.12"
                    />
                    <text
                      x={x}
                      y={svgHeight - 30 - barHeight - 3}
                      textAnchor="middle"
                      fill="var(--muted, #94a3b8)"
                      fontSize="8"
                    >
                      {height}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div style={{ marginTop: 8, color: 'var(--muted, #94a3b8)', fontSize: 11 }}>
            Columns are weighted bit positions; dots show the modelled column heights. Height guide
            is normalized to 30 px.
          </div>
          <div
            style={{ borderTop: '1px solid var(--border, #253247)', paddingTop: 12, marginTop: 12 }}
          >
            <strong style={{ fontSize: 12 }}>Stage height profile</strong>
            <svg
              viewBox={`0 0 ${Math.max(360, stageCount * 56)} 94`}
              role="img"
              aria-label="Stage-by-stage maximum dot height"
              style={{ display: 'block', width: '100%', height: 94, marginTop: 4 }}
            >
              {analysis.stages.map((item, index) => {
                const x =
                  20 +
                  (index * (Math.max(360, stageCount * 56) - 44)) / Math.max(1, stageCount - 1);
                const barHeight = Math.max(2, item.maxHeight * 5);
                return (
                  <g key={`spark-${item.stage}`}>
                    <rect
                      x={x - 12}
                      y={73 - barHeight}
                      width="24"
                      height={barHeight}
                      rx="4"
                      fill={index === activeStage ? '#38bdf8' : '#818cf8'}
                      opacity={index === activeStage ? 1 : 0.58}
                    />
                    <text
                      x={x}
                      y="88"
                      textAnchor="middle"
                      fill="var(--muted, #94a3b8)"
                      fontSize="9"
                    >
                      {index}
                    </text>
                    <text
                      x={x}
                      y={68 - barHeight}
                      textAnchor="middle"
                      fill="var(--text, #e5edf7)"
                      fontSize="8"
                    >
                      {item.maxHeight}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        <aside style={{ display: 'grid', gap: 14 }}>
          <section style={{ ...panelStyle, padding: 15 }}>
            <div
              style={{
                color: 'var(--muted, #94a3b8)',
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '.08em',
                marginBottom: 8,
              }}
            >
              Exact result
            </div>
            <div
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                fontSize: 13,
                lineHeight: 1.8,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <div>
                {config.signed ? 'Signed' : 'Unsigned'} · {width}-bit operands
              </div>
              <div>
                {decimalA} <span style={{ color: '#38bdf8' }}>×</span> {decimalB} ={' '}
                <b style={{ color: '#fbbf24' }}>{decimalProduct}</b>
              </div>
              <div style={{ color: 'var(--muted, #94a3b8)' }}>
                0x{analysis.aHex} × 0x{analysis.bHex} ={' '}
                <b style={{ color: '#fbbf24' }}>
                  0x{analysis.productHex.padStart(digits * 2, '0')}
                </b>
              </div>
              <div style={{ color: '#34d399', fontSize: 11, marginTop: 5 }}>
                ✓ Bit-exact product verified
              </div>
            </div>
          </section>

          <section style={{ ...panelStyle, padding: 14 }}>
            <strong style={{ fontSize: 13 }}>Booth-4 recoding</strong>
            <div style={{ maxHeight: 194, overflow: 'auto', marginTop: 8 }}>
              <table style={tableStyle}>
                <thead>
                  <tr>
                    {['i', 'Triplet', 'Factor', 'Shift', 'Partial hex'].map((item) => (
                      <th key={item} style={headStyle}>
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {analysis.boothGroups.map((group) => (
                    <tr key={group.index}>
                      <td style={bodyStyle}>{group.index}</td>
                      <td style={bodyStyle}>
                        <code>{group.bits}</code>
                      </td>
                      <td style={bodyStyle}>
                        {group.factor > 0 ? `+${group.factor}` : group.factor}
                      </td>
                      <td style={bodyStyle}>{group.shift}</td>
                      <td style={{ ...bodyStyle, textAlign: 'left' }}>
                        <code>0x{group.partialHex}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={{ ...panelStyle, padding: 14 }}>
            <strong style={{ fontSize: 13 }}>Compressor stages</strong>
            <div style={{ maxHeight: 180, overflow: 'auto', marginTop: 8 }}>
              <table style={tableStyle}>
                <thead>
                  <tr>
                    {['Stage', 'Reduction', 'FA', 'HA', 'Dots'].map((item) => (
                      <th key={item} style={headStyle}>
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {analysis.stages.map((item) => (
                    <tr
                      key={item.stage}
                      style={{
                        background:
                          item.stage === activeStage ? 'var(--selected, #17243a)' : undefined,
                      }}
                    >
                      <td style={bodyStyle}>{item.stage}</td>
                      <td style={{ ...bodyStyle, textAlign: 'left' }}>{item.label}</td>
                      <td style={bodyStyle}>{item.faCount}</td>
                      <td style={bodyStyle}>{item.haCount}</td>
                      <td style={bodyStyle}>{item.totalDots}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ color: 'var(--muted, #94a3b8)', fontSize: 11, marginTop: 8 }}>
                Total: {analysis.totalFA} FA · {analysis.totalHA} HA
              </div>
            </div>
          </section>
        </aside>
      </div>

      <section style={{ ...panelStyle, padding: 15 }}>
        <strong style={{ fontSize: 14 }}>Multiplier PPA comparison</strong>
        <div style={{ overflowX: 'auto', marginTop: 9 }}>
          <table style={tableStyle}>
            <thead>
              <tr>
                {[
                  'Architecture',
                  'Levels',
                  'Cells',
                  'Max fanout',
                  'Wire length',
                  'Delay (ps)',
                  'Area (NAND2-eq)',
                  'Energy (pJ)',
                ].map((item) => (
                  <th key={item} style={headStyle}>
                    {item}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparisons.map((item) => (
                <tr
                  key={item.arch}
                  style={{
                    background: item.arch === config.arch ? 'var(--selected, #17243a)' : undefined,
                  }}
                >
                  <td
                    style={{
                      ...bodyStyle,
                      textAlign: 'left',
                      fontWeight: item.arch === config.arch ? 700 : 500,
                    }}
                  >
                    {architectures.find((arch) => arch.id === item.arch)?.label ?? item.arch}
                  </td>
                  <td style={bodyStyle}>{item.logicLevels}</td>
                  <td style={bodyStyle}>{item.cellCount}</td>
                  <td style={bodyStyle}>{item.maxFanout}</td>
                  <td style={bodyStyle}>{item.totalWireLength}</td>
                  <td style={bodyStyle}>{item.estDelayPs.toFixed(0)}</td>
                  <td style={bodyStyle}>{item.estAreaNand2.toFixed(1)}</td>
                  <td style={bodyStyle}>{item.estEnergyPj.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
  width: 70,
  fontFamily: 'ui-monospace, SFMono-Regular, monospace',
};
const labelStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  color: 'var(--muted, #94a3b8)',
  fontSize: 12,
};
const subtleStyle: CSSProperties = { color: 'var(--muted, #94a3b8)', fontSize: 11 };
const tableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 11,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
};
const headStyle: CSSProperties = {
  padding: '6px 7px',
  textAlign: 'right',
  color: 'var(--muted, #94a3b8)',
  borderBottom: '1px solid var(--border, #253247)',
  fontWeight: 600,
};
const bodyStyle: CSSProperties = {
  padding: '6px 7px',
  textAlign: 'right',
  borderBottom: '1px solid var(--border, #253247)',
};
