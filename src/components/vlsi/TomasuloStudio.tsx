import { useMemo } from 'react';
import { simulateTomasulo, type TomasuloInstruction } from '../../core/vlsi/tomasulo';
const program: TomasuloInstruction[] = [
  { op: 'LOAD', destination: 'a', left: 4 },
  { op: 'LOAD', destination: 'b', left: 7 },
  { op: 'MUL', destination: 'product', left: 'a', right: 'b' },
  { op: 'ADD', destination: 'sum', left: 'product', right: 3 },
];
export default function TomasuloStudio() {
  const cycles = useMemo(() => simulateTomasulo(program, 40), []);
  const last = cycles.at(-1);
  return (
    <section className="mx-auto max-w-5xl space-y-4 p-5">
      <h1 className="text-xl font-semibold">Tomasulo out-of-order execution</h1>
      <p className="text-sm text-[var(--sf-muted)]">
        Reservation stations, reorder buffer, register renaming and common data bus.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
          <h2 className="mb-2 font-semibold">Reorder buffer</h2>
          {last?.rob.map((entry, index) => (
            <div
              key={`${entry.destination}-${index}`}
              className="sf-mono border-t border-[var(--sf-border)] py-2 text-xs"
            >
              {entry.destination}: {entry.ready ? 'ready' : 'waiting'} · {entry.value}
            </div>
          ))}
          {last?.rob.length === 0 && (
            <p className="text-xs text-emerald-400">All instructions retired</p>
          )}
        </div>
        <div className="rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
          <h2 className="mb-2 font-semibold">Register file</h2>
          {Object.entries(last?.registers ?? {}).map(([name, value]) => (
            <div key={name} className="sf-mono border-t border-[var(--sf-border)] py-2 text-xs">
              {name} = {value}
            </div>
          ))}
        </div>
      </div>
      <div className="rounded border border-[var(--sf-border)] p-3 text-xs">
        Cycles: {cycles.length} · Issued: {last?.issued} · Retired: {last?.retired} · CDB:{' '}
        {last?.cdb ? `${last.cdb.tag} = ${last.cdb.value}` : 'idle'}
      </div>
    </section>
  );
}
