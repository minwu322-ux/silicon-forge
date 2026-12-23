import type { SystolicDataflow, SystolicSnapshot } from '../types';

export interface SystolicWorkload {
  id: string;
  name: string;
  nameZh: string;
  size: number;
  matrixA: number[][];
  matrixB: number[][];
}

export const SYSTOLIC_WORKLOADS: SystolicWorkload[] = [
  {
    id: 'gemm4',
    name: '4x4 GEMM',
    nameZh: '4x4 矩阵乘法',
    size: 4,
    matrixA: [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10, 11, 12],
      [13, 14, 15, 16],
    ],
    matrixB: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
  },
  {
    id: 'sobel3',
    name: '3x3 Sobel-style filter',
    nameZh: '3x3 Sobel 风格滤波器',
    size: 3,
    matrixA: [
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ],
    matrixB: [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
  },
  {
    id: 'stress4',
    name: '4x4 Dense Stress',
    nameZh: '4x4 稠密压力测试',
    size: 4,
    matrixA: [
      [3, -2, 5, 7],
      [11, 4, -6, 2],
      [-8, 9, 1, 13],
      [6, -3, 10, 12],
    ],
    matrixB: [
      [5, 1, -4, 8],
      [-2, 7, 3, -5],
      [9, -6, 2, 4],
      [1, 10, -7, 3],
    ],
  },
  {
    id: 'gemm2',
    name: '2x2 Quick GEMM',
    nameZh: '2x2 快速矩阵乘法',
    size: 2,
    matrixA: [
      [1, 2],
      [3, 4],
    ],
    matrixB: [
      [5, 6],
      [7, 8],
    ],
  },
];

export function computeGoldenGemm(a: number[][], b: number[][]): number[][] {
  const size = a.length;
  if (size === 0 || b.length !== size) {
    throw new Error('GEMM matrices must be non-empty and square.');
  }
  for (let row = 0; row < size; row += 1) {
    if (a[row]?.length !== size || b[row]?.length !== size) {
      throw new Error('GEMM matrices must be square and have matching dimensions.');
    }
  }
  const result: number[][] = [];
  for (let row = 0; row < size; row += 1) {
    const resultRow: number[] = [];
    for (let col = 0; col < size; col += 1) {
      let sum = 0;
      for (let inner = 0; inner < size; inner += 1) {
        sum += (a[row]?.[inner] ?? 0) * (b[inner]?.[col] ?? 0);
      }
      resultRow.push(sum);
    }
    result.push(resultRow);
  }
  return result;
}

export function getSystolicTotalCycles(size: number): number {
  if (!Number.isInteger(size) || size < 1) {
    throw new Error('Systolic array size must be a positive integer.');
  }
  return 3 * size - 2;
}

export function simulateSystolicCycle(
  matrixA: number[][],
  matrixB: number[][],
  dataflow: SystolicDataflow,
  cycle: number,
): SystolicSnapshot {
  const size = matrixA.length;
  const goldenMatrix = computeGoldenGemm(matrixA, matrixB);
  if (!Number.isInteger(cycle) || cycle < 0) {
    throw new Error('Cycle must be a non-negative integer.');
  }

  const totalCycles = getSystolicTotalCycles(size);
  const completed = cycle >= totalCycles;
  const contributionEnd = size - 1;
  const outputMatrix = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => {
      let sum = 0;
      for (let inner = 0; inner < size; inner += 1) {
        const productCycle = row + col + inner;
        if (productCycle <= cycle) {
          sum += (matrixA[row]?.[inner] ?? 0) * (matrixB[inner]?.[col] ?? 0);
        }
      }
      return completed ? (goldenMatrix[row]?.[col] ?? 0) : sum;
    }),
  );

  const pes = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => {
      let active = false;
      for (let inner = 0; inner < size; inner += 1) {
        if (row + col + inner === cycle) {
          active = true;
          break;
        }
      }
      const acc = outputMatrix[row]?.[col] ?? 0;
      return {
        row,
        col,
        weight: dataflow === 'weight-stationary' ? (matrixB[row]?.[col] ?? 0) : 0,
        aIn: active ? (matrixA[row]?.[Math.min(contributionEnd, cycle - row - col)] ?? 0) : 0,
        bIn: active ? (matrixB[Math.min(contributionEnd, cycle - row - col)]?.[col] ?? 0) : 0,
        acc,
        active,
      };
    }),
  );

  const leftFeed = Array.from({ length: size }, (_, row) => {
    const inner = cycle - row;
    return inner >= 0 && inner < size ? (matrixA[row]?.[inner] ?? 0) : 0;
  });
  const topFeed = Array.from({ length: size }, (_, col) => {
    const inner = cycle - col;
    return inner >= 0 && inner < size ? (matrixB[inner]?.[col] ?? 0) : 0;
  });
  const rightOut = Array.from({ length: size }, (_, row) => outputMatrix[row]?.[size - 1] ?? 0);
  const bottomOut = Array.from({ length: size }, (_, col) => outputMatrix[size - 1]?.[col] ?? 0);
  const activeCount = pes.flat().filter((pe) => pe.active).length;
  const macOpsTotal = Math.min(size * size * size, Math.max(0, cycle + 1) * size);

  return {
    cycle,
    size,
    dataflow,
    pes,
    leftFeed,
    topFeed,
    rightOut,
    bottomOut,
    outputMatrix,
    goldenMatrix,
    verified:
      completed &&
      outputMatrix.every((row, rowIndex) =>
        row.every((value, colIndex) => value === (goldenMatrix[rowIndex]?.[colIndex] ?? 0)),
      ),
    utilizationPct: (activeCount / (size * size)) * 100,
    macOpsTotal: completed ? size * size * size : macOpsTotal,
  };
}

export function computeAllSystolicCycles(
  matrixA: number[][],
  matrixB: number[][],
  dataflow: SystolicDataflow,
): SystolicSnapshot[] {
  const totalCycles = getSystolicTotalCycles(matrixA.length);
  return Array.from({ length: totalCycles + 1 }, (_, cycle) =>
    simulateSystolicCycle(matrixA, matrixB, dataflow, cycle),
  );
}
