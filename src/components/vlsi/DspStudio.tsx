import { useMemo, useState, type ReactElement } from 'react';
import { cordicAtan2, cordicSinCos, radix2Fft8 } from '../../core/vlsi/dspHardware';
import { useIdeStore } from '../../store/useIdeStore';

const FFT_PRESETS: Record<string, { label: string; labelZh: string; samples: number[] }> = {
  impulse: { label: 'Impulse', labelZh: '单位脉冲', samples: [1, 0, 0, 0, 0, 0, 0, 0] },
  cosine: {
    label: 'Cosine k=1',
    labelZh: '余弦波 k=1',
    samples: [1, 0.707, 0, -0.707, -1, -0.707, 0, 0.707],
  },
  step: { label: 'Square', labelZh: '方波', samples: [1, 1, 1, 1, -1, -1, -1, -1] },
  mix: { label: 'Dual Tone', labelZh: '双音混合', samples: [2, 0.5, 0, -0.5, 0, -0.5, 0, 0.5] },
};

export default function DspStudio(): ReactElement {
  const locale = useIdeStore((s) => s.locale);
  const zh = locale === 'zh';
  const [angleDeg, setAngleDeg] = useState(37);
  const [iterations, setIterations] = useState(14);
  const [vecX, setVecX] = useState(3);
  const [vecY, setVecY] = useState(4);
  const [fftPreset, setFftPreset] = useState('cosine');

  const cordicRot = useMemo(
    () => cordicSinCos((angleDeg * Math.PI) / 180, iterations),
    [angleDeg, iterations],
  );
  const cordicVec = useMemo(
    () => cordicAtan2(vecY, vecX === 0 && vecY === 0 ? 1 : vecX, iterations),
    [vecX, vecY, iterations],
  );
  const fft = useMemo(
    () => radix2Fft8(FFT_PRESETS[fftPreset]?.samples ?? FFT_PRESETS.cosine.samples),
    [fftPreset],
  );

  const refCos = Math.cos((angleDeg * Math.PI) / 180);
  const refSin = Math.sin((angleDeg * Math.PI) / 180);
  const refAtan = Math.atan2(vecY, vecX === 0 && vecY === 0 ? 1 : vecX);
  const cx = 110;
  const cy = 110;
  const r = 82;

  return (
    <div className="p-4 space-y-4 text-[var(--sf-text)]">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">
                {zh ? 'CORDIC 旋转与向量模式' : 'CORDIC Rotation & Vectoring'}
              </h2>
              <p className="text-xs text-[var(--sf-muted)]">
                {zh
                  ? '仅用移位与加减迭代逼近三角函数与反正切'
                  : 'Shift-add micro-rotations converging to sin/cos/atan2'}
              </p>
            </div>
            <span className="sf-mono text-[11px] px-2 py-0.5 rounded bg-[var(--sf-surface-2)] text-[var(--sf-accent)]">
              K = {cordicRot.scale.toFixed(6)}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--sf-muted)]">{zh ? '角度 (°)' : 'Angle (°)'}</span>
              <input
                type="number"
                value={angleDeg}
                onChange={(e) => setAngleDeg(Number(e.target.value) || 0)}
                className="w-full sf-mono px-2 py-1 rounded border border-[var(--sf-border)] bg-[var(--sf-bg)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--sf-muted)]">{zh ? '迭代次数' : 'Iterations'}</span>
              <input
                type="range"
                min={1}
                max={24}
                value={iterations}
                onChange={(e) => setIterations(Number(e.target.value))}
                className="w-full mt-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--sf-muted)]">Vec X</span>
              <input
                type="number"
                value={vecX}
                onChange={(e) => setVecX(Number(e.target.value) || 0)}
                className="w-full sf-mono px-2 py-1 rounded border border-[var(--sf-border)] bg-[var(--sf-bg)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--sf-muted)]">Vec Y</span>
              <input
                type="number"
                value={vecY}
                onChange={(e) => setVecY(Number(e.target.value) || 0)}
                className="w-full sf-mono px-2 py-1 rounded border border-[var(--sf-border)] bg-[var(--sf-bg)]"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-3 items-center">
            <svg
              viewBox="0 0 220 220"
              className="w-full max-w-[220px] rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)]"
            >
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="var(--sf-border)"
                strokeWidth={1.2}
              />
              <line
                x1={14}
                y1={cy}
                x2={206}
                y2={cy}
                stroke="var(--sf-border)"
                strokeDasharray="3 3"
              />
              <line
                x1={cx}
                y1={14}
                x2={cx}
                y2={206}
                stroke="var(--sf-border)"
                strokeDasharray="3 3"
              />
              {cordicRot.steps.map((st, idx) => (
                <circle
                  key={idx}
                  cx={cx + st.x * r}
                  cy={cy - st.y * r}
                  r={idx === cordicRot.steps.length - 1 ? 4 : 2}
                  fill={idx === cordicRot.steps.length - 1 ? '#10b981' : 'var(--sf-accent)'}
                  opacity={0.35 + (idx / cordicRot.steps.length) * 0.65}
                />
              ))}
              <line
                x1={cx}
                y1={cy}
                x2={cx + cordicRot.x * r}
                y2={cy - cordicRot.y * r}
                stroke="#22d3ee"
                strokeWidth={2}
              />
            </svg>
            <div className="sf-mono text-xs space-y-1.5">
              <div className="flex justify-between p-2 rounded bg-[var(--sf-surface-2)]">
                <span>cos({angleDeg}°)</span>
                <span>
                  {cordicRot.x.toFixed(6)}{' '}
                  <span className="text-[var(--sf-muted)]">
                    (err {Math.abs(cordicRot.x - refCos).toExponential(2)})
                  </span>
                </span>
              </div>
              <div className="flex justify-between p-2 rounded bg-[var(--sf-surface-2)]">
                <span>sin({angleDeg}°)</span>
                <span>
                  {cordicRot.y.toFixed(6)}{' '}
                  <span className="text-[var(--sf-muted)]">
                    (err {Math.abs(cordicRot.y - refSin).toExponential(2)})
                  </span>
                </span>
              </div>
              <div className="flex justify-between p-2 rounded bg-[var(--sf-surface-2)]">
                <span>
                  atan2({vecY},{vecX})
                </span>
                <span>
                  {((cordicVec.angle * 180) / Math.PI).toFixed(3)}°{' '}
                  <span className="text-[var(--sf-muted)]">
                    (err {Math.abs(cordicVec.angle - refAtan).toExponential(2)})
                  </span>
                </span>
              </div>
              <div className="text-[11px] text-[var(--sf-muted)] pt-1">
                {zh ? `当前迭代: ${iterations} 步` : `Active iterations: ${iterations}`}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">
                {zh ? '8 点基-2 DIT FFT 蝶形网络' : '8-Point Radix-2 DIT FFT Butterfly'}
              </h2>
              <p className="text-xs text-[var(--sf-muted)]">
                {zh
                  ? '3 级蝶形单元 vs 朴素 DFT 误差校验'
                  : '3-stage butterfly network verified against naive DFT'}
              </p>
            </div>
            <span
              className={`text-[11px] px-2 py-0.5 rounded sf-mono ${fft.verified ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}
            >
              {fft.verified ? 'PASS' : 'DIFF'} · err {fft.maxError.toExponential(1)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(FFT_PRESETS).map(([id, preset]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFftPreset(id)}
                className={`px-2.5 py-1 rounded-md text-xs border ${fftPreset === id ? 'border-[var(--sf-accent)] bg-[var(--sf-surface-2)] text-[var(--sf-text)]' : 'border-[var(--sf-border)] text-[var(--sf-muted)]'}`}
              >
                {zh ? preset.labelZh : preset.label}
              </button>
            ))}
          </div>
          <svg
            viewBox="0 0 560 220"
            className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)]"
          >
            {fft.stages.map((st, sIdx) => {
              const x1 = 60 + sIdx * 150;
              const x2 = x1 + 150;
              return st.butterflies.map((bf, bIdx) => {
                const ya = 20 + bf.a * 25;
                const yb = 20 + bf.b * 25;
                return (
                  <g key={`${sIdx}-${bIdx}`}>
                    <line
                      x1={x1}
                      y1={ya}
                      x2={x2}
                      y2={ya}
                      stroke="#22d3ee"
                      strokeWidth={1.1}
                      opacity={0.7}
                    />
                    <line
                      x1={x1}
                      y1={yb}
                      x2={x2}
                      y2={yb}
                      stroke="#818cf8"
                      strokeWidth={1.1}
                      opacity={0.7}
                    />
                    <line
                      x1={x1}
                      y1={ya}
                      x2={x2}
                      y2={yb}
                      stroke="#22d3ee"
                      strokeWidth={0.9}
                      opacity={0.4}
                    />
                    <line
                      x1={x1}
                      y1={yb}
                      x2={x2}
                      y2={ya}
                      stroke="#f59e0b"
                      strokeWidth={0.9}
                      opacity={0.45}
                    />
                  </g>
                );
              });
            })}
            {[0, 1, 2, 3].map((col) =>
              Array.from({ length: 8 }, (_, row) => (
                <circle
                  key={`${col}-${row}`}
                  cx={60 + col * 150}
                  cy={20 + row * 25}
                  r={4}
                  fill={col === 3 ? '#10b981' : 'var(--sf-accent)'}
                />
              )),
            )}
            {fft.output.map((bin, k) => (
              <text
                key={k}
                x={520}
                y={24 + k * 25}
                fontSize={10}
                fill="var(--sf-muted)"
                className="sf-mono"
              >
                |X{k}|={Math.hypot(bin.re, bin.im).toFixed(2)}
              </text>
            ))}
          </svg>
        </section>
      </div>
    </div>
  );
}
