import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { simulateTomasulo, type TomasuloInstruction } from '../../core/vlsi/tomasulo';

interface Preset {
  id: string;
  label: string;
  desc: string;
  program: TomasuloInstruction[];
}

const PRESETS: Preset[] = [
  {
    id: 'lma',
    label: 'Load–Mul–Add',
    desc: 'Two loads feeding a dependent multiply and add over the CDB.',
    program: [
      { op: 'LOAD', destination: 'a', left: 4 },
      { op: 'LOAD', destination: 'b', left: 7 },
      { op: 'MUL', destination: 'prod', left: 'a', right: 'b' },
      { op: 'ADD', destination: 'sum', left: 'prod', right: 3 },
      { op: 'ADD', destination: 'out', left: 'sum', right: 'a' },
    ],
  },
  {
    id: 'raw',
    label: 'RAW Dependency Chain',
    desc: 'Back-to-back read-after-write hazards resolved via RS tag forwarding.',
    program: [
      { op: 'LOAD', destination: 'x', left: 5 },
      { op: 'MUL', destination: 'x2', left: 'x', right: 'x' },
      { op: 'ADD', destination: 'y', left: 'x2', right: 10 },
      { op: 'MUL', destination: 'z', left: 'y', right: 2 },
    ],
  },
  {
    id: 'waw',
    label: 'WAW / WAR Renaming',
    desc: 'Repeated destination writes eliminated by ROB/register tag renaming.',
    program: [
      { op: 'LOAD', destination: 'r1', left: 6 },
      { op: 'MUL', destination: 'r2', left: 'r1', right: 3 },
      { op: 'LOAD', destination: 'r1', left: 9 },
      { op: 'ADD', destination: 'r3', left: 'r1', right: 'r2' },
      { op: 'ADD', destination: 'r2', left: 'r3', right: 1 },
    ],
  },
];

export default function TomasuloStudio() {
  const [presetId, setPresetId] = useState<string>('lma');
  const [cycleIdx, setCycleIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);

  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]!;
  const snapshots = useMemo(() => simulateTomasulo(preset.program, 60), [preset]);
  const maxIdx = Math.max(0, snapshots.length - 1);
  const safeIdx = Math.min(cycleIdx, maxIdx);
  const snap = snapshots[safeIdx];

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setCycleIdx((prev) => {
        if (prev >= maxIdx) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [playing, maxIdx]);

  const ipc = snap && snap.cycle > 0 ? (snap.retired / snap.cycle).toFixed(2) : '0.00';
  const cdbActive = Boolean(snap?.cdb);

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Tomasulo Out-of-Order Execution</h1>
          <p className="text-xs text-[var(--sf-muted)]">{preset.desc}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPresetId(p.id);
                setCycleIdx(0);
                setPlaying(false);
              }}
              className={`rounded border px-3 py-1.5 text-xs transition ${
                p.id === presetId
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-[var(--sf-border)] bg-[var(--sf-surface)] hover:border-slate-500'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
        <button
          type="button"
          aria-label="Reset"
          onClick={() => {
            setPlaying(false);
            setCycleIdx(0);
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
            setCycleIdx((i) => Math.max(0, i - 1));
          }}
          className="rounded border border-[var(--sf-border)] p-1.5 hover:bg-slate-700/40"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => {
            if (safeIdx >= maxIdx) setCycleIdx(0);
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
            setCycleIdx((i) => Math.min(maxIdx, i + 1));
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
            setCycleIdx(Number(e.target.value));
          }}
          aria-label="Cycle scrubber"
          className="min-w-40 flex-1 accent-cyan-400"
        />
        <span className="sf-mono text-xs text-cyan-300">
          Cycle {snap?.cycle ?? 0} / {snapshots.length}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: 'Issued', val: `${snap?.issued ?? 0} / ${preset.program.length}`, cls: 'text-slate-100' },
          { label: 'Retired', val: `${snap?.retired ?? 0} / ${preset.program.length}`, cls: 'text-emerald-300' },
          { label: 'IPC', val: ipc, cls: 'text-cyan-300' },
          {
            label: 'CDB Broadcast',
            val: snap?.cdb ? `${snap.cdb.tag} = ${snap.cdb.value}` : 'idle',
            cls: cdbActive ? 'text-amber-300' : 'text-slate-400',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3"
          >
            <div className="text-[11px] uppercase tracking-wider text-[var(--sf-muted)]">
              {card.label}
            </div>
            <div className={`sf-mono mt-1 text-base font-semibold ${card.cls}`}>{card.val}</div>
          </div>
        ))}
      </div>

      <svg
        viewBox="0 0 820 260"
        role="img"
        aria-label="Tomasulo microarchitecture datapath"
        className="w-full rounded-lg border border-[var(--sf-border)] bg-[#0b1220]"
      >
        <defs>
          <marker id="cdbArrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill={cdbActive ? '#fbbf24' : '#475569'} />
          </marker>
        </defs>
        {/* Issue Queue */}
        <rect x="20" y="24" width="160" height="176" rx="8" fill="#111a2e" stroke="#334155" />
        <text x="100" y="46" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="600">
          ISSUE QUEUE
        </text>
        {preset.program.slice(0, 5).map((inst, idx) => {
          const isIssued = (snap?.issued ?? 0) > idx;
          return (
            <g key={idx}>
              <rect
                x="32"
                y={58 + idx * 26}
                width="136"
                height="21"
                rx="4"
                fill={isIssued ? '#1e293b' : '#0f172a'}
                stroke={isIssued ? '#22d3ee' : '#334155'}
                strokeOpacity={isIssued ? 0.55 : 0.8}
              />
              <text
                x="40"
                y={72 + idx * 26}
                fill={isIssued ? '#64748b' : '#e2e8f0'}
                fontSize="10"
                fontFamily="monospace"
              >
                {inst.op} {inst.destination}
              </text>
            </g>
          );
        })}

        {/* Reservation Stations */}
        <rect x="220" y="24" width="270" height="176" rx="8" fill="#111a2e" stroke="#334155" />
        <text x="355" y="46" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="600">
          RESERVATION STATIONS ({snap?.stations.length ?? 0}/6)
        </text>
        {(snap?.stations ?? []).length === 0 ? (
          <text x="355" y="116" textAnchor="middle" fill="#475569" fontSize="11">
            All stations idle
          </text>
        ) : (
          (snap?.stations ?? []).slice(0, 5).map((st, idx) => {
            const waiting = st.qj !== null || st.qk !== null;
            return (
              <g key={st.tag}>
                <rect
                  x="232"
                  y={58 + idx * 26}
                  width="246"
                  height="21"
                  rx="4"
                  fill={waiting ? '#1e293b' : '#064e3b'}
                  stroke={waiting ? '#f59e0b' : '#34d399'}
                />
                <text
                  x="240"
                  y={72 + idx * 26}
                  fill="#f8fafc"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {st.tag} {st.op} · Qj:{st.qj ?? 'OK'} Qk:{st.qk ?? 'OK'}
                </text>
              </g>
            );
          })
        )}

        {/* Reorder Buffer */}
        <rect x="530" y="24" width="270" height="176" rx="8" fill="#111a2e" stroke="#334155" />
        <text x="665" y="46" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="600">
          REORDER BUFFER (ROB)
        </text>
        {(snap?.rob ?? []).length === 0 ? (
          <text x="665" y="116" textAnchor="middle" fill="#34d399" fontSize="11">
            All instructions retired
          </text>
        ) : (
          (snap?.rob ?? []).slice(0, 5).map((entry, idx) => (
            <g key={`${entry.destination}-${idx}`}>
              <rect
                x="542"
                y={58 + idx * 26}
                width="246"
                height="21"
                rx="4"
                fill={entry.ready ? '#064e3b' : '#1e293b'}
                stroke={idx === 0 ? '#38bdf8' : entry.ready ? '#34d399' : '#475569'}
                strokeWidth={idx === 0 ? 1.8 : 1}
              />
              <text
                x="550"
                y={72 + idx * 26}
                fill="#f8fafc"
                fontSize="10"
                fontFamily="monospace"
              >
                {idx === 0 ? 'HEAD ' : '     '}
                {entry.destination}: {entry.ready ? `READY (${entry.value})` : 'EXEC'}
              </text>
            </g>
          ))
        )}

        {/* Wires */}
        <line x1="180" y1="112" x2="220" y2="112" stroke="#38bdf8" strokeWidth="2" />
        <line x1="490" y1="112" x2="530" y2="112" stroke="#38bdf8" strokeWidth="2" />
        {/* Common Data Bus */}
        <path
          d="M 355 200 L 355 232 L 665 232 L 665 204"
          fill="none"
          stroke={cdbActive ? '#fbbf24' : '#334155'}
          strokeWidth={cdbActive ? 3.5 : 2}
          strokeDasharray={cdbActive ? '8 4' : undefined}
          markerEnd="url(#cdbArrow)"
        />
        <line
          x1="355"
          y1="232"
          x2="100"
          y2="232"
          stroke={cdbActive ? '#fbbf24' : '#334155'}
          strokeWidth={cdbActive ? 2.5 : 1.5}
        />
        <text
          x="510"
          y="250"
          textAnchor="middle"
          fill={cdbActive ? '#fbbf24' : '#64748b'}
          fontSize="11"
          fontFamily="monospace"
        >
          COMMON DATA BUS (CDB): {snap?.cdb ? `${snap.cdb.tag} => ${snap.cdb.value}` : 'IDLE'}
        </text>
      </svg>

      <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--sf-muted)]">
          Architectural Register File
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {Object.entries(snap?.registers ?? {}).length === 0 ? (
            <span className="col-span-full text-xs text-[var(--sf-muted)]">
              No registers committed yet — scrub forward to watch ROB retirement.
            </span>
          ) : (
            Object.entries(snap?.registers ?? {}).map(([name, value]) => (
              <div
                key={name}
                className="sf-mono flex items-center justify-between rounded border border-[var(--sf-border)] bg-[#0b1220] px-3 py-2 text-xs"
              >
                <span className="text-cyan-300">{name}</span>
                <span className="font-semibold text-emerald-300">{value}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
