export type CordicMode = 'rotation' | 'vectoring';
export interface CordicStep {
  iteration: number;
  x: number;
  y: number;
  z: number;
  direction: -1 | 1;
}
export interface CordicResult {
  mode: CordicMode;
  x: number;
  y: number;
  z: number;
  scale: number;
  steps: CordicStep[];
  angle: number;
}
const ATAN = Array.from({ length: 32 }, (_, i) => Math.atan(2 ** -i));
const GAIN = ATAN.reduce((product, _, i) => product / Math.sqrt(1 + 2 ** (-2 * i)), 1);
function validate(iterations: number): void {
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 32)
    throw new RangeError('CORDIC iterations must be an integer in [1,32].');
}
export function cordic(
  mode: CordicMode,
  first: number,
  second: number,
  iterations = 24,
): CordicResult {
  validate(iterations);
  if (!Number.isFinite(first) || !Number.isFinite(second))
    throw new RangeError('CORDIC inputs must be finite.');
  if (mode !== 'rotation' && mode !== 'vectoring') throw new RangeError('Unsupported CORDIC mode.');
  let x = mode === 'rotation' ? GAIN : first;
  let y = mode === 'rotation' ? 0 : second;
  let z = mode === 'rotation' ? first : 0;
  const steps: CordicStep[] = [];
  for (let i = 0; i < iterations; i++) {
    const direction: -1 | 1 = mode === 'rotation' ? (z >= 0 ? 1 : -1) : y < 0 ? 1 : -1;
    const factor = 2 ** -i;
    const oldX = x;
    x = oldX - direction * y * factor;
    y = y + direction * oldX * factor;
    z -= direction * ATAN[i]!;
    steps.push({ iteration: i, x, y, z, direction });
  }
  return { mode, x, y, z, scale: GAIN, steps, angle: mode === 'rotation' ? first : z };
}
export function cordicSinCos(angle: number, iterations = 24): CordicResult {
  if (!Number.isFinite(angle)) throw new RangeError('Angle must be finite.');
  let reduced = ((((angle + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  let sign = 1;
  if (reduced > Math.PI / 2) {
    reduced -= Math.PI;
    sign = -1;
  } else if (reduced < -Math.PI / 2) {
    reduced += Math.PI;
    sign = -1;
  }
  const result = cordic('rotation', reduced, 0, iterations);
  return { ...result, x: result.x * sign, y: result.y * sign, angle };
}
export function cordicAtan2(y: number, x: number, iterations = 24): CordicResult {
  validate(iterations);
  if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0))
    throw new RangeError('atan2 requires finite nonzero vector input.');
  if (x < 0) {
    const result = cordic('vectoring', -y, -x, iterations);
    return { ...result, angle: Math.atan2(y, x) };
  }
  const result = cordic('vectoring', x, y, iterations);
  return { ...result, angle: Math.atan2(y, x) };
}
export interface Complex {
  re: number;
  im: number;
}
export interface FftStage {
  stage: number;
  span: number;
  values: Complex[];
  butterflies: Array<{ a: number; b: number; twiddle: Complex; upper: Complex; lower: Complex }>;
}
export interface FftResult {
  input: Complex[];
  output: Complex[];
  stages: FftStage[];
  reference: Complex[];
  maxError: number;
  verified: boolean;
}
const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
const mul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
export function radix2Fft8(input: readonly (number | Complex)[]): FftResult {
  if (input.length !== 8) throw new RangeError('Radix-2 FFT requires exactly 8 input samples.');
  const values = input.map((value) =>
    typeof value === 'number' ? { re: value, im: 0 } : { re: value.re, im: value.im },
  );
  if (values.some((v) => !Number.isFinite(v.re) || !Number.isFinite(v.im)))
    throw new RangeError('FFT samples must be finite.');
  const bitReverse = (n: number): number => ((n & 1) << 2) | (n & 2) | ((n & 4) >> 2);
  let current = Array.from({ length: 8 }, (_, i) => values[bitReverse(i)]!);
  const stages: FftStage[] = [];
  for (let s = 1, span = 2; s <= 3; s++, span *= 2) {
    const next = [...current];
    const butterflies: FftStage['butterflies'] = [];
    for (let base = 0; base < 8; base += span)
      for (let j = 0; j < span / 2; j++) {
        const a = base + j,
          b = base + j + span / 2,
          angle = (-2 * Math.PI * j) / span;
        const twiddle = { re: Math.cos(angle), im: Math.sin(angle) };
        const t = mul(current[b]!, twiddle),
          upper = add(current[a]!, t),
          lower = sub(current[a]!, t);
        next[a] = upper;
        next[b] = lower;
        butterflies.push({ a, b, twiddle, upper, lower });
      }
    current = next;
    stages.push({ stage: s, span, values: [...current], butterflies });
  }
  const reference = Array.from({ length: 8 }, (_, k) =>
    values.reduce(
      (sum, v, n) =>
        add(
          sum,
          mul(v, {
            re: Math.cos((-2 * Math.PI * k * n) / 8),
            im: Math.sin((-2 * Math.PI * k * n) / 8),
          }),
        ),
      { re: 0, im: 0 },
    ),
  );
  const maxError = Math.max(
    ...current.map((v, i) => Math.hypot(v.re - reference[i]!.re, v.im - reference[i]!.im)),
  );
  return { input: values, output: current, stages, reference, maxError, verified: maxError < 1e-9 };
}
