import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { routeMesh, simulateNoc, type RoutingOrder } from '../../core/vlsi/nocMesh';

export default function NocStudio() {
  const [order, setOrder] = useState<RoutingOrder>('XY');
  const [source, setSource] = useState<number>(0);
  const [destination, setDestination] = useState<number>(15);
  const [pickMode, setPickMode] = useState<'source' | 'destination'>('source');
  const [injectionRate, setInjectionRate] = useState<number>(0.45);
  const [seed, setSeed] = useState<number>(42);
  const [cycleIdx, setCycleIdx] = useState<number>(15);
  const [playing, setPlaying] = useState<boolean>(false);

  const path = useMemo(
    () => routeMesh(source, destination, order),
    [source, destination, order],
  );
  const snapshots = useMemo(
    () => simulateNoc({ order, injectionRate, seed }, 40),
    [order, injectionRate, seed],
  );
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
    }, 400);
    return () => window.clearInterval(timer);
  }, [playing, maxIdx]);

  const routerHeat = useMemo(() => {
    const counts = new Array<number>(16).fill(0);
    if (!snap) return counts;
    for (const flit of snap.pending) {
      counts[flit.source] = (counts[flit.source] ?? 0) + 1;
      counts[flit.destination] = (counts[flit.destination] ?? 0) + 1;
    }
    return counts;
  }, [snap]);
  const maxHeat = Math.max(1, ...routerHeat);

  const handleRouterClick = (id: number): void => {
    if (pickMode === 'source') {
      setSource(id);
      setPickMode('destination');
    } else {
      setDestination(id);
      setPickMode('source');
    }
  };

  const deliveredPts = snapshots
    .map((s, i) => {
      const x = (i / Math.max(1, snapshots.length - 1)) * 280;
      const maxD = Math.max(1, snapshots.at(-1)?.delivered.length ?? 1);
      const y = 78 - (s.delivered.length / maxD) * 64;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const pendingPts = snapshots
    .map((s, i) => {
      const x = (i / Math.max(1, snapshots.length - 1)) * 280;
      const maxP = Math.max(1, ...snapshots.map((x) => x.pending.length));
      const y = 78 - (s.pending.length / maxP) * 64;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">4×4 Wormhole NoC Mesh</h1>
          <p className="text-xs text-[var(--sf-muted)]">
            Click any router to set{' '}
            <span className="font-semibold text-cyan-300">{pickMode}</span>. Inspect dimension-order
            hops, live congestion heatmap, and link utilization.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setOrder(order === 'XY' ? 'YX' : 'XY')}
            className="rounded border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 font-semibold text-cyan-200"
          >
            Order: {order}
          </button>
          <button
            type="button"
            onClick={() => setPickMode('source')}
            className={`rounded border px-2.5 py-1.5 ${
              pickMode === 'source'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-[var(--sf-border)] bg-[var(--sf-surface)]'
            }`}
          >
            Src: R{source}
          </button>
          <button
            type="button"
            onClick={() => setPickMode('destination')}
            className={`rounded border px-2.5 py-1.5 ${
              pickMode === 'destination'
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-[var(--sf-border)] bg-[var(--sf-surface)]'
            }`}
          >
            Dst: R{destination}
          </button>
          <label className="flex items-center gap-1.5 rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] px-2.5 py-1">
            Inj {injectionRate.toFixed(2)}
            <input
              type="range"
              min="0.1"
              max="0.9"
              step="0.05"
              value={injectionRate}
              onChange={(e) => setInjectionRate(Number(e.target.value))}
              className="w-16 accent-cyan-400"
            />
          </label>
          <label className="flex items-center gap-1 rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] px-2 py-1">
            Seed
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Math.trunc(Number(e.target.value)) || 0)}
              className="w-12 bg-transparent text-center font-mono outline-none"
            />
          </label>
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
          aria-label="NoC cycle scrubber"
          className="min-w-40 flex-1 accent-cyan-400"
        />
        <span className="sf-mono text-xs text-cyan-300">
          Cycle {snap?.cycle ?? 0} / {snapshots.length}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <svg
          viewBox="0 0 440 440"
          role="img"
          aria-label="4 by 4 router mesh"
          className="w-full rounded-lg border border-[var(--sf-border)] bg-[#0b1220]"
        >
          <defs>
            <marker id="nocArrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L7,3 L0,6 Z" fill="#22d3ee" />
            </marker>
          </defs>
          {Array.from({ length: 16 }, (_, id) => {
            const x = 55 + (id % 4) * 110;
            const y = 55 + Math.floor(id / 4) * 110;
            return (
              <g key={`link-${id}`}>
                {id % 4 < 3 && <line x1={x + 25} y1={y} x2={x + 85} y2={y} stroke="#334155" strokeWidth="2" />}
                {id < 12 && <line x1={x} y1={y + 25} x2={x} y2={y + 85} stroke="#334155" strokeWidth="2" />}
              </g>
            );
          })}
          {path.slice(0, -1).map((from, step) => {
            const to = path[step + 1]!;
            const fx = 55 + (from % 4) * 110;
            const fy = 55 + Math.floor(from / 4) * 110;
            const tx = 55 + (to % 4) * 110;
            const ty = 55 + Math.floor(to / 4) * 110;
            const dx = tx - fx;
            const dy = ty - fy;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            return (
              <g key={`hop-${step}`}>
                <line
                  x1={fx + ux * 26}
                  y1={fy + uy * 26}
                  x2={tx - ux * 28}
                  y2={ty - uy * 28}
                  stroke="#22d3ee"
                  strokeWidth="3.5"
                  markerEnd="url(#nocArrow)"
                />
                <circle cx={(fx + tx) / 2} cy={(fy + ty) / 2} r="9" fill="#0f172a" stroke="#22d3ee" />
                <text x={(fx + tx) / 2} y={(fy + ty) / 2 + 3} textAnchor="middle" fill="#67e8f9" fontSize="9">
                  {step + 1}
                </text>
              </g>
            );
          })}
          {Array.from({ length: 16 }, (_, id) => {
            const x = 55 + (id % 4) * 110;
            const y = 55 + Math.floor(id / 4) * 110;
            const heat = (routerHeat[id] ?? 0) / maxHeat;
            const onPath = path.includes(id);
            const fill =
              id === source
                ? '#0284c7'
                : id === destination
                  ? '#059669'
                  : onPath
                    ? '#0e7490'
                    : heat > 0.5
                      ? '#9a3412'
                      : heat > 0
                        ? '#713f12'
                        : '#1e293b';
            return (
              <g key={id} onClick={() => handleRouterClick(id)} className="cursor-pointer">
                <circle cx={x} cy={y} r="24" fill={fill} stroke={onPath ? '#67e8f9' : '#64748b'} strokeWidth={onPath ? 2.5 : 1.5} />
                <text x={x} y={y + 1} textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="600">
                  R{id}
                </text>
                <text x={x} y={y + 13} textAnchor="middle" fill="#cbd5e1" fontSize="8">
                  q:{routerHeat[id] ?? 0}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
              <div className="text-[11px] text-[var(--sf-muted)]">Delivered</div>
              <div className="sf-mono text-lg font-semibold text-emerald-300">
                {snap?.delivered.length ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
              <div className="text-[11px] text-[var(--sf-muted)]">Pending Flits</div>
              <div className="sf-mono text-lg font-semibold text-amber-300">
                {snap?.pending.length ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
              <div className="text-[11px] text-[var(--sf-muted)]">Links Used</div>
              <div className="sf-mono text-lg font-semibold text-cyan-300">
                {snap?.linksUsed ?? 0} / 48
              </div>
            </div>
            <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
              <div className="text-[11px] text-[var(--sf-muted)]">Utilization</div>
              <div className="sf-mono text-lg font-semibold text-sky-300">
                {(snap?.utilization ?? 0).toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--sf-muted)]">
              <span>Traffic Trend (40 Cycles)</span>
              <span>
                <span className="text-emerald-300">■ delivered</span>{' '}
                <span className="text-amber-300">■ pending</span>
              </span>
            </div>
            <svg viewBox="0 0 280 86" className="w-full rounded bg-[#0b1220]">
              <polyline fill="none" stroke="#34d399" strokeWidth="2" points={deliveredPts} />
              <polyline fill="none" stroke="#fbbf24" strokeWidth="2" points={pendingPts} />
              <line
                x1={(safeIdx / Math.max(1, snapshots.length - 1)) * 280}
                y1={4}
                x2={(safeIdx / Math.max(1, snapshots.length - 1)) * 280}
                y2={82}
                stroke="#38bdf8"
                strokeDasharray="3 3"
              />
            </svg>
          </div>

          <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
            <div className="text-[11px] text-[var(--sf-muted)]">Active Route ({order})</div>
            <div className="sf-mono mt-1 text-xs text-cyan-200">
              {path.map((r) => `R${r}`).join(' → ')} ({Math.max(0, path.length - 1)} hops)
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
