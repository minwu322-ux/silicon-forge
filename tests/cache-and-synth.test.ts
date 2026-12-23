import { describe, expect, it } from 'vitest';
import type { CacheConfig } from '../src/core/types';
import { CACHE_TRACES, simulateCache } from '../src/core/vlsi/cacheSim';
import { compareFma, decodeFloat16, decodeFloat32, FMA_PRESETS, toggleIeeeBit } from '../src/core/vlsi/ieee754';
import { LOGIC_PRESETS, minimizeKMap4 } from '../src/core/vlsi/logicSynth';

const baseCacheConfig: CacheConfig = {
  cacheBytes: 128,
  blockBytes: 16,
  associativity: 1,
  policy: 'LRU',
  writePolicy: 'write-back',
  hitCycles: 1,
  missPenaltyCycles: 20,
};

function traceById(id: string) {
  const trace = CACHE_TRACES.find((preset) => preset.id === id);
  if (trace === undefined) {
    throw new Error(`Missing cache trace preset: ${id}`);
  }
  return trace;
}

function evaluateSop(expression: string, minterm: number): boolean {
  if (expression === '0') return false;
  if (expression === '1') return true;

  const values = ['A', 'B', 'C', 'D'].map(
    (_, index) => ((minterm >> (3 - index)) & 1) === 1,
  );

  return expression.split(' + ').some((term) => {
    let index = 0;
    let matches = true;

    while (index < term.length) {
      const variable = term[index];
      const variableIndex = variable === undefined
        ? -1
        : ['A', 'B', 'C', 'D'].indexOf(variable);

      if (variableIndex < 0) {
        throw new Error(`Unexpected literal in minimized expression: ${term}`);
      }

      const complemented = term[index + 1] === "'";
      if (values[variableIndex] !== !complemented) {
        matches = false;
      }
      index += complemented ? 2 : 1;
    }

    return matches;
  });
}

function deterministicTruthTables(): Array<Array<0 | 1 | 'X'>> {
  let state = 0x6d2b79f5;
  const tables: Array<Array<0 | 1 | 'X'>> = [];

  for (let tableIndex = 0; tableIndex < 15; tableIndex += 1) {
    const table: Array<0 | 1 | 'X'> = [];

    for (let minterm = 0; minterm < 16; minterm += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const bit = (state >>> 31) as 0 | 1;
      const hasDontCares = tableIndex % 2 === 1;
      table.push(hasDontCares && state % 5 === 0 ? 'X' : bit);
    }

    if (tableIndex % 2 === 1 && !table.includes('X')) {
      table[tableIndex % 16] = 'X';
    }

    tables.push(table);
  }

  return tables;
}

function expectSynthesisEquivalent(truthTable: Array<0 | 1 | 'X'>): void {
  const result = minimizeKMap4(truthTable);

  for (let minterm = 0; minterm < truthTable.length; minterm += 1) {
    const expected = truthTable[minterm];
    if (expected !== 'X') {
      expect(evaluateSop(result.minimizedSop, minterm)).toBe(expected === 1);
    }
  }

  expect(result.minimizedLiterals).toBeLessThanOrEqual(result.canonicalLiterals);
}

describe('cache simulator', () => {
  it('gives row-major scans a higher hit rate than column-major scans on a small cache', () => {
    const config: CacheConfig = {
      ...baseCacheConfig,
      cacheBytes: 32,
      associativity: 1,
    };
    const rowMajor = traceById('row-major');
    const columnMajor = traceById('col-major');
    const rowSnapshots = simulateCache(config, rowMajor.accesses);
    const columnSnapshots = simulateCache(config, columnMajor.accesses);
    const rowFinal = rowSnapshots[rowSnapshots.length - 1];
    const columnFinal = columnSnapshots[columnSnapshots.length - 1];

    expect(rowFinal).toBeDefined();
    expect(columnFinal).toBeDefined();
    expect(rowFinal!.hitRate).toBeGreaterThan(columnFinal!.hitRate);
  });

  it('reduces stride-conflict misses sharply with four-way associativity', () => {
    const trace = traceById('stride-thrash');
    const directMapped = simulateCache(
      { ...baseCacheConfig, associativity: 1 },
      trace.accesses,
    );
    const fourWay = simulateCache(
      { ...baseCacheConfig, associativity: 4 },
      trace.accesses,
    );
    const directFinal = directMapped[directMapped.length - 1];
    const fourWayFinal = fourWay[fourWay.length - 1];

    expect(directFinal).toBeDefined();
    expect(fourWayFinal).toBeDefined();
    expect(directFinal!.conflictMisses).toBeGreaterThan(0);
    expect(fourWayFinal!.misses).toBeLessThan(directFinal!.misses / 4);
  });

  it('writes back dirty working-set evictions and keeps miss statistics and AMAT consistent', () => {
    const trace = traceById('working-set');
    const snapshots = simulateCache(baseCacheConfig, trace.accesses);
    const finalSnapshot = snapshots[snapshots.length - 1];

    expect(finalSnapshot).toBeDefined();
    expect(finalSnapshot!.writebacks).toBeGreaterThan(0);

    for (const snapshot of snapshots) {
      expect(
        snapshot.compulsoryMisses +
          snapshot.capacityMisses +
          snapshot.conflictMisses,
      ).toBe(snapshot.misses);
      expect(snapshot.amatCycles).toBeGreaterThanOrEqual(baseCacheConfig.hitCycles);
    }
  });
});

describe('four-variable Quine–McCluskey synthesis', () => {
  it('returns constant expressions for all-zero and all-one truth tables', () => {
    expect(minimizeKMap4(Array<0 | 1 | 'X'>(16).fill(0)).minimizedSop).toBe('0');
    expect(minimizeKMap4(Array<0 | 1 | 'X'>(16).fill(1)).minimizedSop).toBe('1');
  });

  it('produces equivalent minimized expressions for presets and deterministic truth tables', () => {
    const truthTables = [
      ...LOGIC_PRESETS.map((preset) => preset.truthTable),
      ...deterministicTruthTables(),
    ];

    for (const truthTable of truthTables) {
      expectSynthesisEquivalent(truthTable);
    }
  });
});

describe('IEEE-754 encoding and FMA', () => {
  it('round-trips representative values, signed zero, infinities, NaN, and subnormals', () => {
    const fp32Values = [
      0,
      -0,
      1,
      -2.5,
      3.14,
      Infinity,
      -Infinity,
      NaN,
      2 ** -149,
      -(2 ** -149),
    ];

    for (const value of fp32Values) {
      const encoded = decodeFloat32(value);
      const decodedAgain = decodeFloat32(encoded.value);

      expect(decodedAgain.bits).toBe(encoded.bits);
      if (Number.isNaN(encoded.value)) {
        expect(Number.isNaN(decodedAgain.value)).toBe(true);
      } else {
        expect(Object.is(decodedAgain.value, encoded.value)).toBe(true);
      }
    }

    const fp16Values = [
      0,
      -0,
      1,
      -2.5,
      3.14,
      Infinity,
      -Infinity,
      NaN,
      2 ** -24,
      -(2 ** -24),
    ];

    for (const value of fp16Values) {
      const encoded = decodeFloat16(value);
      const decodedAgain = decodeFloat16(encoded.value);

      expect(decodedAgain.bits).toBe(encoded.bits);
      if (Number.isNaN(encoded.value)) {
        expect(Number.isNaN(decodedAgain.value)).toBe(true);
      } else {
        expect(Object.is(decodedAgain.value, encoded.value)).toBe(true);
      }
    }

    expect(decodeFloat32(2 ** -149).classification).toBe('subnormal');
    expect(decodeFloat16(2 ** -24).classification).toBe('subnormal');
  });

  it('flips exactly the sign bit when toggling the most-significant bit', () => {
    for (const breakdown of [decodeFloat32(3.14), decodeFloat16(3.14)]) {
      const toggled = toggleIeeeBit(breakdown, 0);
      const signBit = breakdown.precision === 'fp32' ? 31 : 15;
      const expectedBits = ((Number.parseInt(breakdown.bits, 2) ^ (1 << signBit)) >>> 0)
        .toString(2)
        .padStart(breakdown.bits.length, '0');

      expect(toggled.bits).toBe(expectedBits);
      expect(toggled.sign).toBe(breakdown.sign === 0 ? 1 : 0);
    }
  });

  it('has no greater FMA error than separate multiply and add for the supplied presets', () => {
    for (const preset of FMA_PRESETS) {
      const result = compareFma(preset.a, preset.b, preset.c);
      expect(result.fmaErr).toBeLessThanOrEqual(result.separateErr);
    }
  });
});
