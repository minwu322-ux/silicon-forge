import { describe, expect, it } from 'vitest';
import { cordic, cordicAtan2, cordicSinCos, radix2Fft8 } from '../src/core/vlsi/dspHardware';

describe('DSP hardware algorithms', () => {
  describe('CORDIC rotation', () => {
    const angles = [
      -Math.PI,
      (-Math.PI * 3) / 4,
      -Math.PI / 2,
      -Math.PI / 3,
      -Math.PI / 4,
      -0,
      0,
      Math.PI / 6,
      Math.PI / 4,
      Math.PI / 2,
      (Math.PI * 3) / 4,
      Math.PI,
      5 * Math.PI,
    ];

    it.each(angles)('matches sine and cosine at angle %s', (angle) => {
      const result = cordicSinCos(angle, 32);
      expect(result.x).toBeCloseTo(Math.cos(angle), 7);
      expect(result.y).toBeCloseTo(Math.sin(angle), 7);
      expect(result.angle).toBe(angle);
      expect(result.steps).toHaveLength(32);
    });

    it.each([1, 2, 8, 16, 24, 32])(
      'returns one record per iteration at precision %i',
      (iterations) => {
        const result = cordic('rotation', 0.31, 0, iterations);
        expect(result.steps).toHaveLength(iterations);
        expect(result.steps.map((step) => step.iteration)).toEqual(
          Array.from({ length: iterations }, (_, index) => index),
        );
      },
    );

    it('keeps rotation magnitude close to one', () => {
      for (const angle of angles) {
        const result = cordicSinCos(angle, 32);
        expect(Math.hypot(result.x, result.y)).toBeCloseTo(1, 7);
      }
    });

    it('rejects unsupported iteration counts and nonfinite inputs', () => {
      expect(() => cordic('rotation', 0, 0, 0)).toThrow(RangeError);
      expect(() => cordic('rotation', 0, 0, 33)).toThrow(RangeError);
      expect(() => cordic('rotation', Infinity, 0)).toThrow(RangeError);
      expect(() => cordicSinCos(NaN)).toThrow(RangeError);
    });
  });

  describe('CORDIC vectoring', () => {
    const vectors = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [3, 4],
      [-3, 4],
      [-3, -4],
      [3, -4],
      [0.001, -0.002],
      [1e6, 2e6],
    ] as const;

    it.each(vectors)('matches atan2 for (%s, %s)', (x, y) => {
      const result = cordicAtan2(y, x, 32);
      expect(result.angle).toBeCloseTo(Math.atan2(y, x), 7);
      expect(Math.hypot(result.x, result.y)).toBeGreaterThan(0);
    });

    it('rejects the zero vector and nonfinite components', () => {
      expect(() => cordicAtan2(0, 0)).toThrow(RangeError);
      expect(() => cordicAtan2(Infinity, 1)).toThrow(RangeError);
      expect(() => cordicAtan2(1, NaN)).toThrow(RangeError);
    });
  });

  describe('8 point radix-2 FFT', () => {
    it('matches the DFT for impulse, constant, and alternating signals', () => {
      const vectors = [
        [1, 0, 0, 0, 0, 0, 0, 0],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, -1, 1, -1, 1, -1, 1, -1],
      ];
      for (const input of vectors) {
        const result = radix2Fft8(input);
        expect(result.verified).toBe(true);
        expect(result.maxError).toBeLessThan(1e-9);
        expect(result.stages).toHaveLength(3);
        expect(result.output).toHaveLength(8);
      }
    });

    it('preserves complex input and computes a deterministic spectrum', () => {
      const input = Array.from({ length: 8 }, (_, index) => ({
        re: index - 2,
        im: index % 2 ? 0.5 : -0.5,
      }));
      const first = radix2Fft8(input);
      const second = radix2Fft8(input);
      expect(first).toEqual(second);
      expect(first.verified).toBe(true);
      first.output.forEach((value, index) => {
        expect(value.re).toBeCloseTo(first.reference[index]!.re, 10);
        expect(value.im).toBeCloseTo(first.reference[index]!.im, 10);
      });
    });

    it('rejects invalid input length and nonfinite samples', () => {
      expect(() => radix2Fft8([])).toThrow(RangeError);
      expect(() => radix2Fft8([1, 2])).toThrow(RangeError);
      expect(() => radix2Fft8([1, 1, 1, 1, 1, 1, 1, NaN])).toThrow(RangeError);
      expect(() => radix2Fft8([1, 1, 1, 1, 1, 1, 1, { re: 0, im: Infinity }])).toThrow(RangeError);
    });
  });
});
