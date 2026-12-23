import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  CircleDot,
  Cpu,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  X,
} from 'lucide-react';
import type { SystolicDataflow } from '../../core/types';
import {
  getSystolicTotalCycles,
  simulateSystolicCycle,
  SYSTOLIC_WORKLOADS,
  type SystolicWorkload,
} from '../../core/vlsi/systolicArray';
import { useIdeStore } from '../../store/useIdeStore';

interface SystolicStudioProps {
  className?: string;
}

interface SelectedPe {
  row: number;
  col: number;
}

function clampCycle(cycle: number, totalCycles: number): number {
  return Math.max(0, Math.min(totalCycles, Math.round(cycle)));
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function getWorkloadLabel(workload: SystolicWorkload, locale: 'zh' | 'en'): string {
  return locale === 'zh' ? workload.nameZh : workload.name;
}

function getDataflowLabel(dataflow: SystolicDataflow, locale: 'zh' | 'en'): string {
  if (locale === 'zh') {
    return dataflow === 'weight-stationary' ? '权重驻留' : '输出驻留';
  }
  return dataflow === 'weight-stationary' ? 'Weight-Stationary' : 'Output-Stationary';
}

function metricCard(
  label: string,
  value: string,
  icon: typeof Activity,
  accent: string,
): React.ReactNode {
  const Icon = icon;
  return (
    <div className="min-w-0 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
      <div className="flex items-center gap-2 text-xs text-[var(--sf-muted)]">
        <Icon size={14} className={accent} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-2 truncate text-lg font-semibold tabular-nums text-[var(--sf-text)]">
        {value}
      </div>
    </div>
  );
}

export default function SystolicStudio({ className = '' }: SystolicStudioProps) {
  const locale = useIdeStore((state) => state.locale);
  const config = useIdeStore((state) => state.systolicConfig);
  const setSystolicConfig = useIdeStore((state) => state.setSystolicConfig);
  const [selectedPe, setSelectedPe] = useState<SelectedPe | null>(null);

  const workload = useMemo(
    () =>
      SYSTOLIC_WORKLOADS.find((item) => item.id === config.workloadId) ?? SYSTOLIC_WORKLOADS[0]!,
    [config.workloadId],
  );
  const totalCycles = getSystolicTotalCycles(workload.size);
  const cycle = clampCycle(config.cycle, totalCycles);
  const snapshot = useMemo(
    () => simulateSystolicCycle(workload.matrixA, workload.matrixB, config.dataflow, cycle),
    [workload, config.dataflow, cycle],
  );
  const running = config.running;
  const text = locale === 'zh';

  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => {
      setSystolicConfig({
        cycle: cycle >= totalCycles ? 0 : cycle + 1,
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [cycle, running, setSystolicConfig, totalCycles]);

  useEffect(() => {
    if (config.cycle !== cycle) setSystolicConfig({ cycle });
  }, [config.cycle, cycle, setSystolicConfig]);

  const changeWorkload = (workloadId: string) => {
    setSystolicConfig({ workloadId, cycle: 0, running: false });
    setSelectedPe(null);
  };

  const toggleDataflow = () => {
    setSystolicConfig({
      dataflow: config.dataflow === 'weight-stationary' ? 'output-stationary' : 'weight-stationary',
    });
  };

  const selectedState =
    selectedPe === null ? null : (snapshot.pes[selectedPe.row]?.[selectedPe.col] ?? null);

  const cell = 104;
  const gap = 8;
  const originX = 128;
  const originY = 90;
  const gridSize = workload.size * cell + (workload.size - 1) * gap;
  const svgWidth = originX + gridSize + 160;
  const svgHeight = originY + gridSize + 112;

  const renderMatrix = (
    title: string,
    matrix: number[][],
    compare: number[][],
    isGolden: boolean,
  ) => (
    <div className="min-w-0 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
      <h3 className="mb-2 text-xs font-semibold text-[var(--sf-muted)]">{title}</h3>
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${workload.size}, minmax(0, 1fr))` }}
      >
        {matrix.flatMap((row, rowIndex) =>
          row.map((value, colIndex) => {
            const matches = value === (compare[rowIndex]?.[colIndex] ?? 0);
            return (
              <div
                key={`${rowIndex}-${colIndex}`}
                className={`flex aspect-square min-w-0 items-center justify-center rounded-md border px-1 text-xs font-semibold tabular-nums ${
                  matches
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : isGolden
                      ? 'border-[var(--sf-border)] bg-[var(--sf-surface-2)] text-[var(--sf-text)]'
                      : 'border-rose-500/50 bg-rose-500/10 text-rose-400'
                }`}
                title={`${text ? '行' : 'Row'} ${rowIndex + 1}, ${text ? '列' : 'Col'} ${colIndex + 1}: ${value}`}
              >
                {value}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );

  return (
    <section
      className={`flex h-full min-h-0 flex-col gap-4 overflow-auto bg-[var(--sf-bg)] p-4 text-[var(--sf-text)] ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">
            {text ? '脉动阵列工作室' : 'Systolic Array Studio'}
          </h1>
          <p className="mt-1 text-xs text-[var(--sf-muted)]">
            {text
              ? '周期级数据流与矩阵乘法可视化'
              : 'Cycle-level dataflow and matrix multiplication visualization'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">{text ? '工作负载' : 'Workload'}</span>
            <select
              value={workload.id}
              onChange={(event) => changeWorkload(event.target.value)}
              className="appearance-none rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] py-2 pl-3 pr-9 text-sm text-[var(--sf-text)] outline-none focus:border-[var(--sf-accent)]"
            >
              {SYSTOLIC_WORKLOADS.map((item) => (
                <option key={item.id} value={item.id}>
                  {getWorkloadLabel(item, locale)}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--sf-muted)]"
              aria-hidden="true"
            />
          </label>
          <button
            type="button"
            onClick={toggleDataflow}
            className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2 text-sm text-[var(--sf-text)] transition hover:border-[var(--sf-accent)]"
            aria-label={text ? '切换数据流' : 'Toggle dataflow'}
          >
            {getDataflowLabel(config.dataflow, locale)}
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
        <button
          type="button"
          onClick={() => setSystolicConfig({ running: !running })}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--sf-accent)] px-3 py-2 text-sm font-medium text-white"
        >
          {running ? <Pause size={15} /> : <Play size={15} />}
          {running ? (text ? '暂停' : 'Pause') : text ? '运行' : 'Play'}
        </button>
        <button
          type="button"
          onClick={() => {
            setSystolicConfig({ cycle: Math.min(totalCycles, cycle + 1), running: false });
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-sm text-[var(--sf-text)]"
        >
          <StepForward size={15} />
          {text ? '单步' : 'Step'}
        </button>
        <button
          type="button"
          onClick={() => setSystolicConfig({ cycle: 0, running: false })}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-sm text-[var(--sf-text)]"
        >
          <RotateCcw size={15} />
          {text ? '复位' : 'Reset'}
        </button>
        <label className="ml-auto flex min-w-48 flex-1 items-center gap-3">
          <span className="shrink-0 text-xs text-[var(--sf-muted)]">{text ? '周期' : 'Cycle'}</span>
          <input
            type="range"
            min={0}
            max={totalCycles}
            value={cycle}
            onChange={(event) => {
              setSystolicConfig({ cycle: Number(event.target.value), running: false });
            }}
            className="min-w-20 flex-1 accent-[var(--sf-accent)]"
            aria-label={text ? '周期滑块' : 'Cycle scrubber'}
          />
          <span className="w-16 text-right text-xs tabular-nums text-[var(--sf-text)]">
            {cycle} / {totalCycles}
          </span>
        </label>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-h-80 overflow-auto rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-2">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="h-full min-h-80 w-full min-w-[620px]"
            role="img"
            aria-label={text ? '脉动阵列数据流图' : 'Systolic array dataflow diagram'}
          >
            <defs>
              <marker
                id="sf-arrow-right"
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
              >
                <path d="M0 0 L7 3.5 L0 7 Z" fill="var(--sf-muted)" />
              </marker>
              <marker
                id="sf-arrow-down"
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
              >
                <path d="M0 0 L7 3.5 L0 7 Z" fill="var(--sf-muted)" />
              </marker>
              <filter id="sf-glow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {Array.from({ length: workload.size }, (_, row) => {
              const y = originY + row * (cell + gap) + cell / 2;
              const value = snapshot.leftFeed[row] ?? 0;
              const active = value !== 0;
              return (
                <g key={`left-${row}`}>
                  <line
                    x1="92"
                    y1={y}
                    x2={originX - 10}
                    y2={y}
                    stroke="var(--sf-muted)"
                    strokeWidth="1.5"
                    markerEnd="url(#sf-arrow-right)"
                  />
                  <rect
                    x="12"
                    y={y - 14}
                    width="74"
                    height="28"
                    rx="14"
                    fill="var(--sf-surface-2)"
                    stroke={active ? 'var(--sf-accent)' : 'var(--sf-border)'}
                  />
                  <text x="49" y={y + 4} textAnchor="middle" fontSize="10" fill="var(--sf-muted)">
                    A{row} · {value}
                  </text>
                </g>
              );
            })}

            {Array.from({ length: workload.size }, (_, col) => {
              const x = originX + col * (cell + gap) + cell / 2;
              const value = snapshot.topFeed[col] ?? 0;
              const active = value !== 0;
              return (
                <g key={`top-${col}`}>
                  <line
                    x1={x}
                    y1="55"
                    x2={x}
                    y2={originY - 10}
                    stroke="var(--sf-muted)"
                    strokeWidth="1.5"
                    markerEnd="url(#sf-arrow-down)"
                  />
                  <rect
                    x={x - 35}
                    y="12"
                    width="70"
                    height="28"
                    rx="14"
                    fill="var(--sf-surface-2)"
                    stroke={active ? 'var(--sf-accent)' : 'var(--sf-border)'}
                  />
                  <text x={x} y="30" textAnchor="middle" fontSize="10" fill="var(--sf-muted)">
                    B{col} · {value}
                  </text>
                </g>
              );
            })}

            {snapshot.pes.map((row, rowIndex) =>
              row.map((pe, colIndex) => {
                const x = originX + colIndex * (cell + gap);
                const y = originY + rowIndex * (cell + gap);
                const selected = selectedPe?.row === rowIndex && selectedPe.col === colIndex;
                return (
                  <g
                    key={`pe-${rowIndex}-${colIndex}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${text ? '处理单元' : 'Processing element'} ${rowIndex}, ${colIndex}`}
                    onClick={() => setSelectedPe({ row: rowIndex, col: colIndex })}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedPe({ row: rowIndex, col: colIndex });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={cell}
                      height={cell}
                      rx="12"
                      fill={pe.active ? 'var(--sf-surface-2)' : 'var(--sf-surface)'}
                      stroke={
                        selected
                          ? 'var(--sf-accent)'
                          : pe.active
                            ? 'var(--sf-accent)'
                            : 'var(--sf-border)'
                      }
                      strokeWidth={selected ? 2.5 : 1.5}
                      filter={pe.active ? 'url(#sf-glow)' : undefined}
                    />
                    <text
                      x={x + 12}
                      y={y + 19}
                      fontSize="10"
                      fontWeight="600"
                      fill="var(--sf-muted)"
                    >
                      PE {rowIndex},{colIndex}
                    </text>
                    <text x={x + 12} y={y + 39} fontSize="10" fill="var(--sf-text)">
                      W {pe.weight} · A {pe.aIn}
                    </text>
                    <text x={x + 12} y={y + 56} fontSize="10" fill="var(--sf-text)">
                      B {pe.bIn} · Acc {pe.acc}
                    </text>
                    <circle
                      cx={x + cell - 13}
                      cy={y + 14}
                      r="4"
                      fill={pe.active ? 'var(--sf-accent)' : 'var(--sf-border)'}
                    />
                  </g>
                );
              }),
            )}

            {Array.from({ length: workload.size }, (_, row) => {
              const y = originY + row * (cell + gap) + cell / 2;
              return (
                <g key={`right-${row}`}>
                  <line
                    x1={originX + gridSize + 8}
                    y1={y}
                    x2={originX + gridSize + 44}
                    y2={y}
                    stroke="var(--sf-muted)"
                    strokeWidth="1.5"
                    markerEnd="url(#sf-arrow-right)"
                  />
                  <rect
                    x={originX + gridSize + 52}
                    y={y - 13}
                    width="74"
                    height="26"
                    rx="13"
                    fill="var(--sf-surface-2)"
                    stroke="var(--sf-border)"
                  />
                  <text
                    x={originX + gridSize + 89}
                    y={y + 4}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--sf-muted)"
                  >
                    {snapshot.rightOut[row] ?? 0}
                  </text>
                </g>
              );
            })}

            {Array.from({ length: workload.size }, (_, col) => {
              const x = originX + col * (cell + gap) + cell / 2;
              return (
                <g key={`bottom-${col}`}>
                  <line
                    x1={x}
                    y1={originY + gridSize + 8}
                    x2={x}
                    y2={originY + gridSize + 38}
                    stroke="var(--sf-muted)"
                    strokeWidth="1.5"
                    markerEnd="url(#sf-arrow-down)"
                  />
                  <rect
                    x={x - 30}
                    y={originY + gridSize + 46}
                    width="60"
                    height="26"
                    rx="13"
                    fill="var(--sf-surface-2)"
                    stroke="var(--sf-border)"
                  />
                  <text
                    x={x}
                    y={originY + gridSize + 63}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--sf-muted)"
                  >
                    {snapshot.bottomOut[col] ?? 0}
                  </text>
                </g>
              );
            })}
            <text x={originX + gridSize + 52} y={originY - 12} fontSize="10" fill="var(--sf-muted)">
              {text ? '输出' : 'Output'}
            </text>
          </svg>
        </div>

        <aside className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {metricCard(
              text ? '周期' : 'Cycle',
              `${cycle} / ${totalCycles}`,
              Activity,
              'text-sky-400',
            )}
            {metricCard(
              text ? '利用率' : 'Utilization',
              `${snapshot.utilizationPct.toFixed(1)}%`,
              Cpu,
              'text-violet-400',
            )}
            {metricCard(
              text ? 'MAC 总数' : 'Total MACs',
              formatNumber(snapshot.macOpsTotal),
              CircleDot,
              'text-amber-400',
            )}
            <div className="min-w-0 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
              <div className="flex items-center gap-2 text-xs text-[var(--sf-muted)]">
                {snapshot.verified ? (
                  <Check size={14} className="text-emerald-400" />
                ) : (
                  <X size={14} className="text-amber-400" />
                )}
                <span>{text ? '黄金结果验证' : 'Golden verification'}</span>
              </div>
              <div
                className={`mt-2 text-sm font-semibold ${snapshot.verified ? 'text-emerald-400' : 'text-amber-400'}`}
              >
                {snapshot.verified ? 'PASS' : text ? '计算中' : 'Computing'}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                {text ? '输出矩阵对比' : 'Output Matrix Comparison'}
              </h2>
              {snapshot.verified && (
                <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-400">
                  PASS
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {renderMatrix(
                text ? '输出' : 'Output',
                snapshot.outputMatrix,
                snapshot.goldenMatrix,
                false,
              )}
              {renderMatrix(
                text ? '黄金值' : 'Golden',
                snapshot.goldenMatrix,
                snapshot.goldenMatrix,
                true,
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
            <h2 className="mb-3 text-sm font-semibold">
              {text ? '处理单元详情' : 'Selected PE Details'}
            </h2>
            {selectedState && selectedPe ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <span className="text-[var(--sf-muted)]">{text ? '位置' : 'Position'}</span>
                <span className="text-right font-mono">
                  [{selectedPe.row}, {selectedPe.col}]
                </span>
                <span className="text-[var(--sf-muted)]">Weight</span>
                <span className="text-right font-mono">{selectedState.weight}</span>
                <span className="text-[var(--sf-muted)]">A in</span>
                <span className="text-right font-mono">{selectedState.aIn}</span>
                <span className="text-[var(--sf-muted)]">B in</span>
                <span className="text-right font-mono">{selectedState.bIn}</span>
                <span className="text-[var(--sf-muted)]">Accumulator</span>
                <span className="text-right font-mono">{selectedState.acc}</span>
                <span className="text-[var(--sf-muted)]">{text ? '状态' : 'State'}</span>
                <span
                  className={`text-right font-medium ${selectedState.active ? 'text-[var(--sf-accent)]' : 'text-[var(--sf-muted)]'}`}
                >
                  {selectedState.active ? (text ? '活动' : 'Active') : text ? '空闲' : 'Idle'}
                </span>
              </div>
            ) : (
              <p className="text-xs text-[var(--sf-muted)]">
                {text
                  ? '点击阵列中的 PE 查看详细状态。'
                  : 'Click a PE tile in the array to inspect its state.'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 px-1 text-[10px] text-[var(--sf-muted)]">
            <ArrowRight size={12} />
            <span>{text ? 'A 数据向右传播' : 'A data flows right'}</span>
            <ArrowDown size={12} />
            <span>{text ? 'B 数据向下传播' : 'B data flows down'}</span>
          </div>
        </aside>
      </div>
    </section>
  );
}
