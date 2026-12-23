import { useMemo, useState } from 'react';
import { routeMesh, simulateNoc, type RoutingOrder } from '../../core/vlsi/nocMesh';
export default function NocStudio() {
  const [order, setOrder] = useState<RoutingOrder>('XY');
  const [source, setSource] = useState(0);
  const [destination, setDestination] = useState(15);
  const path = routeMesh(source, destination, order);
  const snapshots = useMemo(
    () => simulateNoc({ order, injectionRate: 0.35, seed: 42 }, 32),
    [order],
  );
  const last = snapshots.at(-1);
  return (
    <section className="mx-auto max-w-5xl space-y-4 p-5">
      <h1 className="text-xl font-semibold">4×4 wormhole NoC mesh</h1>
      <div className="flex gap-3">
        <select
          value={order}
          onChange={(e) => setOrder(e.target.value as RoutingOrder)}
          className="rounded border bg-[var(--sf-surface)] p-2"
        >
          <option>XY</option>
          <option>YX</option>
        </select>
        <label>
          Source{' '}
          <input
            type="number"
            min="0"
            max="15"
            value={source}
            onChange={(e) => setSource(Math.max(0, Math.min(15, Number(e.target.value))))}
            className="w-14 rounded border bg-transparent p-1"
          />
        </label>
        <label>
          Destination{' '}
          <input
            type="number"
            min="0"
            max="15"
            value={destination}
            onChange={(e) => setDestination(Math.max(0, Math.min(15, Number(e.target.value))))}
            className="w-14 rounded border bg-transparent p-1"
          />
        </label>
      </div>
      <svg
        viewBox="0 0 440 440"
        role="img"
        aria-label="4 by 4 router mesh"
        className="w-full max-w-lg rounded border border-[var(--sf-border)] bg-[var(--sf-surface)]"
      >
        {Array.from({ length: 16 }, (_, id) => {
          const x = 50 + (id % 4) * 110,
            y = 50 + Math.floor(id / 4) * 110;
          return (
            <g key={id}>
              <circle
                cx={x}
                cy={y}
                r="22"
                fill={path.includes(id) ? '#0891b2' : '#1e293b'}
                stroke={id === destination ? '#34d399' : '#64748b'}
              />
              <text x={x} y={y + 4} textAnchor="middle" fill="white" fontSize="12">
                R{id}
              </text>
              {id % 4 < 3 && <line x1={x + 23} y1={y} x2={x + 87} y2={y} stroke="#475569" />}
              {id < 12 && <line x1={x} y1={y + 23} x2={x} y2={y + 87} stroke="#475569" />}
            </g>
          );
        })}
      </svg>
      <p className="sf-mono text-sm">
        Route: {path.join(' → ')} · delivered {last?.delivered.length ?? 0} · pending{' '}
        {last?.pending.length ?? 0}
      </p>
    </section>
  );
}
