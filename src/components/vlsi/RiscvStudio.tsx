import { useMemo, useState } from 'react';
import { RISCV_PROGRAMS, simulateRiscvCycles } from '../../core/vlsi/riscvPipeline';
import { useIdeStore } from '../../store/useIdeStore';
export default function RiscvStudio() {
  const config = useIdeStore((s) => s.riscvConfig);
  const update = useIdeStore((s) => s.setRiscvConfig);
  const preset = RISCV_PROGRAMS.find((p) => p.id === config.programId) ?? RISCV_PROGRAMS[0]!;
  const [source, setSource] = useState(preset.source);
  const snapshots = useMemo(
    () => simulateRiscvCycles(source, 80, preset.initMem, config.forwarding),
    [source, preset, config.forwarding],
  );
  const current = snapshots[Math.min(config.cycle, snapshots.length - 1)];
  return (
    <section className="mx-auto max-w-6xl space-y-4 p-5">
      <header>
        <h1 className="text-xl font-semibold">RISC-V five-stage pipeline</h1>
        <p className="text-sm text-[var(--sf-muted)]">
          Forwarding, load-use stalls, branch flushes and cycle metrics.
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        <select
          value={config.programId}
          onChange={(e) => {
            const selected = RISCV_PROGRAMS.find((p) => p.id === e.target.value);
            update({ programId: e.target.value, cycle: 0 });
            if (selected) setSource(selected.source);
          }}
          className="rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-2"
        >
          {RISCV_PROGRAMS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={config.forwarding}
            onChange={(e) => update({ forwarding: e.target.checked, cycle: 0 })}
          />
          Forwarding
        </label>
        <button
          className="rounded border border-[var(--sf-border)] px-3"
          onClick={() => update({ cycle: Math.min(config.cycle + 1, snapshots.length - 1) })}
        >
          Step cycle
        </button>
        <button
          className="rounded border border-[var(--sf-border)] px-3"
          onClick={() => update({ cycle: 0 })}
        >
          Reset
        </button>
        <span className="sf-mono self-center text-xs">
          {current
            ? `cycle ${current.cycle} · retired ${current.retired} · CPI ${current.cpi.toFixed(2)}`
            : 'Invalid program'}
        </span>
      </div>
      <textarea
        aria-label="RISC-V assembly"
        value={source}
        onChange={(e) => {
          setSource(e.target.value);
          update({ cycle: 0 });
        }}
        className="h-36 w-full rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3 font-mono text-xs"
      />
      <div className="grid grid-cols-5 gap-2">
        {(['IF', 'ID', 'EX', 'MEM', 'WB'] as const).map((stage) => (
          <div
            key={stage}
            className="min-h-20 rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3"
          >
            <b>{stage}</b>
            <p className="mt-2 break-words font-mono text-xs">
              {current?.stages[stage].label || '—'}
            </p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {(current?.regs ?? []).slice(0, 16).map((value, index) => (
          <div
            key={index}
            className="rounded border border-[var(--sf-border)] p-2 font-mono text-xs"
          >
            x{index}: {value}
          </div>
        ))}
      </div>
    </section>
  );
}
