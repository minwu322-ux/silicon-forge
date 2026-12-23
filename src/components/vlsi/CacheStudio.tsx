import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { CACHE_TRACES, simulateCache } from '../../core/vlsi/cacheSim';
import { useIdeStore } from '../../store/useIdeStore';
import type { CachePolicy, CacheWritePolicy } from '../../core/types';

export default function CacheStudio() {
  const config = useIdeStore((s) => s.cacheConfig);
  const update = useIdeStore((s) => s.setCacheConfig);
  const [playing, setPlaying] = useState(false);

  const trace = CACHE_TRACES.find((t) => t.id === config.traceId) ?? CACHE_TRACES[0]!;
  const snapshots = useMemo(
    () => simulateCache(config.config, trace.accesses),
    [config.config, trace],
  );
  const maxIdx = Math.max(0, snapshots.length - 1);
  const safeIdx = Math.min(config.step, maxIdx);
  const snapshot = snapshots[safeIdx];

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const next = config.step + 1;
      if (next > maxIdx) {
        setPlaying(false);
        return;
      }
      update({ step: next });
    }, 260);
    return () => window.clearInterval(timer);
  }, [playing, config.step, maxIdx, update]);

  const numSets = Math.max(1, snapshot?.sets.length ?? 1);
  const offsetBits = Math.max(0, Math.round(Math.log2(config.config.blockBytes)));
  const indexBits = Math.max(0, Math.round(Math.log2(numSets)));
  const tagBits = Math.max(1, 32 - offsetBits - indexBits);

  const last = snapshot?.lastAccess;
  const hitPts = snapshots
    .map((s, i) => {
      const x = (i / Math.max(1, maxIdx)) * 300;
      const y = 70 - (s.hitRate / 100) * 60;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Cache Hierarchy & 3C Miss Studio</h1>
          <p className="text-xs text-[var(--sf-muted)]">{trace.description}</p>
        </div>
        <select
          value={config.traceId}
          onChange={(e) => {
            setPlaying(false);
            update({ traceId: e.target.value, step: 0 });
          }}
          className="rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-1.5 text-xs"
        >
          {CACHE_TRACES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3 text-xs">
        <label className="flex items-center gap-1.5">
          Cache
          <select
            value={config.config.cacheBytes}
            onChange={(e) => {
              const cacheBytes = Number(e.target.value);
              const maxAssoc = Math.max(1, cacheBytes / config.config.blockBytes);
              update({
                config: {
                  ...config.config,
                  cacheBytes,
                  associativity: Math.min(config.config.associativity, maxAssoc),
                },
                step: 0,
              });
            }}
            className="rounded border border-[var(--sf-border)] bg-[#0b1220] px-2 py-1"
          >
            {[64, 128, 256, 512, 1024].map((v) => (
              <option key={v} value={v}>
                {v} B
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Block
          <select
            value={config.config.blockBytes}
            onChange={(e) => {
              const blockBytes = Number(e.target.value);
              const cacheBytes = Math.max(config.config.cacheBytes, blockBytes);
              const maxAssoc = Math.max(1, cacheBytes / blockBytes);
              update({
                config: {
                  ...config.config,
                  blockBytes,
                  cacheBytes,
                  associativity: Math.min(config.config.associativity, maxAssoc),
                },
                step: 0,
              });
            }}
            className="rounded border border-[var(--sf-border)] bg-[#0b1220] px-2 py-1"
          >
            {[8, 16, 32, 64].map((v) => (
              <option key={v} value={v}>
                {v} B
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Ways
          <select
            value={config.config.associativity}
            onChange={(e) => {
              const associativity = Number(e.target.value);
              update({
                config: {
                  ...config.config,
                  associativity,
                  cacheBytes: Math.max(config.config.cacheBytes, config.config.blockBytes * associativity),
                },
                step: 0,
              });
            }}
            className="rounded border border-[var(--sf-border)] bg-[#0b1220] px-2 py-1"
          >
            {[1, 2, 4, 8].map((w) => (
              <option key={w} value={w}>
                {w}-way
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Policy
          <select
            value={config.config.policy}
            onChange={(e) =>
              update({ config: { ...config.config, policy: e.target.value as CachePolicy }, step: 0 })
            }
            className="rounded border border-[var(--sf-border)] bg-[#0b1220] px-2 py-1"
          >
            <option value="LRU">LRU</option>
            <option value="FIFO">FIFO</option>
            <option value="RANDOM">RANDOM</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Write
          <select
            value={config.config.writePolicy}
            onChange={(e) =>
              update({
                config: { ...config.config, writePolicy: e.target.value as CacheWritePolicy },
                step: 0,
              })
            }
            className="rounded border border-[var(--sf-border)] bg-[#0b1220] px-2 py-1"
          >
            <option value="write-back">Write-back</option>
            <option value="write-through">Write-through</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
        <button
          type="button"
          aria-label="Reset"
          onClick={() => {
            setPlaying(false);
            update({ step: 0 });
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
            update({ step: Math.max(0, safeIdx - 1) });
          }}
          className="rounded border border-[var(--sf-border)] p-1.5 hover:bg-slate-700/40"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => {
            if (safeIdx >= maxIdx) update({ step: 0 });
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
            update({ step: Math.min(maxIdx, safeIdx + 1) });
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
            update({ step: Number(e.target.value) });
          }}
          aria-label="Cache trace scrubber"
          className="min-w-40 flex-1 accent-cyan-400"
        />
        <span className="sf-mono text-xs text-cyan-300">
          Step {snapshot?.step ?? 0} / {snapshots.length - 1}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-5">
        {[
          { k: 'Hit Rate', v: `${(snapshot?.hitRate ?? 0).toFixed(1)}%`, cls: 'text-emerald-300' },
          { k: 'AMAT', v: `${(snapshot?.amatCycles ?? 0).toFixed(2)} cyc`, cls: 'text-cyan-300' },
          { k: 'Compulsory', v: snapshot?.compulsoryMisses ?? 0, cls: 'text-sky-300' },
          { k: 'Capacity / Conflict', v: `${snapshot?.capacityMisses ?? 0} / ${snapshot?.conflictMisses ?? 0}`, cls: 'text-amber-300' },
          { k: 'Writebacks', v: snapshot?.writebacks ?? 0, cls: 'text-rose-300' },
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

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-[var(--sf-muted)]">32-bit Address Decomposition</span>
            {last ? (
              <span
                className={`sf-mono rounded px-2 py-0.5 text-[11px] ${
                  last.hit
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {last.op} 0x{last.address.toString(16)} · {last.hit ? 'HIT' : last.missKind.toUpperCase()}
                {last.writeback ? ' + WB' : ''}
              </span>
            ) : (
              <span className="text-[var(--sf-muted)]">Ready</span>
            )}
          </div>
          <div className="flex h-9 overflow-hidden rounded border border-[var(--sf-border)] text-center font-mono text-[11px]">
            <div className="flex items-center justify-center bg-rose-500/20 text-rose-200" style={{ width: `${(tagBits / 32) * 100}%` }}>
              Tag ({tagBits}b)
            </div>
            {indexBits > 0 && (
              <div className="flex items-center justify-center bg-amber-500/20 text-amber-200" style={{ width: `${Math.max(12, (indexBits / 32) * 100)}%` }}>
                Idx ({indexBits}b)
              </div>
            )}
            <div className="flex items-center justify-center bg-cyan-500/20 text-cyan-200" style={{ width: `${Math.max(14, (offsetBits / 32) * 100)}%` }}>
              Off ({offsetBits}b)
            </div>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {snapshot?.sets.map((set, setIdx) => {
              const isActiveSet = last?.setIndex === setIdx;
              return (
                <div
                  key={setIdx}
                  className={`rounded border p-2 ${
                    isActiveSet
                      ? 'border-cyan-400 bg-cyan-500/10'
                      : 'border-[var(--sf-border)] bg-[#0b1220]'
                  }`}
                >
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span>Set {setIdx}</span>
                    {isActiveSet && <span className="text-cyan-300">◀</span>}
                  </div>
                  {set.map((line, way) => {
                    const isActiveWay = isActiveSet && last?.way === way;
                    return (
                      <div
                        key={way}
                        className={`sf-mono mt-1 rounded px-1.5 py-1 text-[10px] ${
                          isActiveWay
                            ? last?.hit
                              ? 'border border-emerald-400 bg-emerald-500/25 text-emerald-100'
                              : 'border border-rose-400 bg-rose-500/25 text-rose-100'
                            : line.valid
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : 'bg-slate-800/50 text-slate-500'
                        }`}
                      >
                        W{way}: {line.valid ? `0x${line.tag.toString(16)}${line.dirty ? ' *' : ''}` : '—'}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="mb-2 text-xs text-[var(--sf-muted)]">Hit Rate Trajectory (%)</div>
          <svg viewBox="0 0 300 78" className="w-full rounded bg-[#0b1220]">
            <line x1="0" y1="10" x2="300" y2="10" stroke="#1e293b" strokeDasharray="3 3" />
            <line x1="0" y1="40" x2="300" y2="40" stroke="#1e293b" strokeDasharray="3 3" />
            <polyline fill="none" stroke="#34d399" strokeWidth="2.2" points={hitPts} />
            <line
              x1={(safeIdx / Math.max(1, maxIdx)) * 300}
              y1="4"
              x2={(safeIdx / Math.max(1, maxIdx)) * 300}
              y2="74"
              stroke="#38bdf8"
              strokeDasharray="3 3"
            />
          </svg>
          <div className="mt-3 max-h-40 space-y-1 overflow-auto font-mono text-[10px]">
            {(snapshot?.history ?? []).slice(-8).reverse().map((h) => (
              <div key={h.index} className="flex justify-between rounded bg-[#0b1220] px-2 py-1">
                <span>
                  #{h.index + 1} {h.op} 0x{h.address.toString(16)} → S{h.setIndex}/W{h.way}
                </span>
                <span className={h.hit ? 'text-emerald-300' : 'text-rose-300'}>
                  {h.hit ? 'HIT' : h.missKind}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
