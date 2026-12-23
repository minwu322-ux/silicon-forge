import { useMemo, useState } from 'react';
import {
  decodeFloat16,
  decodeFloat32,
  toggleIeeeBit,
} from '../../core/vlsi/ieee754';
import { LOGIC_PRESETS, minimizeKMap4 } from '../../core/vlsi/logicSynth';
import { useIdeStore } from '../../store/useIdeStore';
import type { Ieee754Breakdown } from '../../core/types';

const GRAY = [0, 1, 3, 2];
const GRAY_LABELS = ['00', '01', '11', '10'];
const IMPLICANT_COLORS = [
  'border-cyan-400 bg-cyan-500/20 text-cyan-200',
  'border-emerald-400 bg-emerald-500/20 text-emerald-200',
  'border-amber-400 bg-amber-500/20 text-amber-200',
  'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200',
  'border-rose-400 bg-rose-500/20 text-rose-200',
  'border-sky-400 bg-sky-500/20 text-sky-200',
];
const FP_PRESETS = [
  { label: '0', value: 0 },
  { label: '-0', value: -0 },
  { label: '3.1415926', value: 3.1415926 },
  { label: '1e-40 (sub)', value: 1e-40 },
  { label: 'Infinity', value: Infinity },
  { label: 'NaN', value: NaN },
];

export default function LogicFpStudio() {
  const tab = useIdeStore((state) => state.logicFpTab);
  const setTab = useIdeStore((state) => state.setLogicFpTab);
  const value = useIdeStore((state) => state.logicFpValue);
  const setValue = useIdeStore((state) => state.setLogicFpValue);

  const [presetId, setPresetId] = useState<string>(LOGIC_PRESETS[0]!.id);
  const [truthTable, setTruthTable] = useState<Array<0 | 1 | 'X'>>([
    ...LOGIC_PRESETS[0]!.truthTable,
  ]);
  const [activeImp, setActiveImp] = useState<number | null>(null);
  const [fp32State, setFp32State] = useState<Ieee754Breakdown>(() => decodeFloat32(Number(value)));
  const [fp16State, setFp16State] = useState<Ieee754Breakdown>(() => decodeFloat16(Number(value)));

  const result = useMemo(() => minimizeKMap4(truthTable), [truthTable]);

  const applyPreset = (id: string): void => {
    const found = LOGIC_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setTruthTable([...found.truthTable]);
    setActiveImp(null);
  };

  const toggleCell = (minterm: number): void => {
    setTruthTable((prev) => {
      const next = [...prev];
      const cur = next[minterm]!;
      next[minterm] = cur === 0 ? 1 : cur === 1 ? 'X' : 0;
      return next;
    });
  };

  const applyNumber = (n: number): void => {
    setValue(n);
    setFp32State(decodeFloat32(n));
    setFp16State(decodeFloat16(n));
  };

  const highlightedMinterms = useMemo(() => {
    if (activeImp === null) return new Set<number>();
    return new Set(result.selectedImplicants[activeImp]?.minterms ?? []);
  }, [activeImp, result]);

  const renderBitRow = (
    fp: Ieee754Breakdown,
    expWidth: number,
    onToggle: (idx: number) => void,
  ) => (
    <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold uppercase">{fp.precision}</span>
          <span className="sf-mono rounded bg-slate-800 px-2 py-0.5 text-xs text-cyan-300">
            {fp.hex}
          </span>
          <span className="rounded border border-[var(--sf-border)] px-2 py-0.5 text-[11px] uppercase text-amber-200">
            {fp.classification}
          </span>
        </div>
        <span className="sf-mono text-xs text-emerald-300">
          value = {Object.is(fp.value, -0) ? '-0' : String(fp.value)}
        </span>
      </div>
      <div className="flex flex-wrap gap-1">
        {[...fp.bits].map((bit, idx) => {
          const fieldCls =
            idx === 0
              ? 'border-rose-400/70 bg-rose-500/20 text-rose-200'
              : idx <= expWidth
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200';
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onToggle(idx)}
              title={`Bit ${fp.bits.length - 1 - idx}`}
              className={`sf-mono flex h-7 w-6 items-center justify-center rounded border text-xs font-semibold transition hover:scale-110 ${fieldCls}`}
            >
              {bit}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-[var(--sf-muted)]">
        <span className="text-rose-300">Sign: {fp.sign}</span>
        <span className="text-amber-300">
          Exp: {fp.exponentBits} (raw {fp.exponentRaw}, unbiased {fp.exponentUnbiased})
        </span>
        <span className="text-cyan-300">Mantissa raw: {fp.fractionRaw}</span>
      </div>
      <div className="sf-mono mt-1 text-xs text-slate-300">{fp.formula}</div>
    </div>
  );

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Logic Synthesis & IEEE-754 Studio</h1>
          <p className="text-xs text-[var(--sf-muted)]">
            Interactive 4-variable Quine–McCluskey K-map minimizer and bit-level FP32/FP16 inspector.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('kmap')}
            className={`rounded border px-3 py-1.5 text-xs font-medium ${
              tab === 'kmap'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-[var(--sf-border)] bg-[var(--sf-surface)]'
            }`}
          >
            K-Map Synthesis
          </button>
          <button
            type="button"
            onClick={() => setTab('ieee754')}
            className={`rounded border px-3 py-1.5 text-xs font-medium ${
              tab === 'ieee754'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-[var(--sf-border)] bg-[var(--sf-surface)]'
            }`}
          >
            IEEE-754 Bit Inspector
          </button>
        </div>
      </div>

      {tab === 'kmap' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {LOGIC_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`rounded border px-3 py-1.5 text-xs ${
                  p.id === presetId
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-[var(--sf-border)] bg-[var(--sf-surface)]'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
              <div className="mb-2 text-xs text-[var(--sf-muted)]">
                Click cells to cycle <span className="font-mono text-slate-200">0 → 1 → X</span>{' '}
                (AB rows × CD cols, Gray code)
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
                <div className="p-2 font-mono text-[var(--sf-muted)]">AB\CD</div>
                {GRAY_LABELS.map((col) => (
                  <div key={col} className="p-2 font-mono text-cyan-300">
                    {col}
                  </div>
                ))}
                {GRAY.map((ab, rIdx) => (
                  <div key={`row-${ab}`} className="contents">
                    <div className="flex items-center justify-center p-2 font-mono text-cyan-300">
                      {GRAY_LABELS[rIdx]}
                    </div>
                    {GRAY.map((cd) => {
                      const m = (ab << 2) | cd;
                      const val = truthTable[m]!;
                      const isHi = highlightedMinterms.has(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => toggleCell(m)}
                          className={`sf-mono rounded border py-3 text-sm font-semibold transition ${
                            isHi
                              ? 'border-amber-300 bg-amber-500/30 text-amber-100 ring-1 ring-amber-300'
                              : val === 1
                                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                                : val === 'X'
                                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                                  : 'border-[var(--sf-border)] bg-[#0b1220] text-slate-400'
                          }`}
                        >
                          {val}
                          <div className="text-[9px] font-normal text-slate-400">m{m}</div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--sf-muted)]">
                  Minimized SOP
                </div>
                <div className="sf-mono mt-1 text-lg font-semibold text-emerald-300">
                  {result.minimizedSop}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--sf-muted)]">
                  Canonical SOP ({result.canonicalLiterals} literals)
                </div>
                <div className="sf-mono mt-1 break-all text-xs text-slate-400">
                  {result.canonicalSop}
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span>Literal savings</span>
                  <span className="sf-mono text-cyan-300">
                    {result.minimizedLiterals} / {result.canonicalLiterals} (
                    {result.savingsPct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded bg-[#0b1220]">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                    style={{ width: `${Math.min(100, result.savingsPct)}%` }}
                  />
                </div>
                <div className="mt-1 text-[11px] text-[var(--sf-muted)]">
                  Estimated NAND2 gates: {result.canonicalNand2} →{' '}
                  <span className="text-emerald-300">{result.minimizedNand2}</span>
                </div>
              </div>
              <div>
                <div className="mb-1.5 text-[11px] text-[var(--sf-muted)]">
                  Hover/click implicants to highlight covered minterms:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.selectedImplicants.map((imp, idx) => (
                    <button
                      key={imp.bits}
                      type="button"
                      onClick={() => setActiveImp(activeImp === idx ? null : idx)}
                      className={`sf-mono rounded border px-2 py-1 text-xs ${
                        IMPLICANT_COLORS[idx % IMPLICANT_COLORS.length]
                      } ${activeImp === idx ? 'ring-2 ring-white/60' : ''}`}
                    >
                      {imp.term || '1'} ({imp.minterms.join(',')})
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3">
            <label className="text-xs text-[var(--sf-muted)]">
              Value
              <input
                type="number"
                step="any"
                value={Number.isNaN(value) ? '' : value}
                onChange={(event) => applyNumber(Number(event.target.value))}
                className="sf-mono ml-2 w-36 rounded border border-[var(--sf-border)] bg-[#0b1220] px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>
            {FP_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyNumber(p.value)}
                className="sf-mono rounded border border-[var(--sf-border)] bg-[#0b1220] px-2.5 py-1 text-xs hover:border-cyan-400"
              >
                {p.label}
              </button>
            ))}
          </div>
          {renderBitRow(fp32State, 8, (idx) => setFp32State((cur) => toggleIeeeBit(cur, idx)))}
          {renderBitRow(fp16State, 5, (idx) => setFp16State((cur) => toggleIeeeBit(cur, idx)))}
        </div>
      )}
    </section>
  );
}
