import { useMemo } from 'react';
import { decodeFloat16, decodeFloat32 } from '../../core/vlsi/ieee754';
import { LOGIC_PRESETS, minimizeKMap4 } from '../../core/vlsi/logicSynth';
import { useIdeStore } from '../../store/useIdeStore';

/** Interactive logic synthesis and floating point studio. */
export default function LogicFpStudio() {
  const tab = useIdeStore((state) => state.logicFpTab);
  const setTab = useIdeStore((state) => state.setLogicFpTab);
  const value = useIdeStore((state) => state.logicFpValue);
  const setValue = useIdeStore((state) => state.setLogicFpValue);
  const result = useMemo(() => minimizeKMap4(LOGIC_PRESETS[0]!.truthTable), []);
  const fp32 = decodeFloat32(Number(value));
  const fp16 = decodeFloat16(Number(value));

  return (
    <section className="mx-auto max-w-5xl space-y-4 p-5">
      <h1 className="text-xl font-semibold">Logic synthesis & IEEE-754</h1>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('kmap')}
          className="rounded border border-[var(--sf-border)] px-3 py-2"
        >
          K-map synthesis
        </button>
        <button
          type="button"
          onClick={() => setTab('ieee754')}
          className="rounded border border-[var(--sf-border)] px-3 py-2"
        >
          IEEE-754
        </button>
      </div>
      {tab === 'kmap' ? (
        <div className="rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <p className="text-xs text-[var(--sf-muted)]">Prime detector · minimized SOP</p>
          <p className="sf-mono mt-3 text-lg">{result.minimizedSop}</p>
          <p className="mt-2 text-xs">
            {result.minimizedLiterals} literals · {result.savingsPct.toFixed(1)}% savings
          </p>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {result.truthTable.map((bit, index) => (
              <div
                key={index}
                className="rounded border border-[var(--sf-border)] p-2 text-center font-mono text-xs"
              >
                {index.toString(2).padStart(4, '0')}: {bit}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <label className="text-sm">
            Number
            <input
              type="number"
              value={value}
              onChange={(event) => setValue(Number(event.target.value))}
              className="ml-2 rounded border border-[var(--sf-border)] bg-transparent p-2"
            />
          </label>
          {[fp32, fp16].map((fp) => (
            <div key={fp.precision} className="border-t border-[var(--sf-border)] pt-3">
              <b>{fp.precision}</b>
              <div className="sf-mono mt-1 break-all text-xs">
                {fp.bits} · {fp.hex} · {fp.classification}
              </div>
              <div className="text-xs text-[var(--sf-muted)]">
                {fp.value} · {fp.formula}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
