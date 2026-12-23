import { describe, expect, it } from 'vitest';
import {
  buildPrefixAdder,
  compareAllPrefixAdders,
} from '../src/core/vlsi/prefixAdders';
import {
  buildMultiplier,
} from '../src/core/vlsi/multipliers';
import {
  SYSTOLIC_WORKLOADS,
  computeAllSystolicCycles,
  computeGoldenGemm,
} from '../src/core/vlsi/systolicArray';
import type {
  MultiplierArch,
  PrefixArch,
  SystolicDataflow,
} from '../src/core/types';

const prefixArchitectures: PrefixArch[] = [
  'ripple',
  'kogge-stone',
  'brent-kung',
  'sklansky',
  'han-carlson',
];

const multiplierArchitectures: MultiplierArch[] = [
  'array',
  'booth4-wallace',
  'booth4-dadda',
];

const widths = [4, 8, 16, 32] as const;
const multiplierWidths = [4, 8, 16] as const;

const toHex = (value: bigint, width: number): string => {
  const mask = (1n << BigInt(width)) - 1n;
  return (value & mask)
    .toString(16)
    .toUpperCase()
    .padStart(Math.ceil(width / 4), '0');
};

const signedValue = (value: bigint, width: number): bigint => {
  const signBit = 1n << BigInt(width - 1);
  return (value & signBit) === 0n ? value : value - (1n << BigInt(width));
};

const makeRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
};

describe('VLSI studio algorithms', () => {
  describe('prefix adders', () => {
    it.each(widths)(
      'verifies every architecture at width %i with directed and deterministic vectors',
      (width) => {
        const mask = (1n << BigInt(width)) - 1n;
        const alternatingA = BigInt(`0x${'5'.repeat(width / 4)}`);
        const alternatingB = BigInt(`0x${'A'.repeat(width / 4)}`);
        const vectors: Array<[bigint, bigint]> = [
          [0n, 0n],
          [mask, 0n],
          [mask, 1n],
          [alternatingA, alternatingB],
        ];
        const random = makeRandom(width * 9137 + 27);
        for (let index = 0; index < 12; index += 1) {
          vectors.push([
            BigInt(random()) & mask,
            BigInt(random()) & mask,
          ]);
        }

        for (const arch of prefixArchitectures) {
          for (const [a, b] of vectors) {
            for (const cin of [0, 1] as const) {
              const graph = buildPrefixAdder(
                arch,
                width,
                toHex(a, width),
                toHex(b, width),
                cin,
              );
              const total = a + b + BigInt(cin);
              expect(graph.sumHex).toBe(toHex(total, width));
              expect(graph.cout).toBe(Number(total >> BigInt(width)));

              const cellsByCoordinate = new Set(
                graph.cells.map((cell) => `${cell.stage}:${cell.bit}`),
              );
              const cellsById = new Set(graph.cells.map((cell) => cell.id));
              for (const cell of graph.cells) {
                for (const input of cell.inputs) {
                  expect(cellsByCoordinate.has(`${input.stage}:${input.bit}`)).toBe(true);
                }
                expect(cellsById.has(cell.id)).toBe(true);
              }
              expect(graph.cells.some((cell) => cell.onCriticalPath)).toBe(true);
            }
          }
        }

        const metrics = compareAllPrefixAdders(width, 'A5', '3C', 1);
        expect(metrics).toHaveLength(5);
        for (const metric of metrics) {
          expect(metric.logicLevels).toBeGreaterThan(0);
          expect(metric.cellCount).toBeGreaterThan(0);
          expect(metric.maxFanout).toBeGreaterThan(0);
          expect(metric.totalWireLength).toBeGreaterThan(0);
          expect(metric.estDelayPs).toBeGreaterThan(0);
          expect(metric.estAreaNand2).toBeGreaterThan(0);
          expect(metric.estEnergyPj).toBeGreaterThan(0);
        }
      },
    );
  });

  describe('multipliers', () => {
    it.each(multiplierWidths)(
      'verifies all architectures at width %i for unsigned and signed operands',
      (width) => {
        const modulus = 1n << BigInt(width);
        const mask = modulus - 1n;
        const minimumSigned = 1n << BigInt(width - 1);
        const vectors: Array<[bigint, bigint]> = [
          [0n, 0n],
          [1n, 1n],
          [mask, 0n],
          [mask, 1n],
          [minimumSigned, 1n],
          [mask, mask],
        ];
        const random = makeRandom(width * 1459 + 41);
        for (let index = 0; index < 14; index += 1) {
          vectors.push([
            BigInt(random()) & mask,
            BigInt(random()) & mask,
          ]);
        }

        for (const isSigned of [false, true]) {
          for (const arch of multiplierArchitectures) {
            for (const [a, b] of vectors) {
              const analysis = buildMultiplier(
                arch,
                width,
                toHex(a, width),
                toHex(b, width),
                isSigned,
              );
              const arithmeticA = isSigned ? signedValue(a, width) : a;
              const arithmeticB = isSigned ? signedValue(b, width) : b;
              expect(analysis.productHex).toBe(
                toHex(arithmeticA * arithmeticB, width * 2),
              );
              expect(analysis.stages.length).toBeGreaterThan(0);
              expect(analysis.stages[analysis.stages.length - 1]?.maxHeight ?? Infinity)
                .toBeLessThanOrEqual(2);
              expect(analysis.totalFA).toBeGreaterThanOrEqual(0);
              expect(analysis.totalHA).toBeGreaterThanOrEqual(0);
            }
          }

          const arrayMetrics = buildMultiplier(
            'array',
            width,
            '0',
            '0',
            isSigned,
          ).metrics;
          for (const arch of ['booth4-wallace', 'booth4-dadda'] as const) {
            const metrics = buildMultiplier(
              arch,
              width,
              '0',
              '0',
              isSigned,
            ).metrics;
            expect(metrics.logicLevels).toBeLessThanOrEqual(arrayMetrics.logicLevels);
            expect(metrics.estDelayPs).toBeLessThanOrEqual(arrayMetrics.estDelayPs);
          }
        }
      },
    );
  });

  describe('systolic arrays', () => {
    const dataflows: SystolicDataflow[] = [
      'weight-stationary',
      'output-stationary',
    ];

    for (const workload of SYSTOLIC_WORKLOADS) {
      for (const dataflow of dataflows) {
        it(`${workload.id} completes correctly with ${dataflow}`, () => {
          const snapshots = computeAllSystolicCycles(
            workload.matrixA,
            workload.matrixB,
            dataflow,
          );
          const finalSnapshot = snapshots[snapshots.length - 1];
          expect(finalSnapshot).toBeDefined();
          expect(finalSnapshot?.verified).toBe(true);

          const golden = computeGoldenGemm(workload.matrixA, workload.matrixB);
          expect(finalSnapshot?.outputMatrix).toHaveLength(golden.length);
          for (let row = 0; row < golden.length; row += 1) {
            expect(finalSnapshot?.outputMatrix[row]).toEqual(golden[row]);
          }

          let previousMacOps = -1;
          for (const snapshot of snapshots) {
            expect(snapshot.utilizationPct).toBeGreaterThanOrEqual(0);
            expect(snapshot.utilizationPct).toBeLessThanOrEqual(100);
            expect(snapshot.macOpsTotal).toBeGreaterThanOrEqual(previousMacOps);
            previousMacOps = snapshot.macOpsTotal;
          }
        });
      }
    }
  });
});
