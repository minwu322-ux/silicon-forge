import { useMemo } from 'react';
import { CACHE_TRACES, simulateCache } from '../../core/vlsi/cacheSim';
import { useIdeStore } from '../../store/useIdeStore';
export default function CacheStudio() {
  const config = useIdeStore((s) => s.cacheConfig);
  const update = useIdeStore((s) => s.setCacheConfig);
  const trace = CACHE_TRACES.find((t) => t.id === config.traceId) ?? CACHE_TRACES[0]!;
  const snapshots = useMemo(
    () => simulateCache(config.config, trace.accesses),
    [config.config, trace],
  );
  const snapshot = snapshots[Math.min(config.step, snapshots.length - 1)];
  return (
    <section className="mx-auto max-w-6xl space-y-4 p-5">
      <h1 className="text-xl font-semibold">Cache simulator</h1>
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={config.traceId}
          onChange={(e) => update({ traceId: e.target.value, step: 0 })}
          className="rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-2"
        >
          {CACHE_TRACES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <label className="text-sm">
          Associativity{' '}
          <input
            type="number"
            min={1}
            max={16}
            value={config.config.associativity}
            onChange={(e) =>
              update({
                config: {
                  ...config.config,
                  associativity: Math.max(1, Number(e.target.value) || 1),
                  cacheBytes: Math.max(
                    config.config.blockBytes,
                    config.config.blockBytes * Math.max(1, Number(e.target.value) || 1),
                  ),
                },
                step: 0,
              })
            }
            className="w-16 rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-1"
          />
        </label>
        <button
          className="rounded border border-[var(--sf-border)] px-3 py-2"
          onClick={() => update({ step: Math.min(config.step + 1, snapshots.length - 1) })}
        >
          Step
        </button>
        <button
          className="rounded border border-[var(--sf-border)] px-3 py-2"
          onClick={() => update({ step: 0 })}
        >
          Reset
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Step', snapshot?.step],
          ['Hit rate', `${snapshot?.hitRate.toFixed(1)}%`],
          ['Misses', snapshot?.misses],
          ['Writebacks', snapshot?.writebacks],
          ['AMAT', `${snapshot?.amatCycles.toFixed(2)} cycles`],
        ].map(([k, v]) => (
          <div
            key={String(k)}
            className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3"
          >
            <div className="text-xs text-[var(--sf-muted)]">{k}</div>
            <div className="sf-mono mt-1 text-lg">{v}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        {snapshot?.sets.map((set, index) => (
          <div key={index} className="rounded border border-[var(--sf-border)] p-2">
            <b className="text-xs">Set {index}</b>
            {set.map((line, way) => (
              <div
                key={way}
                className={`sf-mono mt-1 rounded p-1 text-[10px] ${line.valid ? 'bg-emerald-500/10 text-emerald-300' : 'bg-[var(--sf-surface-2)] text-[var(--sf-muted)]'}`}
              >
                W{way} {line.valid ? `tag ${line.tag}${line.dirty ? ' · dirty' : ''}` : 'invalid'}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
