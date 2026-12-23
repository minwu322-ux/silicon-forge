import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { RISCV_PROGRAMS, simulateRiscvCycles } from '../../core/vlsi/riscvPipeline';
import { useIdeStore } from '../../store/useIdeStore';

const STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'] as const;

export default function RiscvStudio() {
  const config = useIdeStore((s) => s.riscvConfig);
  const update = useIdeStore((s) => s.setRiscvConfig);
  const preset = RISCV_PROGRAMS.find((p) => p.id === config.programId) ?? RISCV_PROGRAMS[0]!;
  const [source, setSource] = useState(preset.source);
  const [playing, setPlaying] = useState(false);

  const snapshots = useMemo(
    () => simulateRiscvCycles(source, 80, preset.initMem, config.forwarding),
    [source, preset, config.forwarding],
  );
  const maxIdx = Math.max(0, snapshots.length - 1);
  const safeIdx = Math.min(config.cycle, maxIdx);
  const current = snapshots[safeIdx];

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const next = config.cycle + 1;
      if (next > maxIdx) {
        setPlaying(false);
        return;
      }
      update({ cycle: next });
    }, 450);
    return () => window.clearInterval(timer);
  }, [playing, config.cycle, maxIdx, update]);

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">RISC-V 5-Stage Pipeline Studio</h1>
          <p className="text-xs text-[var(--sf-muted)]">{preset.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={config.programId}
            onChange={(e) => {
              const selected = RISCV_PROGRAMS.find((p) => p.id === e.target.value);
              setPlaying(false);
              update({ programId: e.target.value, cycle: 0 });
              if (selected) setSource(selected.source);
            }}
            className="rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-1.5"
          >
            {RISCV_PROGRAMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-1.5">
            <input
              type="checkbox"
              checked={config.forwarding}
              onChange={(e) => {
                setPlaying(false);
                update({ forwarding: e.target.checked, cycle: 0 });
              }}
            />
            Forwarding
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
        <button
          type="button"
          aria-label="Reset"
          onClick={() => {
            setPlaying(false);
            update({ cycle: 0 });
          }}
          className="rounded border border-[var(--sf-border)] p-1.5 hover:bg-slate-700/40"
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          aria-label="Step back"
          onClick={() => {
            setPlaying(false);
            update({ cycle: Math.max(0, safeIdx - 1) });
          }}
          className="rounded border border-[var(--sf-border)] p-1.5 hover:bg-slate-700/40"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => {
            if (safeIdx >= maxIdx) update({ cycle: 0 });
            setPlaying((v) => !v);
          }}
          className="flex items-center gap-1 rounded bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
        >
          {playing ? <Pause size={13} /> : <Play size={13} />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          aria-label="Step forward"
          onClick={() => {
            setPlaying(false);
            update({ cycle: Math.min(maxIdx, safeIdx + 1) });
          }}
          className="rounded border border-[var(--sf-border)] p-1.5 hover:bg-slate-700/40"
        >
          <ChevronRight size={14} />
        </button>
        <input
          type="range"
          min={0}
          max={maxIdx}
          value={safeIdx}
          onChange={(e) => {
            setPlaying(false);
            update({ cycle: Number(e.target.value) });
          }}
          aria-label="Pipeline cycle scrubber"
          className="min-w-40 flex-1 accent-cyan-400"
        />
        <span className="sf-mono text-xs text-cyan-300">
          Cycle {current?.cycle ?? 0} / {snapshots.length}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-5">
        {[
          { k: 'CPI', v: current ? current.cpi.toFixed(2) : '—', cls: 'text-cyan-300' },
          { k: 'Retired', v: current?.retired ?? 0, cls: 'text-emerald-300' },
          { k: 'Stalls', v: current?.stalls ?? 0, cls: 'text-amber-300' },
          { k: 'Flushes', v: current?.flushes ?? 0, cls: 'text-rose-300' },
          { k: 'Forwards', v: current?.forwardCount ?? 0, cls: 'text-sky-300' },
        ].map((m) => (
          <div
            key={m.k}
            className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3"
          >
            <div className="text-[11px] text-[var(--sf-muted)]">{m.k}</div>
            <div className={`sf-mono mt-1 text-base font-semibold ${m.cls}`}>{m.v}</div>
          </div>
        ))}
      </div>

      <svg
        viewBox="0 0 820 190"
        role="img"
        aria-label="RISC-V five-stage pipeline datapath"
        className="w-full rounded-lg border border-[var(--sf-border)] bg-[#0b1220]"
      >
        <defs>
          <marker id="rvArrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8" />
          </marker>
          <marker id="fwdArrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="#fbbf24" />
          </marker>
        </defs>
        {STAGES.map((stage, i) => {
          const x = 24 + i * 160;
          const slot = current?.stages[stage];
          const isBubble = Boolean(slot?.bubble);
          const isFlush = Boolean(slot?.flushed);
          const stroke = isFlush ? '#fb7185' : isBubble ? '#f59e0b' : '#334155';
          const fill = isFlush ? '#3b1521' : isBubble ? '#2d210b' : '#111a2e';
          return (
            <g key={stage}>
              <rect x={x} y="48" width="132" height="92" rx="8" fill={fill} stroke={stroke} strokeWidth="2" />
              <text x={x + 66} y="70" textAnchor="middle" fill="#67e8f9" fontSize="12" fontWeight="700">
                {stage}
              </text>
              <text x={x + 66} y="96" textAnchor="middle" fill="#f8fafc" fontSize="10" fontFamily="monospace">
                {(slot?.label || '—').slice(0, 18)}
              </text>
              <text x={x + 66} y="118" textAnchor="middle" fill={isFlush ? '#fda4af' : isBubble ? '#fcd34d' : '#64748b'} fontSize="9">
                {isFlush ? 'FLUSHED' : isBubble ? 'BUBBLE / STALL' : slot?.inst ? `PC ${slot.inst.pc}` : 'IDLE'}
              </text>
              {i < 4 && (
                <line
                  x1={x + 132}
                  y1="94"
                  x2={x + 158}
                  y2="94"
                  stroke="#38bdf8"
                  strokeWidth="2"
                  markerEnd="url(#rvArrow)"
                />
              )}
            </g>
          );
        })}
        {(current?.forwards ?? []).map((fwd, idx) => {
          const fromX = fwd.from === 'EX' ? 410 : 570;
          const toX = 410;
          const arcY = fwd.from === 'EX' ? 22 : 168;
          const startY = fwd.from === 'EX' ? 48 : 140;
          const endY = fwd.from === 'EX' ? 48 : 140;
          return (
            <g key={idx}>
              <path
                d={`M ${fromX + (fwd.from === 'EX' ? 35 : 0)} ${startY} Q ${(fromX + toX) / 2} ${arcY} ${toX - 18} ${endY}`}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="2.5"
                strokeDasharray="6 3"
                markerEnd="url(#fwdArrow)"
              />
              <text
                x={(fromX + toX) / 2}
                y={fwd.from === 'EX' ? 18 : 182}
                textAnchor="middle"
                fill="#fbbf24"
                fontSize="10"
                fontFamily="monospace"
              >
                FWD {fwd.from}→{fwd.to}.{fwd.port} (x{fwd.reg}={fwd.value})
              </text>
            </g>
          );
        })}
      </svg>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
          <div className="mb-1.5 text-xs font-semibold text-[var(--sf-muted)]">
            Assembly Program (editable)
          </div>
          <textarea
            aria-label="RISC-V assembly"
            value={source}
            onChange={(e) => {
              setPlaying(false);
              setSource(e.target.value);
              update({ cycle: 0 });
            }}
            className="sf-mono h-40 w-full rounded border border-[var(--sf-border)] bg-[#0b1220] p-3 text-xs outline-none"
          />
        </div>
        <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
          <div className="mb-1.5 text-xs font-semibold text-[var(--sf-muted)]">
            Register File (x0–x15)
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {(current?.regs ?? []).slice(0, 16).map((value, index) => (
              <div
                key={index}
                className={`sf-mono flex justify-between rounded border px-2 py-1.5 text-xs ${
                  value !== 0
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                    : 'border-[var(--sf-border)] bg-[#0b1220] text-slate-500'
                }`}
              >
                <span>x{index}</span>
                <span className="font-semibold">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
